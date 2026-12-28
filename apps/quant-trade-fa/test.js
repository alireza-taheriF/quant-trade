import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {base} from './dev.js'
import {version,terms,coins} from './src/terms.js'
import {net,row,H,month,resolve,run} from './src/logic.js'
import {summarize} from './src/exchange.js'
import worker from './dist/server/index.js'
const env={DB:base(),OWNER_EMAIL:'root@example.test',CONFIG_KEY:randomBytes(32).toString('hex')}
const origin='https://test.invalid'
const account={version,accept:true,name:'کاربر آزمایشی',signature:'کاربر آزمایشی'}
let cookie=''
const ask=async(uid,path='me',body,expected=200,from=origin)=>{
 const req=new Request(origin+'/api/'+path,{method:body?'POST':'GET',headers:{cookie:uid==='root'?cookie:'',origin:from,'content-type':'application/json',...(uid?{'oai-authenticated-user-id':uid,'oai-authenticated-user-email':uid+'@example.test'}:{})},body:body?JSON.stringify(body):undefined})
 const r=await worker.fetch(req,env);if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const data=await r.json();assert.equal(r.status,expected,path+' '+(data.error||''));return data
}
let publicFeed=''
let backup=false
let updates=[],message,price='100',allow=false,placed=0,stale=false,unclear=false
const original=globalThis.fetch
const order=(buy)=>({status:'FILLED',executedQty:'1',cummulativeQuoteQty:buy?'100':'105',fills:[{qty:'1',commission:'0.1',commissionAsset:'USDT'}]})
globalThis.fetch=async(url,opt)=>{
 const u=new URL(url)
 if(u.hostname==='api.kraken.com')return Response.json({}, {status:503})
 if(u.hostname==='call1.tgju.org')return Response.json({current:{price_dollar_rl:{p:'2,000,000',ts:new Date(Date.now()+12600000).toISOString().slice(0,19).replace('T',' ')}}})
 if(u.hostname==='api.telegram.org'){
  const b=JSON.parse(opt.body),method=u.pathname.split('/').pop()
  if(method==='sendMessage')message=b
  return Response.json({ok:true,result:method==='getChat'?{type:'private',id:12345}:method==='getUpdates'?updates.splice(0):{}})
 }
 if(u.hostname==='data-api.binance.vision'){
  if(u.pathname.endsWith('klines'))return Response.json([1,2].map(n=>[Date.now()-n,'1','2','1','2','3',Date.now()]))
  return Response.json(coins.map(s=>({symbol:s+'USDT',closeTime:Date.now()-(stale?300000:0),lastPrice:price,priceChangePercent:0})))
 }
 if(backup&&u.hostname==='www.okx.com')return Response.json({data:u.pathname.endsWith('tickers')?[{instId:'BTC-USDT',ts:Date.now(),open24h:'100',last:'101'}]:[1,2].map(n=>[Date.now()-n,'100','101','99','101','2'])})
 if(publicFeed==='Bybit'&&u.hostname==='api.bybit.com'){
  const list=u.pathname.endsWith('tickers')?[{symbol:'BTCUSDT',lastPrice:'101.23',price24hPcnt:'0.005'}]:[1,2].map(n=>[String(Date.now()-n),'1','2','1','2','3'])
  return Response.json({result:{list},time:Date.now()})
 }
 if(publicFeed==='Bitget'&&u.hostname==='api.bitget.com'){
  const data=u.pathname.endsWith('tickers')?[{symbol:'BTCUSDT',lastPr:'101.23',ts:Date.now(),change24h:'0.005'}]:[2,1].map(n=>[String(Date.now()-n),'1','2','1','2','3'])
  return Response.json({data})
 }
 if(['www.okx.com','api.kucoin.com','api.bybit.com','api.bitget.com'].includes(u.hostname))return Response.json({}, {status:503})
 assert.equal(u.hostname,'api.binance.com')
 if(u.pathname.endsWith('exchangeInfo'))return Response.json({symbols:[{filters:[{filterType:'LOT_SIZE',minQty:'0.00001',stepSize:'0.00001'}]}]})
 assert.ok(u.searchParams.get('signature'))
 if(u.pathname.endsWith('apiRestrictions'))return Response.json({enableReading:true,enableWithdrawals:!allow,enableSpotAndMarginTrading:true})
 if(u.pathname.endsWith('account'))return Response.json({canTrade:true,permissions:['SPOT']})
 if(u.pathname.endsWith('myTrades'))return Response.json(order(true).fills)
 if(u.pathname.endsWith('order')){
  if(opt.method==='POST'){placed++;if(unclear)throw Error('timeout')}
  return Response.json({...order(opt.method==='GET'||u.searchParams.get('side')==='BUY'),orderId:1234})
 }
 throw Error('unexpected network call')
}
const callback=(id,admin=12345,yes=true)=>updates.push({update_id:100+updates.length,callback_query:{data:(yes?'y:':'n:')+id,from:{id:admin},message:{chat:{type:'private',id:admin},text:'test'}}})
test('bundled Persian page starts, renders archived chart, lessons and plans',async()=>{
 const html=await (await worker.fetch(new Request(origin),env)).text()
 assert.ok(html.includes('dir="rtl"'))
 const nodes=Object.fromEntries([...html.split('<script')[0].matchAll(/ id="(\w+)"/g)].map(m=>[m[1],{addEventListener(){}}]))
 const document={addEventListener(){},querySelectorAll:()=>[],getElementById:id=>nodes[id]}
 const script=html.split('<script type="module">')[1].split('</script>')[0]
 runInNewContext(script,{document,window:{addEventListener(){}},location:{hash:''},setInterval(){},fetch:()=>new Promise(()=>{})})
 assert.ok(nodes.graph.innerHTML.includes('<rect'))
 assert.ok(nodes.lessons.innerHTML.includes('مدیریت ریسک'))
 assert.equal(nodes.prices.innerHTML.match(/data-act="plan"/g).length,3)
})
test('owner restricted, agreement required, cross-origin submissions blocked',async()=>{
 assert.ok((await ask(null)).guest)
 await ask(null,'register',account,401)
 assert.equal((await ask('root')).setup,true)
 await ask('root','register',account,401)
 const auth={email:env.OWNER_EMAIL,password:'example-password-123'}
 assert.equal((await ask('root')).email,env.OWNER_EMAIL)
 assert.match((await ask('root','unlock',{...auth,email:'other@example.test'},400)).error,/ایمیل/)
 assert.match((await ask('root','unlock',{...auth,password:'short'},400)).error,/رمز شخصی/)
 assert.equal((await ask('root')).setup,true)
 await ask('root','unlock',{...auth,repeat:auth.password})
 await ask('root','logout',{})
 await ask('root','config',{},401)
 await ask('root','unlock',{...auth,password:'another-password'},403)
 await ask('root','unlock',auth)
 await ask('root','register',{...account,accept:false},400)
 await ask('root','register',{...account,version:'0'},400)
 await ask('root','register',account,403,'https://other.invalid')
 await ask('root','register',account)
 assert.equal((await ask('root')).level,3)
 await ask('root','config',{token:'123456:'+ 'T'.repeat(30),chat:'12345',payment:'test'})
 assert.ok(!(await row(env.DB,'SELECT cipher FROM settings WHERE id=?',1)).cipher.includes('123456:'))
 await ask('alice','register',{...account,signature:'other'},400)
 await ask('alice','register',{...account,role:'owner'})
 const me=await ask('alice')
 assert.equal(me.owner,false);assert.equal(me.profile.status,'pending')
 assert.deepEqual(JSON.parse(me.profile.agreement),terms)
 await ask('alice','config',{},403)
 await ask('alice','open',{amount:100,symbol:'BTC'},403)
})
test('private Telegram admin alone can approve, 72h starts once',async()=>{
 const id=message.reply_markup.inline_keyboard[0][0].callback_data.slice(2)
 callback(id,77777);await ask('alice','sync',{})
 assert.equal((await ask('alice')).level,0)
 callback(id);await ask('alice','sync',{})
 const a=await ask('alice')
 assert.equal(a.level,2);assert.equal(a.profile.expires-a.profile.approved,72*H)
 assert.equal(await resolve(env.DB,id,true,Date.now()),false)
 await ask('alice','export',{},403)
 assert.equal((await ask('alice','research',{})).scenarios,null)
 await ask('bob','register',account)
 callback(message.reply_markup.inline_keyboard[0][0].callback_data.slice(2),12345,false)
 await ask('root','sync',{});assert.equal((await ask('bob')).profile.status,'rejected')
})
test('monthly receipt and duplicate approval are idempotent',async()=>{
 const until=(await ask('alice')).profile.expires
 const quote=await ask('alice','quote',{plan:1,days:30})
 assert.equal(quote.rate,200000)
 assert.equal((await ask('alice','quote',{plan:3,days:365})).amount,170880000)
 await ask('alice','invoice',{quote:quote.id,plan:2,ref:'۱۲۳۴۵'},409)
 await ask('alice','invoice',{quote:quote.id,plan:1,ref:'۱۲۳۴۵',amount:1})
 const inv=(await ask('alice')).invoice
 assert.equal(inv.amount,3800000);assert.equal(inv.status,'pending')
 callback(inv.id);callback(inv.id)
 await ask('alice','sync',{})
 const me=await ask('alice')
 assert.equal(me.level,1);assert.equal(me.profile.expires,until+month)
 await ask('alice','invoice',{quote:quote.id,plan:1,ref:'12345'},409)
 await ask('alice','research',{},403)
 await ask('alice','open',{symbol:'TRX',amount:50},403)
})
test('price freshness, per-user access, position limits, net P&L, close after expiry',async()=>{
 const b={symbol:'BTC',amount:100}
 stale=true;await ask('alice','open',b,503);stale=false
 await ask('alice','open',b)
 await ask('alice','open',{...b,symbol:'ETH'})
 await ask('alice','open',{...b,symbol:'SOL'})
 await ask('alice','open',{...b,symbol:'ADA'},409)
 const {id}= (await ask('alice')).trades.find(t=>t.symbol==='BTC')
 await ask('root','close',{id},409)
 await run(env.DB,'UPDATE members SET expires=? WHERE uid=?',1,'alice')
 await run(env.DB,'DELETE FROM price_cache WHERE name=?','Binance:tick');price='105'
 await ask('alice','close',{id})
 await ask('alice','close',{id},409)
 await ask('alice','open',b,403)
 assert.equal((await ask('alice')).trades.find(t=>t.symbol==='BTC').profit,4692500)
 assert.equal(net(100000000,'100','95'),-5292500)
})
test('exchange key permissions, consent, encryption, explicit buy/sell, replay protection',async()=>{
 const keys={key:'K'.repeat(45),secret:'S'.repeat(45),consent:true}
 await ask('root','connect',keys,403)
 allow=true;await ask('root','connect',keys)
 assert.ok(!JSON.stringify(await ask('root')).includes(keys.secret))
 const buy={amount:100,symbol:'BTC',id:crypto.randomUUID(),confirm:true}
 await ask('root','buy',{...buy,confirm:false},403)
 await ask('root','buy',buy);await ask('root','buy',buy,409)
 await ask('root','unlink',{},409)
 await ask('alice','sell',buy,403)
 await ask('root','sell',buy)
 await ask('root','sell',buy,409)
 assert.equal(placed,2)
 const pos=(await ask('root')).positions[0]
 assert.equal(pos.status,'closed');assert.equal(JSON.parse(pos.exit_fill).pnl,'4.8')
})
test('ambiguous exchange response reconciled without resubmission',async()=>{
 unclear=true
 const buy={amount:100,symbol:'ETH',id:crypto.randomUUID(),confirm:true}
 await ask('root','buy',buy,409)
 await ask('root','buy',buy,409)
 await ask('root','reconcile',{id:buy.id})
 assert.equal((await ask('root')).positions.find(t=>t.id===buy.id).status,'open')
 assert.equal(placed,3);unclear=false
})
test('fees in base or third asset, and residual amount',()=>{
 const entry=summarize('BTC',{...order(true),fills:[{qty:'1',commission:'.001',commissionAsset:'BTC'}]})
 const sale=summarize('BTC',{...order(false),executedQty:'0.998',fills:[{qty:'0.998',commission:'.01',commissionAsset:'BNB'}]},entry)
 assert.equal(entry.netQty,'0.999');assert.equal(sale.dust,'0.001');assert.equal(sale.other,true)
})
test.after(()=>{globalThis.fetch=original})

test('stale primary falls back only to a fresh spot market',async()=>{
 await run(env.DB,'DELETE FROM price_cache WHERE name=?','Binance:tick');stale=true;backup=true
 try{
  const result=await ask(null,'market')
  assert.equal(result.source,'OKX')
  assert.equal(result.ticks.BTC.p,'101')
  assert.equal(result.candles.length,2)
  backup=false;assert.equal((await ask(null,'market')).source,'OKX')
 }finally{stale=false;backup=false}
})

for(const feed of ['Bybit','Bitget'])test(feed+' spot candles in chronological order and decimal price', async()=>{
 await run(env.DB,'DELETE FROM price_cache WHERE name LIKE ?','%')
 publicFeed=feed
 try{
  const result=await ask(null,'market?i=4h&s=BTC')
  assert.equal(result.source,feed)
  assert.equal(result.ticks.BTC.p,'101.23')
  assert.equal(result.ticks.BTC.change,0.5)
  assert.ok(result.candles[0][0]<result.candles[1][0])
 }finally{publicFeed=''}
})
test('expired quote blocked, annual duration and spot access enforced',async()=>{
 await ask('alice','connect',{},403)
 const q=await ask('alice','quote',{plan:2,days:365})
 await run(env.DB,'UPDATE quotes SET expires=? WHERE id=?',1,q.id)
 await ask('alice','invoice',{quote:q.id,plan:2,ref:'998877'},409)
 const valid=await ask('alice','quote',{plan:2,days:365})
 await ask('alice','invoice',{quote:valid.id,plan:2,ref:'998877'})
 const inv=(await ask('alice')).invoice,now=Date.now()
 assert.equal(inv.amount,94080000)
 assert.ok(await resolve(env.DB,inv.id,true,now))
 assert.equal((await ask('alice')).profile.expires,now+365*24*H)
})
test('unavailable or outdated FX data cannot produce an invoice',async()=>{
 const original=globalThis.fetch
 try{
  globalThis.fetch=async()=>Response.json({current:{price_dollar_rl:{p:'1000000',ts:'2020-01-01 10:00:00'}}})
  await ask('alice','quote',{plan:1,days:30},503)
 }finally{globalThis.fetch=original}
})
async function bridge(op,body={},session='',secret,expected=200){
 const req=new Request(origin+'/api/gateway',{method:'POST',headers:{'x-qt-server':'1','content-type':'application/json'},body:JSON.stringify({op,body,session,secret})})
 const r=await worker.fetch(req,env);const data=await r.json();assert.equal(r.status,expected,op+' '+data.error);return data
}
test('direct owner login, manager catalog and member isolation',async()=>{
 const guest=await bridge('me');assert.ok(guest.direct&&!guest.email)
 const {session}=await bridge('unlock',{email:env.OWNER_EMAIL,password:'example-password-123'})
 assert.equal((await bridge('me',{},session)).owner,true)
 const wallet='0x'+'b'.repeat(40),changes={prices:[31,66,100],wallet,confirmWallet:wallet,network:'ERC20'}
 await bridge('catalog',changes,session)
 assert.deepEqual((await bridge('me')).prices,changes.prices)
 const q=await bridge('quote',{plan:2,days:365},session)
 assert.equal(q.usd,633.6);assert.equal(q.wallet,wallet)
 await bridge('catalog',{...changes,network:'TRC20'},session,null,400)
 const creds={...account,email:'new@example.test',password:'example-password-123',repeat:'example-password-123'}
 await bridge('register',{...creds,email:env.OWNER_EMAIL},'',null,400)
 const member=await bridge('register',creds)
 assert.equal((await bridge('me',{},member.session)).profile.status,'pending')
 await bridge('catalog',changes,member.session,null,403)
 await bridge('logout',{},session)
 assert.ok((await bridge('me',{},session)).locked)
})
test('authenticated support webhook, private routing, replay suppression',async()=>{
 let secret,keyboard;const sent=[],old=globalThis.fetch
 try{
 globalThis.fetch=async(url,opt)=>{
 const b=JSON.parse(opt.body);if(b.secret_token)secret=b.secret_token
 if(b.reply_markup)keyboard=b.reply_markup.inline_keyboard
 if(url.endsWith('copyMessage'))sent.push(b.chat_id)
 return Response.json({ok:true,result:{message_id:11}})
 }
 await bridge('install-bot')
 const message=(id,text)=>({update_id:id,message:{text,from:{id:4444},chat:{id:4444,type:'private'},message_id:id}})
 await bridge('telegram',message(8,'/support'),'','bad',403)
 await bridge('telegram',message(7,'/start'),'',secret)
 assert.ok(keyboard.flat().some(b=>b.url?.endsWith('#dashboard')))
 const data=keyboard.flat().find(b=>b.callback_data==='support').callback_data
 await bridge('telegram',{update_id:8,callback_query:{data,id:'q',from:{id:4444},message:message(7).message}},'',secret)
 await bridge('telegram',message(9,'help'),'',secret)
 await bridge('telegram',message(9,'help'),'',secret)
 assert.deepEqual(sent,['12345'])
 }finally{globalThis.fetch=old}
})
import {advise,analyze} from './src/advice.js'
import {frames} from './src/terms.js'
test('robot enforces tiers, rejects gaps and stale data, ignores open candle, requires confirmation',async()=>{
 const sample=(i,down=false)=>{
  const ms=frames[i]*60000,now=Math.floor(Date.now()/ms)*ms
  return {source:'Kraken',candles:Array.from({length:71},(_,j)=>{
   const p=down?200-j:100+j+(j%2?3:0)
   return [now-(70-j)*ms,p,p+1,p-1,p,10]
  })}
 }
 for(const args of [[0,'BTC','1h'],[1,'TRX','1h'],[1,'BTC','15m'],[2,'BTC','1d'],[2,coins[30],'1h']])await assert.rejects(advise(...args,sample),{status:403})
 const get=i=>sample(i)
 assert.ok((await advise(1,'BTC','1h',get)).stop>0)
 const a=await advise(2,'BTC','15m',get)
 assert.ok(a.action==='entry'&&a.target>a.price&&a.price>a.stop)
 assert.equal(a.price,172)
 assert.equal((await advise(3,'PEPE','1d',i=>sample(i,i==='4h'))).action,'wait')
 assert.equal((await advise(3,'PEPE','4h',i=>sample(i,true))).action,'exit')
 const x=get('1h')
 assert.throws(()=>analyze(x,'1h',Date.now()+3*H),{status:503})
 x.candles[50][0]-=H
 assert.throws(()=>analyze(x,'1h'),{status:503})
})
test('webhook activation and paid plan visible to same Vercel session, including retry',async()=>{
 let secret;const old=globalThis.fetch
 try{
  globalThis.fetch=async(url,opt)=>{
   const b=JSON.parse(opt.body);if(b.secret_token)secret=b.secret_token
   return Response.json({ok:true,result:{}})
  }
  await bridge('install-bot')
  const {session}=await bridge('register',{...account,email:'trial@example.test',password:'example-password-123',repeat:'example-password-123'})
  const read=()=>bridge('me',{},session)
  assert.equal((await read()).level,0)
  const m=await row(env.DB,'SELECT * FROM members WHERE email=?','trial@example.test')
  const approve=(n,id)=>bridge('telegram',{update_id:n,callback_query:{id:String(n),data:'y:'+id,from:{id:12345},message:{chat:{id:12345,type:'private'},text:'test'}}},'',secret)
  await approve(31,m.request_id)
  assert.equal((await read()).level,2)
  const q=await bridge('quote',{plan:3,days:30},session)
  await bridge('invoice',{quote:q.id,plan:3,kind:'wallet',ref:'c'.repeat(64)},session)
  const pending=await read()
  assert.equal(pending.invoice.status,'pending')
  await approve(32,pending.invoice.id)
  await approve(33,pending.invoice.id)
  await bridge('sync',{},session)
  const paid=await read()
  assert.equal(paid.level,3);assert.equal(paid.invoice.status,'paid')
  assert.equal(paid.profile.expires,pending.profile.expires+month)
 }finally{globalThis.fetch=old}
})
test('private scan alerts require opt-in and suppress repeat notifications',async()=>{
 const old=globalThis.fetch
 let secret,deliveries=0
 try{
  globalThis.fetch=async(url,opt)=>{
   const b=JSON.parse(opt.body)
   if(b.secret_token)secret=b.secret_token
   if(b.text?.includes('اسکن ساعتی')){assert.equal(b.chat_id,'77777');deliveries++}
   return Response.json({ok:true,result:{username:'qt_test_bot'}})
  }
  await bridge('install-bot')
  const {session}=await bridge('unlock',{email:'trial@example.test',password:'example-password-123'})
  const link=await bridge('alerts',{action:'link'},session)
  const code=new URL(link.url).searchParams.get('start')
  const data={signals:[{symbol:'BTC',action:'entry',price:100}]}
  assert.equal((await bridge('scanalert',data,session)).sent,false)
  await bridge('telegram',{update_id:41,message:{text:'/start '+code,chat:{type:'private',id:77777},from:{id:77777}}},'',secret)
  assert.equal((await bridge('alerts',{action:'status'},session)).linked,true)
  await bridge('scanalert',data,session)
  await bridge('scanalert',data,session)
  assert.equal(deliveries,1)
  await bridge('alerts',{action:'off'},session)
  assert.equal((await bridge('alerts',{action:'status'},session)).linked,false)
 }finally{globalThis.fetch=old}
})
