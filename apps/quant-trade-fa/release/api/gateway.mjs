const allowed=new Set('me unlock register logout config catalog sync resend quote invoice buy sell connect unlink reconcile open close research export alerts telegram'.split(' '))
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const op=req.query.op
 const fail=(n,error)=>res.status(n).json({error})
 if(!allowed.has(op))return fail(404,'مسیر نامعتبر')
 if(op==='me'?req.method!=='GET':req.method!=='POST')return fail(405,'روش نامعتبر')
 if(op!=='me'&&op!=='telegram'&&(req.headers.origin!=='https://quant-trade-fa.vercel.app'||!req.headers['content-type']?.startsWith('application/json')))return fail(403,'درخواست معتبر نیست.')
 const secret=req.headers['x-telegram-bot-api-secret-token']
 if(op==='telegram'&&!secret)return fail(403,'رد شد')
 if(!process.env.QT_SERVICE)return fail(503,'اتصال سرور تنظیم نشده است.')
 try{
  const session=req.cookies['__Host-qt']||''
  const r=await fetch('https://quant-trade-fa.orderlymite32768.chatgpt.site/api/gateway',{method:'POST',redirect:'error',headers:{'OAI-Sites-Authorization':'Bearer '+process.env.QT_SERVICE,'X-QT-Server':'1','Content-Type':'application/json'},body:JSON.stringify({op,session,secret,body:req.body||{}}),signal:AbortSignal.timeout(45000)})
  const data=await r.json()
  if(data.session||op==='logout'){
   const token=data.session||''
   if(token&&!/^[a-f0-9-]{72}$/.test(token))throw Error()
   res.setHeader('Set-Cookie','__Host-qt='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(token?28800:0))
   delete data.session
  }
  return res.status(r.status).json(data)
 }catch{return fail(502,'پاسخ سرور دریافت نشد. پیش از تکرار سفارش، وضعیت را بررسی کنید.')}
}
