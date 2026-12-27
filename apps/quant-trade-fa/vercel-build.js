import {build} from 'esbuild'
import {mkdirSync,readFileSync as read, writeFileSync as write,copyFileSync} from 'node:fs'
const root='release',portal='https://quant-trade-fa.orderlymite32768.chatgpt.site/'
mkdirSync(root+'/api',{recursive:true})
mkdirSync(root+'/public',{recursive:true})
let source=read('src/app.js','utf8')
function replaceBetween(a,b,t){const i=source.indexOf(a),j=source.indexOf(b,i);if(i<0||j<0)throw Error(a);source=source.slice(0,i)+t+'\n'+source.slice(j)}
replaceBetween('async function load()', 'function home(id)', `
async function load(){user={guest:true}}
async function join(){location.assign('${portal}#dashboard')}
async function plan(){location.assign('${portal}#plans')}
function marks(){}
`)
replaceBetween('async function reload(', "document.addEventListener('click'",'let busy=false')
replaceBetween("  if(a==='plans')"," }catch(err){",'')
replaceBetween("document.addEventListener('submit'","window.addEventListener('hashchange'",'')
source=source.split('let syncing=false')[0]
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
const prices=worker.slice(worker.indexOf('const feeds='),worker.indexOf('async function handle(')).replace('  Bybit:{',read('kraken.txt','utf8')+'  Bybit:{')
const entry=`import {coins} from './terms.js'
import {must,row,run} from './logic.js'
import {dollar} from './rate.js'
${prices}
const cache=new Map()
const db={prepare(){return {bind(name,time,payload){return {
 first(){const entry=cache.get(name);return entry?.time>time?entry:null},
 run(){cache.set(name,{time,payload})}
}}}}}
export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).end()
 const u=new URL(req.url,'https://localhost')
 try{
 const result=u.pathname==='/api/dollar'?await dollar():await market(db,u.searchParams.get('i')||'1h',u.searchParams.get('s')||'BTC')
 res.setHeader('Cache-Control','public, max-age=0, s-maxage=15')
 return res.status(200).json(result)
 }catch(e){return res.status(e.status||503).json({sources:e.failures,error:e.status?e.message:'سرویس قیمت در دسترس نیست'})}
}`
await build({stdin:{contents:entry,resolveDir:process.cwd()+'/src'},bundle:true,format:'esm',platform:'node',minify:true,outfile:root+'/api/market.mjs'})
write(root+'/api/dollar.mjs',"export {default} from './market.mjs'\n")
write(root+'/vercel.json',JSON.stringify({framework:null,outputDirectory:'public',headers:[{source:'/(.*)',headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'},{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'no-referrer'},{key:'Content-Security-Policy',value:"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}]}]},null,2))
