import {DatabaseSync} from 'node:sqlite'
import {readFileSync as read} from 'node:fs'
import {createServer} from 'node:http'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {Readable} from 'node:stream'
export function base(){
 const db=new DatabaseSync(':memory:')
 db.exec(read('drizzle/0000_portal.sql','utf8'))
 db.exec(read('drizzle/0001_prices.sql','utf8'))
 db.exec(read('drizzle/0002_checkout.sql','utf8'))
 db.exec(read('drizzle/0003_desk.sql','utf8'))
 db.exec(read('drizzle/0004_alerts.sql','utf8'))
 return {prepare(sql){return {bind(...args){const s=db.prepare(sql);return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}}}},batch(q){db.exec('BEGIN');try{let a=q.map(x=>x.run());db.exec('COMMIT');return a}catch(e){db.exec('ROLLBACK');throw e}}}
}
if(process.argv[1]?.endsWith('/dev.js')){
execFileSync('node',['build.js'])
const worker=(await import('./dist/server/index.js')).default
const env={DB:base(),OWNER_EMAIL:'demo@example.invalid',CONFIG_KEY:randomBytes(32).toString('hex')}
const port=Number(process.argv[process.argv.indexOf('--port')+1])||Number(process.env.PORT)||5173
createServer(async(req,res)=>{
 const h=new Headers(req.headers);h.set('oai-authenticated-user-id','demo');h.set('oai-authenticated-user-email',env.OWNER_EMAIL)
 let r=await worker.fetch(new Request((h.get('origin')||'http://'+req.headers.host)+req.url,{headers:h,method:req.method,...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})}),env)
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
}).listen(port,'0.0.0.0')
}
