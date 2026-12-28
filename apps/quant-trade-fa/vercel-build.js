import {build} from 'esbuild'
import {mkdirSync,readFileSync as read, writeFileSync as write,copyFileSync} from 'node:fs'
const root='release'
mkdirSync(root+'/api',{recursive:true})
mkdirSync(root+'/public',{recursive:true})
let source=read('src/app.js','utf8')
copyFileSync('gateway.mjs',root+'/api/gateway.mjs')
source=source.replace("market.source+' · نقدی'","market.source+(market.source==='Kraken'?' · تغییر از ۰۰ UTC':' · نقدی')")
const app=(await build({stdin:{contents:source,resolveDir:process.cwd()+'/src'},bundle:true,write:false,format:'iife',minify:true})).outputFiles[0].text
const font=read('node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2')
const html=read('src/index.html','utf8').replace('<style>/*STYLE*/</style>','<link rel="stylesheet" href="/style.css">').replace('/*APP*/','').replace('<script type="module">','<script type="module" src="/app.js">')
write(root+'/public/index.html',html)
write(root+'/public/app.js',app)
write(root+'/public/style.css',read('src/style.css','utf8').replace('data:font/woff2;base64,FONTDATA','/vazir.woff2'))
write(root+'/public/vazir.woff2',font)
for(const name of ['FONT-LICENSE','ICON-LICENSE'])copyFileSync(name,root+'/public/'+name+'.txt')
const worker=read('src/worker.js','utf8')
const prices=worker.slice(worker.indexOf('const feeds='),worker.indexOf('async function handle('))
const entry=`import {coins} from './terms.js'
import {insights} from './insights.js'
import {advise} from './advice.js'
import {must,row,run} from './logic.js'
import {dollar} from './rate.js'
${prices}
const cache=new Map()
const db={prepare(){return {bind(name,time,payload){return {
 first(){const entry=cache.get(name);return entry?.time>time?entry:null},
 run(){cache.set(name,{time,payload})}
}}}}}
export default async function handler(req,res){
 const u=new URL(req.url,'https://localhost')
 const scanning=u.pathname==='/api/advice'&&u.searchParams.get('mode')==='scan'
 if(scanning?(req.method!=='POST'||req.headers.origin!=='https://quant-trade-fa.vercel.app'||!req.headers['content-type']?.startsWith('application/json')):req.method!=='GET')return res.status(405).end()
 try{
 if(u.pathname==='/api/advice'){
  res.setHeader('Cache-Control','private, no-store')
  const session=req.cookies?.['__Host-qt']
  must(session,'ابتدا وارد حساب شوید.',401)
  const gateway=(op,body)=>fetch('https://quant-trade-fa.orderlymite32768.chatgpt.site/api/gateway',{method:'POST',redirect:'error',headers:{'OAI-Sites-Authorization':'Bearer '+process.env.QT_SERVICE,'X-QT-Server':'1','Content-Type':'application/json'},body:JSON.stringify({op,session,body}),signal:AbortSignal.timeout(10000)})
  const r=await gateway('me')
  must(r.ok,'بررسی دسترسی انجام نشد.',503)
  const {level}=await r.json()
  if(u.searchParams.has('mode')){
   const notify=async signals=>{
    try{
     const response=await gateway('scanalert',{signals})
     return response.ok?(await response.json()).sent:null
    }catch{return null}
   }
   return res.status(200).json(await insights(level,u.searchParams,(i,s)=>market(db,i,s),req.body?.notify===true?notify:null))
  }
  return res.status(200).json(await advise(level,u.searchParams.get('s'),u.searchParams.get('i'),(i,s)=>market(db,i,s)))
 }
 const result=u.pathname==='/api/dollar'?await dollar():await market(db,u.searchParams.get('i')||'1h',u.searchParams.get('s')||'BTC')
 res.setHeader('Cache-Control','public, max-age=0, s-maxage=15')
 return res.status(200).json(result)
 }catch(e){return res.status(e.status||503).json({sources:e.failures,error:e.status?e.message:'سرویس قیمت در دسترس نیست'})}
}`
await build({stdin:{contents:entry,resolveDir:process.cwd()+'/src'},bundle:true,format:'esm',platform:'node',minify:true,outfile:root+'/api/market.mjs'})
write(root+'/api/advice.mjs',"export {default} from './market.mjs'\n")
write(root+'/api/dollar.mjs',"export {default} from './market.mjs'\n")
write(root+'/vercel.json',JSON.stringify({framework:null,outputDirectory:'public',headers:[{source:'/(.*)',headers:[{key:'Cache-Control',value:'no-store'},{key:'X-Robots-Tag',value:'noindex, nofollow'},{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'no-referrer'},{key:'Content-Security-Policy',value:"default-src 'self'; frame-src https://s.tradingview.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}]}]},null,2))
