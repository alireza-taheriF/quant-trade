const {PineTS}=require('pinets'),fs=require('fs');
const dir=process.argv[3]+'/', coin=process.argv[2]||'BTC';
const data=JSON.parse(fs.readFileSync(dir+coin+'.json'));
let src=fs.readFileSync(dir+'QuantTrade.pine','utf8');
src=src.replace(/bool eligible = .*/,'bool eligible = true').replace('input.bool(false','input.bool(true').replaceAll('syminfo.tickerid','"BINANCE:'+coin+'USDT"');
(async()=>{
const ctx=await new PineTS(data,coin+'USDT','60').run(src);
console.log(Object.keys(ctx.plots));for(const key of ['Net probability','Buy','Sell','Watch']) {
const a=ctx.plots[key]?.data||[];console.log(key,a.length,JSON.stringify(a.at(-2))?.slice(0,170));
fs.writeFileSync(dir+coin+key+'.json',JSON.stringify(a.map(x=>[x.time,x.value])));}
})().catch(e=>{console.error(e.message,e.stack.slice(0,500)); process.exitCode=1;})
