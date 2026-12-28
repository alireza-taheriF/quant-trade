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
 const q=i?.payment_kind==='wallet'?await row(env.DB,'SELECT * FROM quotes WHERE id=?',i.quote):null
 const detail=i?'بررسی پرداخت '+plans[i.plan-1].name+' · '+i.days+' روز'+'\n'+(q?q.usd+' USDT '+q.destination:i.amount.toLocaleString('en-US')+' تومان')+'\nپیگیری '+i.reference+'\nفقط پس از تطبیق با حساب یا کیف پول تأیید کنید.':'عضویت و شروع ۷۲ ساعت آزمایشی'
 await tg(token,'sendMessage',{chat_id:chat,text:detail+'\n'+m.name+'\n'+m.email+'\nشناسه '+id.slice(0,8),reply_markup:{inline_keyboard:[[{text:i?'واریز تأیید شد':'تأیید عضویت',callback_data:'y:'+id},{text:'رد درخواست',callback_data:'n:'+id}]]}})
 await run(env.DB,i?'UPDATE invoices SET notified=? WHERE id=?':'UPDATE members SET notified=? WHERE request_id=?',Date.now(),id)
 return true
}
export async function sync(env){
 const db=env.DB,setup=await row(db,'SELECT * FROM settings WHERE id=?',1)
 if(!setup)return false
 const {token,chat}=await seal(env,setup.cipher,true)
 if(setup.webhook)return true
 const updates=await tg(token,'getUpdates',{offset:setup.offset,limit:40,timeout:0,allowed_updates:['message','callback_query']})
 for(const u of updates){
  await processUpdate(env,token,chat,u)
  await run(db,'UPDATE settings SET offset=MAX(offset,?) WHERE id=1',u.update_id+1)
 }
 return true
}
function menu(owner){
 const url='https://quant-trade-fa.vercel.app/#'
 return {inline_keyboard:[
  [{text:owner?'ورود به مدیریت':'اشتراک من و تحلیل ربات',url:url+'dashboard'}],
  [{text:'خرید و تمدید',url:url+'plans'},{text:'آموزش',url:url+'learn'}],
  [owner?{text:'درخواست‌های باز',callback_data:'pending'}:{text:'ارتباط مستقیم با پشتیبان',callback_data:'support'}]
 ]}
}
async function processUpdate(env,token,chat,u){
  const db=env.DB
  const q=u.callback_query
  if(q?.message?.chat.type==='private'&&q.from.id===q.message.chat.id&&['support','menu','pending'].includes(q.data)){
   const id=String(q.from.id),owner=id===chat
   await tg(token,'answerCallbackQuery',{callback_query_id:q.id}).catch(()=>{})
   if(q.data==='support'&&!owner){
    await run(db,'INSERT OR REPLACE INTO support_state VALUES(?,?)',id,Date.now())
    return tg(token,'sendMessage',{chat_id:id,text:'پیام بعدی همراه شناسه تلگرام به پشتیبان می‌رسد. رمز و کلید نفرست.',reply_markup:{inline_keyboard:[[{text:'لغو و بازگشت',callback_data:'menu'}]]}})
   }
   await run(db,'DELETE FROM support_state WHERE chat=?',id)
   let text='منوی کوانت‌ترید'
   if(owner&&q.data==='pending'){
    const counts=await row(db,"SELECT (SELECT count(*) FROM members WHERE status='pending') AS m,(SELECT count(*) FROM invoices WHERE status='pending') AS i")
    text='در انتظار بررسی · عضویت '+counts.m+' · پرداخت '+counts.i+'\nاز مدیریت سایت می‌توانید درخواست‌ها را دوباره به ربات بفرستید.'
   }
   return tg(token,'sendMessage',{chat_id:id,text,reply_markup:menu(owner)})
  }
  if(q && q.message?.chat.type==='private' && String(q.from.id)===chat && String(q.message.chat.id)===chat && /^[yn]:[a-f0-9-]{36}$/.test(q.data)){
   const ok=q.data[0]==='y',changed=await resolve(db,q.data.slice(2),ok,Date.now())
   let msg=changed?(ok?'تأیید شد':'رد شد'):'قبلاً بررسی شده است'
   if(ok&&changed){
    const id=q.data.slice(2)
    const a=await row(db,'SELECT plan,expires FROM members WHERE request_id=? OR uid=(SELECT uid FROM invoices WHERE id=?)',id,id)
    if(a)msg+=' · '+plans[a.plan-1].name+' فعال تا '+new Date(a.expires).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})
   }
   await tg(token,'answerCallbackQuery',{callback_query_id:q.id,text:msg}).catch(()=>{})
   if(changed)await tg(token,'editMessageText',{chat_id:chat,message_id:q.message.message_id,reply_markup:menu(true),text:q.message.text+'\n'+msg}).catch(()=>{})
  }
 const m=u.message
 if(!m||m.chat.type!=='private'||m.from?.is_bot||String(m.chat.id)!==String(m.from?.id))return
 const id=String(m.chat.id),label='ارتباط مستقیم با پشتیبان'
 const send=(text,extra={})=>tg(token,'sendMessage',{chat_id:id,text,...extra})
 if(m.text==='/stop'){
  await run(db,'DELETE FROM alerts WHERE chat=?',id)
  return send('هشدارهای این چت قطع شد.')
 }
 const code=m.text?.match(/^\/start qt_([a-f0-9-]{36})$/)?.[1]
 if(code){
  const r=await run(db,'UPDATE OR IGNORE alerts SET chat=?,code=NULL WHERE code=? AND expires>?',id,code,Date.now())
  return send(r.meta.changes?'هشدارهای اسکن فعال شد. برای قطع /stop را بفرست.':'لینک منقضی یا استفاده شده است یا چت قبلاً متصل شده. برای قطع اتصال قبلی /stop را بفرست.')
 }
 if(['/start','/menu','/cancel'].includes(m.text)){
  await run(db,'DELETE FROM support_state WHERE chat=?',id)
  return send('کوانت‌ترید · یک گزینه انتخاب کن.',{reply_markup:menu(id===chat)})
 }
 if(id===chat){
  const dest=m.reply_to_message?.text?.match(/^پیام پشتیبانی #([0-9]+)\n/)
  if(dest&&m.reply_to_message?.from?.is_bot)await tg(token,'copyMessage',{chat_id:dest[1],from_chat_id:chat,message_id:m.message_id})
  return
 }
 if(m.text===label||m.text==='/support'||m.text==='/start support'){
  await run(db,'INSERT OR REPLACE INTO support_state VALUES(?,?)',id,Date.now())
  return send('پیام بعدی همراه شناسه تلگرام به مدیر ارسال می‌شود. رمز و کلید خصوصی نفرست. لغو با /cancel')
 }
 const state=await row(db,'SELECT * FROM support_state WHERE chat=?',id)
 if(!state||Date.now()-state.started>900000)return send('برای ارتباط با پشتیبان /support را بزن.',{reply_markup:menu(false)})
 const head=await tg(token,'sendMessage',{chat_id:chat,text:'پیام پشتیبانی #'+id+'\n'+(m.from.username?'@'+m.from.username+' · ':'')+'برای پاسخ، روی همین پیام ریپلای کنید.'})
 await tg(token,'copyMessage',{chat_id:chat,from_chat_id:id,message_id:m.message_id,reply_parameters:{message_id:head.message_id}})
 await run(db,'DELETE FROM support_state WHERE chat=?',id)
 await send('پیامت به پشتیبان رسید. برای پیام دیگر /support را بزن.',{reply_markup:menu(false)})
}
const hookUrl='https://quant-trade-fa.vercel.app/api/gateway?op=telegram'
async function hookSecret(env,token){
 const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(env.CONFIG_KEY+'-webhook-'+token))
 return Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function activate(env){
 const s=await row(env.DB,'SELECT * FROM settings WHERE id=?',1)
 must(s,'ابتدا ربات را تنظیم کنید.',400)
 const {token}=await seal(env,s.cipher,true)
 const w=await tg(token,'getWebhookInfo')
 must(!w.url||w.url===hookUrl,'ربات وب‌هوک دیگری دارد.',409)
 await tg(token,'setWebhook',{url:hookUrl,secret_token:await hookSecret(env,token),allowed_updates:['message','callback_query'],max_connections:1})
 await run(env.DB,'UPDATE settings SET webhook=1 WHERE id=?',1)
 const status=await tg(token,'getWebhookInfo')
 return {active:status.url===hookUrl,pending:status.pending_update_count}
}
export async function hook(env,u,secret){
 const s=await row(env.DB,'SELECT * FROM settings WHERE id=?',1)
 must(s)
 const {token,chat}=await seal(env,s.cipher,true)
 must(secret===await hookSecret(env,token)&&Number.isSafeInteger(u.update_id))
 const key=token.split(':')[0]+'-'+u.update_id
 if(await row(env.DB,'SELECT id FROM tg_seen WHERE id=?',key))return {ok:true}
 await processUpdate(env,token,chat,u)
 await run(env.DB,'INSERT OR IGNORE INTO tg_seen VALUES(?,?)',key,Date.now())
 await run(env.DB,'DELETE FROM tg_seen WHERE received<?',Date.now()-172800000)
 return {ok:true}
}

export async function alertSettings(env,uid,action){
 const db=env.DB
 if(action==='off'){
  await run(db,'DELETE FROM alerts WHERE uid=?',uid)
  return {linked:false}
 }
 if(action==='status')return {linked:!!(await row(db,'SELECT chat FROM alerts WHERE uid=?',uid))?.chat}
 must(action==='link')
 const config=await row(db,'SELECT cipher FROM settings WHERE id=?',1)
 must(config,'ربات تنظیم نشده است.',503)
 const {token}=await seal(env,config.cipher,true)
 const bot=await tg(token,'getMe')
 must(/^[A-Za-z0-9_]+$/.test(bot.username))
 const code=crypto.randomUUID()
 await run(db,'INSERT OR REPLACE INTO alerts(uid,code,expires) VALUES(?,?,?)',uid,code,Date.now()+600000)
 return {url:'https://t.me/'+bot.username+'?start=qt_'+code}
}
export async function sendAlert(env,uid,signals){
 const db=env.DB,now=Date.now()
 const a=await row(db,'SELECT * FROM alerts WHERE uid=?',uid)
 if(!a?.chat||!signals.length)return false
 const claim=await run(db,'UPDATE alerts SET last_sent=? WHERE uid=? AND chat=? AND last_sent<?',now,uid,a.chat,now-240000)
 if(!claim.meta.changes)return false
 try{
  const {token}=await seal(env,(await row(db,'SELECT cipher FROM settings WHERE id=?',1)).cipher,true)
  const lines=signals.map(x=>x.symbol+'/USDT · '+(x.action==='entry'?'بررسی ورود':'بررسی خروج')+' · '+x.price)
  await tg(token,'sendMessage',{chat_id:a.chat,text:'اسکن ساعتی کوانت‌ترید\n'+lines.join('\n'),reply_markup:menu(false)})
  return true
 }catch(e){
  await run(db,'UPDATE alerts SET last_sent=0 WHERE uid=? AND last_sent=?',uid,now)
  throw e
 }
}
