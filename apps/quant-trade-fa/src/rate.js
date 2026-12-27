import {must,run} from './logic.js'
import {plans} from './terms.js'
export async function dollar(){
 const result=await fetch('https://call1.tgju.org/ajax.json',{signal:AbortSignal.timeout(6000),redirect:'error'}).catch(()=>null)
 const item=result?.ok?(await result.json().catch(()=>null))?.current?.price_dollar_rl:null
 const rate=Number(String(item?.p).replaceAll(',',''))/10
 const published=Date.parse(String(item?.ts).replace(' ','T')+'+03:30')
 const age=Date.now()-published
 must(Number.isFinite(rate)&&rate>1000&&age>=-60000&&age<72*3600000,'نرخ معتبر دلار آزاد در دسترس نیست. واریز نکن و بعداً دوباره تلاش کن.',503)
 return {rate,published,live:age<900000}
}
export async function quote(db,uid,b){
 const plan=plans[b.plan-1]
 must(Number.isInteger(b.plan)&&plan&&[30,365].includes(b.days))
 const fx=await dollar(),usd=b.days===365?plan.annual:plan.price
 const amount=Math.round(fx.rate*usd),id=crypto.randomUUID(),expires=Date.now()+900000
 await run(db,'DELETE FROM quotes WHERE expires<? AND NOT EXISTS(SELECT 1 FROM invoices WHERE quote=quotes.id)',Date.now()-86400000)
 await run(db,'INSERT INTO quotes VALUES(?,?,?,?,?,?,?,?,?)',id,uid,b.plan,b.days,usd,fx.rate,fx.published,amount,expires)
 return {id,...fx,amount,usd,expires}
}
