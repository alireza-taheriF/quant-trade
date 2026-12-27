import {coins,plans} from './terms.js'
export const H=3600000, month=720*H
export const getLevel=(m,now=Date.now())=>m?.status!=='active'?0:m.role==='owner'?3:m.expires>now?m.plan:0
export function net(capital,entry,exit){
 const price=x=>{let [a,b='']=String(x).split('.');return BigInt(a+b.padEnd(12,'0').slice(0,12))}
 const from=price(entry),to=price(exit)
 const n=BigInt(capital)*(to*9985n-from*10015n),d=from*10000n
 return Number((n+(n<0n?-1n:1n)*(d/2n))/d)
}
export const statement=(db,sql,...params)=>db.prepare(sql).bind(...params)
export const row=(db,...args)=>statement(db,...args).first()
export const all=async(db,...args)=>(await statement(db,...args).all()).results
export const run=(db,...args)=>statement(db,...args).run()
export function must(cond,msg='دسترسی مجاز نیست',status=403){if(!cond)throw Object.assign(new Error(msg),{status})}
export async function resolve(db,id,approve,now){
 const state=approve?'active':'rejected'
 let u=await run(db,"UPDATE members SET status=?,approved=?,expires=? WHERE request_id=? AND status='pending' AND role='member'",state,approve?now:null,approve?now+72*H:null,id)
 if(u.meta.changes)return true
 const i=await row(db,"SELECT * FROM invoices WHERE id=? AND status='pending'",id)
 if(!i)return false
 if(!approve)return !!(await run(db,"UPDATE invoices SET status='rejected',resolved=? WHERE id=? AND status='pending'",now,id)).meta.changes
 const accepted=await db.batch([
  statement(db,"UPDATE members SET plan=?, expires=MAX(expires,?)+? WHERE uid=? AND status='active' AND EXISTS (SELECT 1 FROM invoices WHERE id=? AND status='pending')",i.plan,now,i.days*24*H,i.uid,id),
  statement(db,"UPDATE invoices SET status='paid',resolved=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM members WHERE uid=invoices.uid AND status='active')",now,id)
 ])
 return !!accepted[0].meta.changes
}
export async function trade(db,m,action,b,quote,now){
 must(m?.status==='active')
 if(action==='close'){
  const t=await row(db,"SELECT * FROM trades WHERE id=? AND uid=? AND ended IS NULL",b.id,m.uid)
  must(t,'این موقعیت باز نیست.',409)
  const px=await quote(t.symbol)
  const result=await run(db,'UPDATE trades SET exit_price=?,ended=?,profit=? WHERE id=? AND uid=? AND ended IS NULL',px,now,net(t.capital,t.entry,px),b.id,m.uid)
  must(result.meta.changes,'قبلاً بسته شده است.',409)
  return
 }
 const l=getLevel(m,now),plan=plans[l-1]
 must(l && coins.slice(0,plan.n).includes(b.symbol),'اشتراک فعال برای این بازار لازم است.')
 const cap=Math.round(Number(b.amount)*1e6)
 must(Number.isSafeInteger(cap)&&cap>=1e7&&cap<=1e9,'مبلغ بین ۱۰ تا ۱۰۰۰ تتر وارد کنید.',400)
 const px=await quote(b.symbol)
 const result=await run(db,`INSERT OR IGNORE INTO trades(id,uid,symbol,capital,entry,started,note)
 SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM trades WHERE uid=? AND ended IS NULL) < ?
 AND ? <= 1000000000 + (SELECT COALESCE(SUM(CASE WHEN ended IS NULL THEN -capital ELSE profit END),0) FROM trades WHERE uid=?)
 AND EXISTS (SELECT 1 FROM members WHERE uid=? AND status='active' AND (role='owner' OR expires>?))`,crypto.randomUUID(),m.uid,b.symbol,cap,px,now,l===3?String(b.note||'').slice(0,300):'',m.uid,plan.limit,cap,m.uid,m.uid,now)
 must(result.meta.changes,'موجودی آزاد، سقف موقعیت یا تکراری بودن نماد را بررسی کنید.',409)
}
