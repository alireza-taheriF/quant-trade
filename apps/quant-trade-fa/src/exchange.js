import {seal} from './telegram.js'
import {row,run,all,getLevel,must} from './logic.js'
import {coins,plans} from './terms.js'
const host='https://api.binance.com'
const enc=new TextEncoder()
async function signed(auth,path,params={},method='GET'){
 const query=new URLSearchParams({...params,recvWindow:'10000',timestamp:String(Date.now())}).toString()
 const key=await crypto.subtle.importKey('raw',enc.encode(auth.secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const sig=[...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(query)))].map(b=>b.toString(16).padStart(2,'0')).join('')
 const r=await fetch(host+path+'?'+query+'&signature='+sig,{method,headers:{'X-MBX-APIKEY':auth.key},redirect:'error',signal:AbortSignal.timeout(10000)})
 const d=await r.json()
 if(!r.ok||d.code<0)throw Object.assign(Error('صرافی درخواست را نپذیرفت. مجوز، موجودی، محدودیت منطقه و حداقل سفارش را بررسی کنید.'),{status:422,code:d.code})
 return d
}
async function check(auth){
 const x=await signed(auth,'/sapi/v1/account/apiRestrictions')
 must(x.enableReading===true&&x.enableWithdrawals===false&&x.enableSpotAndMarginTrading===true&&!x.enableFutures&&!x.enableMargin&&!x.permitsUniversalTransfer&&!x.enableInternalTransfer&&!x.enableVanillaOptions,'دسترسی خواندن و اسپات لازم است. برداشت، انتقال، مارجین و فیوچرز باید خاموش باشند.')
 const account=await signed(auth,'/api/v3/account',{omitZeroBalances:'true'})
 must(account.canTrade===true&&account.permissions?.includes('SPOT'),'حساب نقدی مجاز نیست.')
}
const scale=1000000000000n
const num=v=>{const [w,d='']=String(v).split('.');return BigInt(w)*scale+BigInt(d.padEnd(12,'0').slice(0,12))}
const str=n=>(n<0n?'-':'')+String((n<0n?-n:n)/scale)+'.'+String((n<0n?-n:n)%scale).padStart(12,'0').replace(/0+$/,'').padEnd(1,'0')
export function summarize(symbol,order,buy=null){
 let quote=num(order.cummulativeQuoteQty),qty=num(order.executedQty),fees={}
 must(qty>0n&&quote>0n&&order.fills?.length,'نتیجه قطعی نیست. سفارش صرافی را همگام کن.',409)
 let executed=0n
 for(const f of order.fills){
  executed+=num(f.qty)
  fees[f.commissionAsset]=(fees[f.commissionAsset]||0n)+num(f.commission)
 }
 must(executed===qty,'همه پرشدن‌ها بازیابی نشد.',409)
 const baseFee=fees[symbol]||0n,usdFee=fees.USDT||0n
 const result={price:str(quote*scale/qty),qty:str(qty),netQty:str(qty-baseFee),cost:str(quote+usdFee),fees:Object.fromEntries(Object.entries(fees).map(([k,v])=>[k,str(v)])),other:Object.keys(fees).some(k=>k!==symbol&&k!=='USDT'&&fees[k]>0n)}
 if(buy){
  const sold=qty+baseFee,available=num(buy.netQty)
  must(sold<=available,'مقدار خروج نیاز به تطبیق صرافی دارد.',409)
  result.pnl=str(quote-usdFee-num(buy.cost)*sold/available)
  result.dust=str(available-sold)
  result.other ||= buy.other
 }
 return result
}
export async function exchange(env,m,op,b){
 must(m?.status==='active')
 const db=env.DB,uid=m.uid,l=getLevel(m),plan=plans[l-1]
 const link=await row(db,'SELECT * FROM connections WHERE uid=?',uid)
 if(op==='unlink'||op==='connect'){
  must(!(await row(db,"SELECT id FROM positions WHERE uid=? AND status IN ('open','opening','closing')",uid)),'ابتدا سفارش‌های واقعی این حساب را تعیین تکلیف کنید.',409)
  if(op==='unlink'){
   await run(db,"DELETE FROM connections WHERE uid=? AND NOT EXISTS (SELECT 1 FROM positions WHERE uid=? AND status IN ('open','opening','closing'))",uid,uid);return
  }
  must(l&&b.consent===true&&/^[a-zA-Z0-9]{32,128}$/.test(b.key)&&/^[a-zA-Z0-9]{32,128}$/.test(b.secret),'کلید اختصاصی HMAC و پذیرش ریسک لازم است.',400)
  const auth={key:b.key,secret:b.secret};await check(auth)
  const saved=await run(db,"INSERT OR REPLACE INTO connections(uid,cipher,mask) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM positions WHERE uid=? AND status IN ('open','opening','closing'))",uid,await seal(env,{uid,...auth}),auth.key.slice(-4),uid)
  must(saved.meta.changes,'حساب دارای سفارش باز است.',409);return
 }
 must(link,'ابتدا حساب صرافی را متصل کنید.')
 const auth=await seal(env,link.cipher,true)
 must(auth.uid===uid)
 const t=await row(db,'SELECT * FROM positions WHERE uid=? AND id=?',uid,String(b.id))
 const opening=op==='buy'||op==='reconcile'&&t?.status==='opening'
 const symbol=op==='buy'?b.symbol:t?.symbol
 must(coins.includes(symbol),'نماد مجاز نیست.')
 const pair=symbol+'USDT',id=op==='buy'?b.id:t.id
 let key=crypto.randomUUID().replaceAll('-',''),order
 if(op==='reconcile'){
  must(['opening','closing'].includes(t.status))
  key=t.order_key
  order=await signed(auth,'/api/v3/order',{symbol:pair,origClientOrderId:key})
  if(['CANCELED','EXPIRED','REJECTED'].includes(order.status)&&!Number(order.executedQty)){
   await run(db,'UPDATE positions SET status=? WHERE uid=? AND order_key=?',opening?'failed':'open',uid,key);return
  }
  must(order.status==='FILLED'||(['EXPIRED','CANCELED','EXPIRED_IN_MATCH'].includes(order.status)&&Number(order.executedQty)>0),'وضعیت هنوز قطعی نیست. حساب صرافی را بررسی کنید.',409)
  order.fills=await signed(auth,'/api/v3/myTrades',{symbol:pair,orderId:String(order.orderId)})
 }else{
  must(b.confirm===true&&/^[a-f0-9-]{36}$/.test(id),'تأیید آگاهانه لازم است.')
  if(opening)must(l&&coins.slice(0,plan.n).includes(symbol)&&Number.isSafeInteger(b.amount)&&b.amount>=10,'مبلغ صحیح حداقل ۱۰ تتر و اشتراک فعال لازم است.',400)
  else must(op==='sell'&&t.status==='open','موقعیت باز نیست.',409)
  await check(auth)
  const params={symbol:pair,side:opening?'BUY':'SELL',type:'MARKET',newClientOrderId:key,newOrderRespType:'FULL'}
  if(opening){
   params.quoteOrderQty=String(b.amount)
   const result=await run(db,"INSERT OR IGNORE INTO positions (id,uid,symbol,order_key,created,status) SELECT ?,?,?,?,?,'opening' WHERE (SELECT COUNT(*) FROM positions WHERE uid=? AND status IN ('opening','open','closing'))<? AND (SELECT cipher FROM connections WHERE uid=?)=?",id,uid,symbol,key,Date.now(),uid,plan.limit,uid,link.cipher)
   must(result.meta.changes,'درخواست تکراری یا سقف موقعیت پر است.',409)
  }else{
   const info=await (await fetch(host+'/api/v3/exchangeInfo?symbol='+pair)).json()
   const lot=info.symbols[0].filters.find(x=>x.filterType==='LOT_SIZE'),step=num(lot.stepSize),held=num(JSON.parse(t.entry).netQty)
   must(held>=step&&held>=num(lot.minQty),'مانده از حداقل فروش کمتر است.',409);params.quantity=str(held/step*step)
   must((await run(db,"UPDATE positions SET status='closing',order_key=? WHERE uid=? AND id=? AND status='open'",key,uid,id)).meta.changes,'سفارش در حال اجراست.',409)
  }
  try{order=await signed(auth,'/api/v3/order',params,'POST')}
  catch(e){
   if([-1013,-2010,-1015,-1021,-1022,-2015,-1100,-1111].includes(e.code)){
    await run(db,'UPDATE positions SET status=? WHERE uid=? AND order_key=?',opening?'failed':'open',uid,key);throw e
   }
   must(false,'پاسخ قطعی نیست. تکرار نکنید، وضعیت را همگام کنید.',409)
  }
 }
 must(order.status==='FILLED'||(['EXPIRED','CANCELED','EXPIRED_IN_MATCH'].includes(order.status)&&Number(order.executedQty)>0),'پر شدن کامل تأیید نشده است. سفارش صرافی را بررسی کنید.',409)
 const fill=JSON.stringify(summarize(symbol,order,opening?null:JSON.parse(t.entry)))
 if(opening)await run(db,"UPDATE positions SET status='open',entry=? WHERE uid=? AND order_key=? AND status='opening'",fill,uid,key)
 else await run(db,"UPDATE positions SET status='closed',exit_fill=?,ended=? WHERE uid=? AND order_key=? AND status='closing'",fill,Date.now(),uid,key)
}
