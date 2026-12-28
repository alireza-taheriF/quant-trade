import {analyze,advise} from './advice.js'
import {plans,coins,frames} from './terms.js'
import {must} from './logic.js'

const base='https://api.bitget.com/api/v2/spot/market/'
async function read(path){
 const r=await fetch(base+path,{signal:AbortSignal.timeout(6000)})
 const j=await r.json()
 must(r.ok&&j.code==='00000'&&j.data?.length,'داده بازار در دسترس نیست.',503)
 return j.data
}
export async function flow(s){
 const rows=await read('fills?symbol='+s+'USDT&limit=500')
 const fresh=rows.filter(t=>t.symbol===s+'USDT'&&Math.abs(Date.now()-t.ts)<3600000&&['buy','sell'].includes(t.side))
 must(fresh.length,'معامله تازه پیدا نشد.',503)
 const totals={buy:0,sell:0,count:0,sample:fresh.length,at:Math.max(...fresh.map(t=>+t.ts))}
 for(const t of fresh){
  const value=t.size*t.price
  if(value>=50000){totals[t.side]+=value;totals.count++}
 }
 return totals
}
let cachedNews
export async function headlines(){
 if(cachedNews?.expires>Date.now())return cachedNews.items
 const r=await fetch('https://www.coindesk.com/arc/outboundfeeds/rss/',{signal:AbortSignal.timeout(6000)})
 const items=[]
 for(const [item] of (await r.text()).matchAll(/<item>[^]*?<\/item>/g)){
  const title=item.match(/<title>([^]*?)<\/title>/)?.[1]?.replace(/^<!\[CDATA\[|\]\]>$/g,'').replaceAll('&amp;','&')
  const url=item.match(/<link>(https:\/\/www\.coindesk\.com\/[^<]+)<\/link>/)?.[1]
  const at=Date.parse(item.match(/<pubDate>([^<]+)/)?.[1])
  if(!title||!url||!at||at>Date.now()||Date.now()-at>3*86400000)continue
  const up=/\b(rally|rallies|surges?|gains?|rises?|approval|record high|inflows?|rebounds?|jumps?)\b/i.test(title)
  const down=/\b(crash|plunges?|drops?|falls?|hack|hacked|losses|outflows?|ban|sell-off|slumps?)\b/i.test(title)
  items.push({title,url,at,tone:Number(up)-Number(down)})
  if(items.length===6)break
 }
 must(items.length,'خبر تازه در دسترس نیست.',503)
 cachedNews={items,expires:Date.now()+300000}
 return items
}
export async function history(s,i,n,trail){
 const unit={'1h':'1h','15m':'15min','4h':'4h','1d':'1Dutc'}[i]
 const ms=frames[i]*60000
 const rows=await read('candles?symbol='+s+'USDT&granularity='+unit+'&limit='+n)
 const bars=rows.map(r=>r.slice(0,6).map(Number)).filter(r=>r[0]+ms<=Date.now()).sort((a,b)=>a[0]-b[0])
 analyze({candles:bars},i)
 let equity=1000,peak=1000,drawdown=0,wins=0,closed=0,position=null
 for(let j=70;j<bars.length;j++){
  const [time,open,high,low,close]=bars[j]
  const a=analyze({candles:bars.slice(j-70,j)},i,time)
  if(!position&&a.action==='entry')position={entry:open,stop:open-1.5*a.atr,target:open+3*a.atr}
  if(!position)continue
  const {entry,stop,target}=position
  const exit=a.action==='exit'||open<=stop||open>=target?open:low<=stop?stop:high>=target?target:null
  const value=equity*(exit??close)/entry*.9985/1.0015
  peak=Math.max(peak,value)
  drawdown=Math.max(drawdown,100*(1-value/peak))
  if(exit!==null){
   closed++
   if(value>equity)wins++
   equity=value
   position=null
  }else if(trail)position.stop=Math.max(stop,high*(1-trail/100))
 }
 return {closed,wins,net:equity-1000,drawdown,open:!!position,bars:bars.length,from:bars[69][0],to:bars.at(-1)[0]+ms}
}
export async function insights(level,query,market,notify){
 const s=query.get('s'),i=query.get('i'),mode=query.get('mode')
 const plan=plans[level-1]
 must(level>=2&&plan&&coins.slice(0,plan.n).includes(s)&&plan.frames.includes(i))
 if(mode==='research'){
  const n=level===3?Number(query.get('bars')||500):500
  const trail=level===3?Number(query.get('trail')||0):0
  must([200,500,1000].includes(n)&&[0,2,4,6].includes(trail))
  const results=await Promise.allSettled([flow(s),headlines(),history(s,i,n,trail)])
  return Object.fromEntries(['flow','news','history'].map((k,j)=>[k,results[j].value??null]))
 }
 must(mode==='scan')
 const symbols=[...new Set((query.get('watch')||s).split(','))]
 must(symbols.length<=10&&symbols.every(x=>coins.slice(0,plan.n).includes(x)))
 const signals=[]
 for(let j=0;j<symbols.length;j+=3){
  const block=await Promise.all(symbols.slice(j,j+3).map(async symbol=>{
   try{return {symbol,...await advise(level,symbol,'1h',market)}}
   catch{return {symbol,action:'missing'}}
  }))
  signals.push(...block)
 }
 const active=signals.filter(x=>['entry','exit'].includes(x.action)&&x.until>Date.now())
 const sent=active.length&&notify?await notify(active):false
 return {signals,sent}
}
