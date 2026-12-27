import {plans,coins,frames} from './terms.js'
import {must} from './logic.js'
export function analyze({source,candles},i,now=Date.now()){
 const ms=frames[i]*60000
 const bars=candles.map(c=>c.map(Number)).filter(c=>c[0]+ms<=now).slice(-70)
 const last=bars.at(-1),at=last?.[0]+ms
 must(bars.length===70&&now-at<ms&&bars.every(([t,o,h,l,c],j)=>
  t%ms===0&&(!j||t-bars[j-1][0]===ms)&&l>0&&l<=Math.min(o,c)&&h>=Math.max(o,c)&&Number.isFinite(h)),
 '۷۰ کندل بسته و پیوسته در دسترس نیست. تحلیل متوقف شد.',503)
 const ema=n=>bars.slice(1).reduce((a,b)=>a+(b[4]-a)*2/(n+1),bars[0][4])
 const fast=ema(20),slow=ema(50),price=last[4]
 let gain=0,loss=0,atr=0
 for(let j=bars.length-14;j<bars.length;j++){
  const [,,h,l,c]=bars[j],prev=bars[j-1][4]
  gain+=Math.max(c-prev,0);loss+=Math.max(prev-c,0)
  atr+=(Math.max(h,prev)-Math.min(l,prev))/14
 }
 const rsi=gain+loss?100*gain/(gain+loss):50
 const trend=price>fast&&fast>slow?'up':price<fast&&fast<slow?'down':'flat'
 const action=trend==='up'&&rsi>=50&&rsi<70&&atr>0&&price>1.5*atr?'entry':trend==='down'&&rsi<50?'exit':'wait'
 return {i,source,at,until:at+ms,price,fast,slow,rsi,trend,action,atr}
}
export async function advise(level,s,i,get){
 must(plans[level-1]&&coins.slice(0,plans[level-1].n).includes(s)&&plans[level-1].frames.includes(i),'این بازار یا بازه در اشتراک فعال شما نیست.')
 const a=analyze(await get(i,s),i)
 const {atr,...result}=a
 if(level===3){
  const other=({ '15m':'1h','1h':'4h','4h':'1d','1d':'4h'})[i]
  const b=analyze(await get(other,s),other)
  result.confirm={i:other,trend:b.trend,source:b.source,at:b.at}
  result.until=Math.min(a.until,b.until)
  if(a.trend!==b.trend)result.action='wait'
 }
 must(result.until>Date.now(),'کندل جدید بسته شد. تحلیل را تکرار کن.',503)
 if(level>=2&&result.action==='entry'){
  result.stop=a.price-1.5*atr
  result.target=a.price+3*atr
 }
 return result
}
