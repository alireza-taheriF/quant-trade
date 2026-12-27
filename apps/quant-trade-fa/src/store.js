import {row,run,must} from './logic.js'
import {plans} from './terms.js'
export async function catalog(db){
 const c=await row(db,'SELECT * FROM store_config WHERE id=?',1)
 const prices=c?JSON.parse(c.prices):plans.map(p=>p.price)
 return {prices,wallet:c?.wallet||'',network:c?.network||''}
}
export async function updateCatalog(db,b){
 const {prices}=b,wallet=String(b.wallet||'').trim(),network=wallet?b.network:''
 must(Array.isArray(prices)&&prices.length===3&&prices.every(v=>Number.isSafeInteger(v)&&v>0&&v<=100000),'هر سه قیمت ماهانه باید عدد صحیح بین ۱ تا ۱۰۰٬۰۰۰ دلار باشند.',400)
 if(wallet){
  must(['TRC20','ERC20','BEP20'].includes(network)&&(network==='TRC20'?/^T[1-9A-HJ-NP-Za-km-z]{33}$/:/^0x[0-9a-fA-F]{40}$/).test(wallet)&&!/^0x0+$/.test(wallet),'قالب آدرس با شبکه انتخابی سازگار نیست.',400)
  must(wallet===b.confirmWallet?.trim(),'تکرار آدرس درست نیست.',400)
 }
 await run(db,'INSERT OR REPLACE INTO store_config VALUES(1,?,?,?)',JSON.stringify(prices),wallet,network)
}
