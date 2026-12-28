import {guard} from './access.js'
import {row,must} from './logic.js'
import {catalog} from './store.js'
import {hook,activate} from './telegram.js'
const reply=data=>Response.json(data,{headers:{'cache-control':'no-store'}})
export async function gateway(req,env,handle){
 must(req.method==='POST'&&!req.headers.get('oai-authenticated-user-id')&&!req.headers.get('oai-authenticated-user-email')&&req.headers.get('x-qt-server')==='1')
 const {op,body={},session='',secret}=await req.json()
 const db=env.DB,origin=new URL(req.url).origin
 if(op==='telegram')return reply(await hook(env,body,secret))
 if(op==='install-bot')return reply(await activate(env))
 must(/^[a-z]{2,16}$/.test(op)&&op!=='gateway'&&JSON.stringify(body).length<5000&&typeof session==='string'&&/^[a-f0-9-]{0,72}$/.test(session))
 const path='/api/'+op
 const headers={'content-type':'application/json',origin,cookie:'__Host-qt='+session}
 const request=()=>new Request(origin+path,{method:'POST',headers,body:JSON.stringify(body)})
 if(op==='scanalert')headers['x-qt-scan']='internal'
 if(op==='unlock'){
  const email=String(body.email||'').trim().toLowerCase()
  const a=await row(db,'SELECT m.uid FROM members m JOIN owner_access a ON a.uid=m.uid WHERE lower(m.email)=?',email)
  must(a,'ایمیل یا رمز صحیح نیست.')
  const r=await guard(request(),env,a.uid,email,path)
  const key=r.headers.get('set-cookie').match(/__Host-qt=([^;]+)/)[1]
  return reply({session:key})
 }
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(session))),x=>x.toString(16).padStart(2,'0')).join('')
 const a=session&&await row(db,'SELECT m.uid,m.email FROM members m JOIN owner_access a ON a.uid=m.uid WHERE a.session_hash=? AND a.expires>?',hash,Date.now())
 if(!a){
  if(op==='me')return reply({direct:true,locked:true,prices:(await catalog(db)).prices})
  if(op==='logout')return reply({ok:true})
  must(op==='register','دوباره وارد شوید.',401)
  const email=String(body.email||'').trim().toLowerCase()
  must(/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)&&email.length<=180&&email!==env.OWNER_EMAIL.toLowerCase()&&!(await row(db,'SELECT uid FROM members WHERE lower(email)=?',email)),'ایمیل نامعتبر یا ثبت شده است.',400)
  must(typeof body.password==='string'&&body.password.length>=12&&body.password.length<=128&&body.repeat===body.password,'رمز و تکرار آن را بررسی کنید.',400)
  headers['oai-authenticated-user-id']='web-'+crypto.randomUUID()
  headers['oai-authenticated-user-email']=email
  await handle(request(),env)
  const r=await guard(new Request(origin+'/api/unlock',{method:'POST',headers,body:JSON.stringify(body)}),env,headers['oai-authenticated-user-id'],email,'/api/unlock')
  return reply({session:r.headers.get('set-cookie').match(/__Host-qt=([^;]+)/)[1]})
 }
 headers['oai-authenticated-user-id']=a.uid
 headers['oai-authenticated-user-email']=a.email
 if(op==='logout')return guard(request(),env,a.uid,a.email,path)
 return handle(request(),env)
}
