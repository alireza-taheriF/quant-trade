import {row,run,must} from './logic.js'
const encode=s=>new TextEncoder().encode(s)
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',encode(s)))
const cookie=(s,t)=>'__Host-qt='+s+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+t
async function verifier(password,salt,pepper){
 const key=await crypto.subtle.importKey('raw',encode(password),'PBKDF2',false,['deriveBits'])
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encode(salt+pepper),iterations:100000},key,256))
}
export async function guard(req,env,uid,email,path){
 const db=env.DB,now=Date.now(),a=await row(db,'SELECT * FROM owner_access WHERE uid=?',uid)
 const token=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-qt=([^;]+)/)?.[1]
 const opened=a&&token&&a.expires>now&&await sha(token)===a.session_hash
 if(path==='/api/unlock'||path==='/api/logout'){
  must(req.method==='POST'&&req.headers.get('origin')===new URL(req.url).origin&&req.headers.get('content-type')?.startsWith('application/json'))
  const send=(s,t)=>Response.json({ok:true},{headers:{'cache-control':'no-store','Set-Cookie':cookie(s,t)}})
  if(path==='/api/logout'){
   if(opened)await run(db,'UPDATE owner_access SET session_hash=NULL WHERE uid=?',uid)
   return send('',0)
  }
  const b=await req.json()
  must(typeof b.password==='string'&&b.password.length>=12&&b.password.length<=128 ,'رمز شخصی باید بین ۱۲ و ۱۲۸ کاراکتر باشد.',400)
  must(typeof b.email==='string'&&b.email.trim().toLowerCase()===email,'ایمیل با حساب تأییدشده مطابقت ندارد. صفحه را دوباره بارگذاری کن.',400)
  const salt=a?.salt||crypto.randomUUID()
  if(a){
   const ok=await run(db,'UPDATE owner_access SET attempts=CASE WHEN last_try<? THEN 1 ELSE attempts+1 END,last_try=? WHERE uid=? AND (attempts<6 OR last_try<?)',now-900000,now,uid,now-900000)
   must(ok.meta.changes,'۱۵ دقیقه دیگر دوباره تلاش کن.',429)
  }else must(b.repeat===b.password,'تکرار رمز یکسان نیست.',400)
  const v=await verifier(b.password,salt,env.CONFIG_KEY)
  if(a){
   let diff=0
   for(let i=0;i<v.length;i++)diff|=v.charCodeAt(i)^a.verifier.charCodeAt(i)
   must(diff===0,'اطلاعات ورود صحیح نیست.')
  }else must((await run(db,'INSERT OR IGNORE INTO owner_access(uid,salt,verifier) VALUES(?,?,?)',uid,salt,v)).meta.changes)
  const session=crypto.randomUUID()+crypto.randomUUID()
  await run(db,'UPDATE owner_access SET attempts=0,session_hash=?,expires=? WHERE uid=?',await sha(session),now+28800000,uid)
  return send(session,28800)
 }
 if(!opened){
  must(path==='/api/me','دوباره وارد حساب شوید.',401)
  return Response.json({locked:true,setup:!a,email},{headers:{'cache-control':'no-store'}})
 }
}
