import {readFileSync as read} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import market from './release/api/market.mjs'
import dollar from './release/api/dollar.mjs'
const html=read('release/public/index.html','utf8')
const nodes=Object.fromEntries([...html.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],{addEventListener(){}}]))
let click,dest
const document={addEventListener(k,f){if(k==='click')click=f},querySelector(){return {classList:{remove(){}}}},querySelectorAll:()=>[],getElementById:id=>nodes[id]}
const script=read('release/public/app.js','utf8')
runInNewContext(script,{document,window:{addEventListener(){}},location:{hostname:'quant-trade-fa.vercel.app',hash:'',assign(v){dest=v}},setInterval(){},fetch:async url=>url.includes('market?')?new Promise(()=>{}):Response.json({direct:true,locked:true})})
assert.ok(nodes.graph.innerHTML.includes('<rect'))
assert.ok(nodes.lessons.innerHTML.includes('مدیریت ریسک'))
assert.equal(nodes.prices.innerHTML.match(/data-act="plan"/g).length,3)
nodes.modal.showModal=()=>{};await click({target:{closest:()=>({classList:{contains:()=>false},dataset:{act:'join'}})}})
assert.ok(!dest&&nodes.content.innerHTML.includes('name="password"')&&nodes.content.innerHTML.includes('name="email"'))
assert.ok(!/CONFIG_KEY|OWNER_EMAIL|api.telegram.org/.test(script))
let code
const res={status(c){code=c;return this},setHeader(){},json(x){return x},end(){}}
await market({method:'GET',url:'/api/market?s=INVALID'},res)
assert.equal(code,400)
await market({method:'POST',url:'/api/market'},res)
assert.equal(code,405)
globalThis.fetch=async()=>Response.json({current:{price_dollar_rl:{p:'2,000,000',ts:new Date(Date.now()+12600000).toISOString().slice(0,19)}}})
assert.equal((await dollar({method:'GET',url:'/api/dollar'},res)).rate,200000)
console.log('Vercel bundle checks passed')
globalThis.fetch=async url=>url.includes('Ticker?')?Response.json({result:{XBTUSDT:{c:['123.2'],o:'123'}}},{headers:{date:new Date().toUTCString()}}):Response.json({result:{XBTUSDT:[3600,0].map(n=>[Math.floor(Date.now()/1000)-n,'122','124','120','123','123','2'])}})
for(let i=0;i<2;i++){
 const m=await market({method:'GET',url:'/api/market?i=1h&s=BTC'},res)
 assert.equal(m.source,'Kraken')
 assert.equal(m.ticks.BTC.p,'123.2')
 assert.equal(m.candles.length,2)
}
console.log('Market and cache verified')
