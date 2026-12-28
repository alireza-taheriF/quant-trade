import {advise} from './advice.js'
import {gateway} from './gateway.js'
import {catalog,updateCatalog} from './store.js'
import {guard} from './access.js'
import {quote,dollar} from './rate.js'
import {exchange} from "./exchange.js"
import {coins,terms,version,plans} from './terms.js'
import {net,row,run,all,trade,getLevel,must} from './logic.js'
import {alertSettings,sendAlert,activate,configure,notify,sync} from './telegram.js'
const headers={'cache-control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const json=(data,status=200)=>Response.json(data,{headers,status})
const feeds={
 '15m':['15m','15min',900000],
 '1h':['1H','1hour',3600000],
 '4h':['4H','4hour',14400000],
 '1d':['1Dutc','1day',86400000]
}
async function request(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(4200),headers:{Accept:'application/json'}})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r.json()
}
async function market(db,interval='1h',symbol='BTC',execution=false){
 must(coins.includes(symbol)&&Object.hasOwn(feeds,interval),'نماد نامعتبر',400)
 const [bar,type,duration]=feeds[interval]
 function validate(source,prices,candles){
  const ticks=Object.fromEntries(prices.filter(([s,p,c,at])=>coins.includes(s)&&/^\d+(\.\d+)?$/.test(p)&&+p>0&&Number.isFinite(+c)&&Math.abs(Date.now()-at)<120000).map(([s,p,c,at])=>[s,{p:String(p),change:+c,at:+at}]))
  if(!ticks[symbol]){
   const price=prices.find(x=>x[0]===symbol)
   throw Error(price?'stale tick '+Math.round((Date.now()-price[3])/1000):'missing symbol')
  }
  if(candles.length<2||Math.abs(Date.now()-candles.at(-1)[0])>duration+120000||!candles.every(c=>c.length===6&&c.every(n=>Number.isFinite(+n))))throw Error('incomplete or stale candle')
  return {source,ticks,candles}
 }
 const sources={
  Kraken:{
   url:'https://api.kraken.com/0/public/',
   async prices(){
    const response=await fetch(this.url+'Ticker?pair=XBTUSDT,ETHUSDT,SOLUSDT,BNBUSDT,XRPUSDT,ADAUSDT,AVAXUSDT,ATOMUSDT,BCHUSDT,DOTUSDT,LINKUSDT,LTCUSDT,XDGUSDT',{signal:AbortSignal.timeout(4000)})
    if(!response.ok)throw Error('HTTP '+response.status)
    const at=Date.parse(response.headers.get('date'))
    if(!Number.isFinite(at)||Math.abs(Date.now()-at)>120000)throw Error('stale tick')
    const result=(await response.json()).result
    return Object.entries(result).map(([key,t])=>[key.slice(0,-4).replace('XBT','BTC').replace('XDG','DOGE'),t.c[0],(t.c[0]/t.o-1)*100,at])
   },
   async bars(){
    const pair=(symbol==='BTC'?'XBT':symbol==='DOGE'?'XDG':symbol)+'USDT'
    const bars=await request(this.url+'OHLC?pair='+pair+'&interval='+(duration/60000))
    return bars.result[pair].slice(-80).map(([at,o,h,l,c,avg,v])=>[at*1000,o,h,l,c,v])
   }
  },
  Bybit:{
   url:'https://api.bybit.com/v5/market/',
   async prices(){
    const prices=await request(this.url+'tickers?category=spot')
    return prices.result.list.filter(x=>x.symbol.endsWith('USDT')).map(x=>[x.symbol.slice(0,-4),x.lastPrice,x.price24hPcnt*100,+prices.time])
   },
   async bars(){
    const unit=interval==='1d'?'D':duration/60000
    const bars=await request(this.url+'kline?category=spot&symbol='+symbol+'USDT&interval='+unit+'&limit=80')
    return bars.result.list.reverse().map(x=>[+x[0],...x.slice(1,6)])
   }
  },
  Bitget:{
   url:'https://api.bitget.com/api/v2/spot/market/',
   async prices(){
    const prices=await request(this.url+'tickers')
    return prices.data.filter(x=>x.symbol.endsWith('USDT')).map(x=>[x.symbol.slice(0,-4),x.lastPr,x.change24h*100,+x.ts])
   },
   async bars(){
    const unit=interval==='1d'?'1Dutc':interval==='15m'?'15min':interval
    const bars=await request(this.url+'candles?symbol='+symbol+'USDT&granularity='+unit+'&limit=80')
    return bars.data.map(x=>[+x[0],...x.slice(1,6)])
   }
  },
  KuCoin:{
   url:'https://api.kucoin.com/api/v1/market/',
   async prices(){
    const {data}=await request(this.url+'allTickers')
    return data.ticker.filter(x=>x.symbol.endsWith('-USDT')).map(x=>[x.symbol.slice(0,-5),x.last,x.changeRate*100,+data.time])
   },
   async bars(){
    const endAt=Math.floor(Date.now()/1000),startAt=endAt-duration*80/1000
    const bars=await request(this.url+'candles?type='+type+'&symbol='+symbol+'-USDT&startAt='+startAt+'&endAt='+endAt)
    return bars.data.slice(0,80).reverse().map(([at,o,c,h,l,v])=>[at*1000,o,h,l,c,v])
   }
  },
  OKX:{
   url:'https://www.okx.com/api/v5/market/',
   async prices(){
    const prices=await request(this.url+'tickers?instType=SPOT')
    return prices.data.filter(x=>x.instId.endsWith('-USDT')).map(x=>[x.instId.slice(0,-5),x.last,(x.last/x.open24h-1)*100,+x.ts])
   },
   async bars(){
    const bars=await request(this.url+'candles?instId='+symbol+'-USDT&bar='+bar+'&limit=80')
    return bars.data.reverse().map(x=>[+x[0],...x.slice(1,6)])
   }
  },
  Binance:{
   url:'https://data-api.binance.vision/api/v3/',
   async prices(){
    const list=await request(this.url+'ticker/24hr?symbols='+encodeURIComponent(JSON.stringify(coins.map(x=>x+'USDT'))))
    return list.map(x=>[x.symbol.slice(0,-4),x.lastPrice,x.priceChangePercent,x.closeTime])
   },
   async bars(){
    const candles=await request(this.url+'klines?interval='+interval+'&limit=80&symbol='+symbol+'USDT')
    return candles.map(a=>a.slice(0,6))
   }
  }
 }
 const read=async(name,lifetime)=>{
  const x=await row(db,'SELECT payload FROM price_cache WHERE name=? AND fetched>?',name,Date.now()-lifetime)
  return x?JSON.parse(x.payload):null
 }
 const save=(name,value)=>run(db,'INSERT OR REPLACE INTO price_cache(name,fetched,payload) VALUES(?,?,?)',name,Date.now(),JSON.stringify(value))
 const failures={}
 for(const [name,provider] of Object.entries(sources)){
  const key=name+':'+symbol+':'+interval
  try{
   const paused=await read(name+':pause',60000)
   let prices=await read(name+':tick',execution?5000:30000)
   if(!prices&&!paused){
    prices=(await provider.prices()).filter(x=>coins.includes(x[0]))
    if(prices.some(([s,p,c,t])=>s===symbol&&p>0&&Math.abs(Date.now()-t)<60000))await save(name+':tick',prices)
   }
   if(!prices)prices=await read(name+':tick',execution?15000:90000)
   if(!prices){failures[name]='cooldown';continue}
   if(execution){
    const tick=prices.find(x=>x[0]===symbol)
    if(tick&&Math.abs(Date.now()-tick[3])<60000&&/^\d+(\.\d+)?$/.test(tick[1])&&+tick[1]>0)return String(tick[1])
    continue
   }
   if(!prices.some(t=>t[0]===symbol))continue
   const cached=await read(key,paused?110000:45000)
   if(!cached&&paused)continue
   const bars=cached||await provider.bars()
   const result=validate(name,prices,bars)
   if(!cached)await save(key,bars)
   return result
  }catch(e){
   failures[name]=/^(HTTP [0-9]+|stale tick -?[0-9]+|missing symbol|incomplete or stale candle)$/.test(e.message)?e.message:e.name
   if(['HTTP 429','HTTP 403'].includes(e.message))await save(name+':pause',true)
  }
 }
 throw Object.assign(Error('قیمت تازه دریافت نشد. معامله مجازی تا اتصال منبع متوقف است.'),{status:503,failures})
}
async function handle(req,env){
 const u=new URL(req.url),path=u.pathname,db=env.DB
 if(path==='/api/gateway')return gateway(req,env,handle)
 if(path==='/')return new Response(SITE_PAGE,{headers:{...headers,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'self'; frame-src https://s.tradingview.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; script-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'"}})
 if(path==='/api/dollar')return json(await dollar())
 if(path==='/api/market')return json(await market(db,u.searchParams.get('i')||'1h',u.searchParams.get('s')||'BTC'))
 if(!path.startsWith('/api/'))return new Response('Not found',{status:404})
 const uid=req.headers.get('oai-authenticated-user-id'),email=req.headers.get('oai-authenticated-user-email')?.trim().toLowerCase()
 if(!uid||!email){must(path==='/api/me','ابتدا وارد حساب شوید.',401);return json({guest:true})}
 const admin=!!env.OWNER_EMAIL && env.OWNER_EMAIL.toLowerCase()===email
 if(admin){const reply=await guard(req,env,uid,email,path);if(reply)return reply}
 const me=()=>row(db,'SELECT * FROM members WHERE uid=?',uid)
 let m=await me();must(!m||m.role!=='owner'||admin)
 const owner=admin&&m?.role==='owner',now=Date.now(),level=getLevel(m,now)
 if(path==='/api/advice')return json(await advise(level,u.searchParams.get('s'),u.searchParams.get('i'),(i,s)=>market(db,i,s)))
 if(path==='/api/me'){
  const setup=await row(db,'SELECT payment FROM settings WHERE id=?',1)
  const data={...await catalog(db),email,admin,owner:!!owner,configured:!!setup,level}
  if(!m)return json(data)
  data.profile={name:m.name,status:m.status,expires:m.expires,notified:m.notified,signed:m.signed,signature:m.signature,version:m.terms_version,agreement:m.terms_text,approved:m.approved,plan:m.plan}
  if(m.status==='active'){
   data.connected=(await row(db,'SELECT mask FROM connections WHERE uid=?',uid))?.mask
   data.positions=await all(db,'SELECT * FROM positions WHERE uid=? ORDER BY created DESC',uid)
   data.payment=setup?.payment
   data.invoice=await row(db,"SELECT * FROM invoices WHERE uid=? ORDER BY created DESC LIMIT 1",uid)
   data.trades=await all(db,"SELECT * FROM trades WHERE uid=? ORDER BY started DESC",uid)
  }
  if(owner){
   data.users=await all(db,'SELECT request_id,name,email,status,plan,approved,expires,notified FROM members WHERE role=? ORDER BY signed DESC','member')
   data.requests=await all(db,"SELECT i.*,m.name,m.email FROM invoices i JOIN members m ON m.uid=i.uid WHERE i.status=?", 'pending')
  }
  return json(data)
 }
 must(req.method==='POST' && req.headers.get('origin')===u.origin && req.headers.get('content-type')?.startsWith('application/json'),'درخواست معتبر نیست.')
 const raw=await req.text();must(raw.length<5000,'حجم زیاد است',400)
 let b;try{b=JSON.parse(raw)}catch{};must(b&&typeof b==='object','درخواست نامعتبر',400);const op=path.slice(5)
 if(op==='alerts'){
  must(m&&(level>=2||b.action==='off'))
  return json(await alertSettings(env,uid,b.action))
 }
 if(op==='scanalert'){
  must(level>=2&&req.headers.get('x-qt-scan')==='internal')
  return json({sent:await sendAlert(env,uid,b.signals)})
 }
 if(op==='register'){
  must(!m,'برای این حساب درخواست ثبت شده است.',409)
  const name=String(b.name||'').trim()
  must(name.length>=4&&name.length<80&&/^[\p{L}\p{M} ‌.\-]+$/u.test(name)&&name===b.signature?.trim()&&b.accept===true&&b.version===version,'نام کامل، امضا و پذیرش همه بندها لازم است.',400)
  const r=await run(db,`INSERT OR IGNORE INTO members (uid,email,name,signature,terms_version,terms_text,signed,role,status,request_id,approved) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,uid,email,name,name,version,JSON.stringify(terms),now,admin?'owner':'member',admin?'active':'pending',crypto.randomUUID(),admin?now:null)
  must(r.meta.changes,'حساب تکراری است.',409)
  if(!admin)await notify(env,await me()).catch(()=>false)
 }else if(op==='catalog'){must(owner);await updateCatalog(db,b)
 }else if(op==='config'){
  must(owner);await configure(env,b);if(b.token&&new URL(req.url).hostname.endsWith('.chatgpt.site'))await activate(env)
 }else if(op==='sync'){
  must(m)
  if(owner||m?.status==='pending'||(await row(db,"SELECT id FROM invoices WHERE uid=? AND status='pending'",uid)))
   await sync(env)
 }else if(op==='resend'){
  must(owner)
  const inv=await row(db,"SELECT * FROM invoices WHERE id=? AND status='pending'",b.id)
  const user=inv?await row(db,'SELECT * FROM members WHERE uid=?',inv.uid):await row(db,"SELECT * FROM members WHERE request_id=? AND status='pending'",b.id)
  must(user&&await notify(env,user,inv),'اتصال تلگرام را بررسی کنید.',400)
 }else if(op==='quote'){
  must(m?.status==='active')
  return json(await quote(db,uid,b))
 }else if(op==='invoice'){
  must(!admin&&m?.status==='active')
  const plan=plans[b.plan-1],ref=String(b.ref||'').trim().normalize('NFKC').replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)%16)).toUpperCase()
  must(Number.isInteger(b.plan)&&plan&&/^[a-zA-Z0-9-]{5,128}$/.test(ref),'کد پیگیری معتبر وارد کنید.',400)
  must(!level||now<m.approved+72*3600000&&m.expires===m.approved+72*3600000||b.plan===m.plan,'تغییر سطح بعد از پایان دوره پرداختی امکان دارد.',409)
  if(b.kind!=='wallet')must((await row(db,'SELECT payment FROM settings WHERE id=?',1))?.payment,'اطلاعات واریز توسط مدیر ثبت نشده است.',400)
  const id=crypto.randomUUID()
  const q=await row(db,'SELECT * FROM quotes WHERE id=? AND uid=? AND plan=?',String(b.quote),uid,b.plan)
  must(q&&q.expires>now,'اعتبار نرخ تمام شده است. اگر پرداخت کردی دوباره واریز نکن و با پشتیبانی تماس بگیر.',409)
  const kind=b.kind==='wallet'?'wallet':'bank'
  if(kind==='bank')must(q.amount>0,'نرخ دلار در دسترس نیست.',400)
  if(kind==='wallet')must(q.destination&&/^(0X)?[A-F0-9]{64}$/.test(ref),'شناسه تراکنش شبکه معتبر نیست.',400)
  const r=await run(db,'INSERT OR IGNORE INTO invoices (id,uid,plan,amount,reference,created,quote,days,payment_kind) VALUES(?,?,?,?,?,?,?,?,?)',id,uid,b.plan,q.amount,ref,now,q.id,q.days,kind)
  must(r.meta.changes,'این کد استفاده شده یا درخواست دیگری باز است.',409)
  await notify(env,m,await row(db,'SELECT * FROM invoices WHERE id=?',id)).catch(()=>false)
 }else if(['buy','sell','connect','unlink','reconcile'].includes(op)){if(op==='buy'||op==='connect')must(level>=2,'برای معامله واقعی اشتراک راهبرد یا مدار لازم است.');await exchange(env,m,op,b)
 }else if(op==='open'||op==='close'){
  await trade(db,m,op,b,s=>market(db,'1h',s,true),now)
 }else if(op==='research'){
  must(level>=2)
  return json({models:RESEARCH,scenarios:level===3?SCENARIOS:null})
 }else if(op==='export'){
  must(level===3)
  return json(await all(db,'SELECT symbol,capital,entry,exit_price,started,ended,profit FROM trades WHERE uid=? ORDER BY started',uid))
 }else must(false,'مسیر پیدا نشد',404)
 return json({ok:true})
}
export default {async fetch(req,env){
 try{return await handle(req,env)}catch(e){return json({feeds:e.failures,error:e.status?e.message:'درخواست انجام نشد. اتصال سرویس را بررسی کنید.'},e.status||500)}
}}
