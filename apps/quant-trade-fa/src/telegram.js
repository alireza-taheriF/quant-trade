import {row,run,resolve,must} from './logic.js'
import {plans} from './terms.js'
export async function seal(env,payload,read=false){
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(env.CONFIG_KEY.match(/../g),v=>parseInt(v,16)),'AES-GCM',false,['encrypt','decrypt'])
 if(read){
  const a=Uint8Array.from(atob(payload),c=>c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:a.slice(0,12)},key,a.slice(12))))
 }
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const c=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(payload)))
 return btoa(String.fromCharCode(...iv,...new Uint8Array(c)))
}
async function tg(token,method,payload={}){
 const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(6000)})
 const j=await r.json();must(j.ok,'اتصال به ربات انجام نشد. توکن، شناسه و فرمان شروع را بررسی کنید.',502)
 return j.result
}
export async function configure(env,b){
 const db=env.DB,old=await row(db,'SELECT * FROM settings WHERE id=?',1)
 const payment=String(b.payment||'').trim().slice(0,500)
 if(!b.token && old){
  await run(db,'UPDATE settings SET payment=? WHERE id=1',payment);return
 }
 const token=String(b.token||'').trim(),chat=String(b.chat||'').trim()
 must(/^\d{5,16}:[\w-]{25,100}$/.test(token)&&/^[1-9]\d{3,15}$/.test(chat),'توکن و شناسه عددی خصوصی را بررسی کنید.',400)
 const w=await tg(token,'getWebhookInfo')
 must(!w.url,'از ربات اختصاصی بدون وب‌هوک استفاده کنید.',400)
 const check=await tg(token,'getChat',{chat_id:chat})
 must(check.type==='private'&&String(check.id)===chat,'فقط چت خصوصی مدیر مجاز است.')
 await tg(token,'sendMessage',{chat_id:chat,text:'کوانت‌ترید | اتصال تأیید عضویت برقرار شد. درخواست‌ها در همین گفت‌وگو نمایش داده می‌شوند.'})
 await run(db,'INSERT OR REPLACE INTO settings(id,cipher,payment,offset) VALUES(1,?,?,0)',await seal(env,{token,chat}),payment)
}
export async function notify(env,m,i=null){
 const setup=await row(env.DB,'SELECT cipher FROM settings WHERE id=?',1)
 if(!setup)return false
 const {token,chat}=await seal(env,setup.cipher,true),id=i?.id||m.request_id
 const detail=i?'بررسی پرداخت '+plans[i.plan-1].name+' · '+i.days+' روز'+'\n'+i.amount.toLocaleString('en-US')+' تومان\nپیگیری '+i.reference+'\nفقط پس از تطبیق با حساب بانکی تأیید کنید.':'عضویت و شروع ۷۲ ساعت آزمایشی'
 await tg(token,'sendMessage',{chat_id:chat,text:detail+'\n'+m.name+'\n'+m.email+'\nشناسه '+id.slice(0,8),reply_markup:{inline_keyboard:[[{text:i?'واریز تأیید شد':'تأیید عضویت',callback_data:'y:'+id},{text:'رد درخواست',callback_data:'n:'+id}]]}})
 await run(env.DB,i?'UPDATE invoices SET notified=? WHERE id=?':'UPDATE members SET notified=? WHERE request_id=?',Date.now(),id)
 return true
}
export async function sync(env){
 const db=env.DB,setup=await row(db,'SELECT * FROM settings WHERE id=?',1)
 if(!setup)return false
 const {token,chat}=await seal(env,setup.cipher,true)
 const updates=await tg(token,'getUpdates',{offset:setup.offset,limit:40,timeout:0,allowed_updates:['callback_query']})
 for(const u of updates){
  const q=u.callback_query
  if(q && q.message?.chat.type==='private' && String(q.from.id)===chat && String(q.message.chat.id)===chat && /^[yn]:[a-f0-9-]{36}$/.test(q.data)){
   const ok=q.data[0]==='y',changed=await resolve(db,q.data.slice(2),ok,Date.now())
   const msg=changed?(ok?'تأیید شد':'رد شد'):'قبلاً بررسی شده است'
   await tg(token,'answerCallbackQuery',{callback_query_id:q.id,text:msg}).catch(()=>{})
   if(changed)await tg(token,'editMessageText',{chat_id:chat,message_id:q.message.message_id,text:q.message.text+'\n'+msg}).catch(()=>{})
  }
  await run(db,'UPDATE settings SET offset=MAX(offset,?) WHERE id=1',u.update_id+1)
 }
 return true
}
