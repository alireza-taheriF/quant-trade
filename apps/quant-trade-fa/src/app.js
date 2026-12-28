import {createElement, Menu, X, Sparkles, ShieldCheck, Wallet, CirclePlay, ChartCandlestick, Gauge, BookOpen, Target, Receipt, ChartSpline, LockKeyhole, Settings, Check, ChevronDown, Download, RefreshCw, Play, Send} from 'lucide'
import {terms,version,plans,coins,frames} from './terms.js'
import {net} from './logic.js'
import charts from './charts.json'
import archive from './archive.json'
const icons={Menu,X,Sparkles,ShieldCheck,Wallet,CirclePlay,ChartCandlestick,Gauge,BookOpen,Target,Receipt,ChartSpline,LockKeyhole,Settings,Check,ChevronDown,Download,RefreshCw,Play,Send}
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';'),fa=(n,k=2)=>(+n).toLocaleString('fa-IR',{maximumFractionDigits:k}),en=n=>(+n).toLocaleString('en-US',{maximumFractionDigits:+n<1?8:2}),day=n=>new Date(n).toLocaleString('fa-IR',{dateStyle:'medium',timeStyle:'short'}),money=n=>fa(n/1e6,6)+' تتر',color=n=>n>=0?'up':'down',pct=n=>(n>0?'+':'')+(+n).toFixed(2)+'%'
const icon=n=>'<i data-i="'+n+'"></i>',paint=()=>document.querySelectorAll('[data-i]').forEach(x=>x.replaceWith(createElement(icons[x.dataset.i])))
let user, market, candle=true,symbol='BTC',interval='1h',lesson=0,toastTimer,view='paper',seq=0,tab='home'
const btn=(a,t,c='secondary',v='')=>'<button type="button" class="'+c+'" data-act="'+a+'" data-val="'+esc(v)+'">'+t+'</button>'
function toast(s){clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=s;toastTimer=setTimeout(()=>$('toast').hidden=true,5500)}
function modal(t,s){$('title').textContent=t;$('content').innerHTML=s;$('modal').showModal();$('modal').scrollTop=0;paint()}
async function api(path,b){
 const url=location.hostname==='quant-trade-fa.vercel.app'&&!/^(market|advice)\?/.test(path)?'/api/gateway?op='+encodeURIComponent(path):'/api/'+path
 const r=await fetch(url,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{})
 const d=await r.json().catch(()=>({error:'پاسخ سرور نامعتبر است.'}))
 if(d.error||!r.ok)throw Error(d.error||'مشکلی در ارتباط با سرور رخ داد.')
 return d
}
const names=['بیت‌کوین','اتریوم','سولانا','بایننس کوین','ریپل'],logos=['₿','♦','≋','❖','✕'],colors=['#fa941c','#6377f6','linear-gradient(135deg,#26efb3,#994bfb)','#eab321','#303447']
function token(s){const i=coins.indexOf(s);return '<span class="token" style="--color:'+(colors[i]||'#7356d1')+'">'+(logos[i]||s[0])+'</span>'}
function line(values,w,h){
 let min=Math.min(...values),max=Math.max(...values)
 return values.map((n,i)=>[i*w/(values.length-1),h-(n-min)/(max-min||1)*h])
}
function candleChart(a,interval,candle){
 let hi=Math.max(...a.map(v=>+v[2])),lo=Math.min(...a.map(v=>+v[3])),scale=v=>10+168*(hi-v)/(hi-lo||1),X=i=>i*421/(a.length-1)+3,pts=a.map((r,i)=>[X(i),scale(+r[4])]),str=pts.map(p=>p.join(',')).join(' '),end=pts.at(-1),vmax=Math.max(...a.map(x=>+x[5]))
 let html='<svg viewBox="0 0 500 233"><defs><linearGradient id="lg" x2="0" y2="1"><stop stop-color="#26cca0" stop-opacity=".48"/><stop offset="1" stop-color="#106550" stop-opacity="0"/></linearGradient></defs>'
 for(let i=0;i<5;i++){
  const y=10+i*42,x=4+104*i,stamp=new Date(a[Math.floor(i*(a.length-1)/4)][0])
  html+='<path d="M2 '+y+'H426 M'+x+' 10V197" stroke="#b7ddd7" opacity=".12" stroke-dasharray="4 4"/><text x="498" y="'+(y+3)+'" text-anchor="end">'+en(hi-(hi-lo)*i/4)+'</text><text x="'+x+'" y="226" text-anchor="'+(i?'middle':'start')+'">'+(interval==='15m'?stamp.toISOString().slice(11,16):stamp.toISOString().slice(5,10))+'</text>'
 }
 if(!candle)html+='<polygon points="3,198 '+str+' 424,198" fill="url(#lg)"/><polyline points="'+str+'" stroke="#64e6bb" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none" style="filter:drop-shadow(0 0 5px #51bd9880)"/><circle cx="424" cy="'+end[1]+'" r="9" fill="#6affc750"/><circle cx="424" cy="'+end[1]+'" r="4" fill="#abffe1"/>'
 a.forEach((v,i)=>{
 const x=X(i),c=+v[4]>=+v[1]?'#47dbb0':'#ff829a',y=scale(v[1]),z=scale(v[4])
 if(candle)html+='<path stroke="'+c+'" d="M'+x+' '+scale(v[2])+'V'+scale(v[3])+'"/><rect x="'+(x-1.6)+'" y="'+Math.min(y,z)+'" width="3.2" height="'+Math.max(1,Math.abs(y-z))+'" fill="'+c+'"/>'
 html+='<path stroke="'+c+'" stroke-width="3" opacity=".42" d="M'+x+' 201v-'+(+v[5]/vmax*31)+'"/><rect x="'+(x-2.6)+'" width="5.2" height="205" fill="transparent"><title>'+new Date(v[0]).toLocaleString('fa-IR')+' · '+en(v[4])+' USDT</title></rect>'
 })
 return html+'</svg>'
}
function draw(){
 const t=market.ticks[symbol],a=market.candles
 $('asset').innerHTML=token(symbol)+'<div><b>'+symbol+' / USDT</b><small>'+names[coins.indexOf(symbol)]+'</small></div>'
 $('price').textContent=en(t.p)
 $('change').textContent=pct(t.change);$('change').className=color(t.change)
 $('feed').innerHTML=market.archive?'آرشیو · '+new Date(t.at).toLocaleDateString('fa-IR'):'<span class="up">●</span> '+market.source+' · نقدی'
 $('graph').innerHTML=candleChart(a,interval,candle)
 $('intervals').innerHTML=['15m','1h','4h','1d'].map((k,i)=>btn('interval',['۱۵ دقیقه','۱ ساعت','۴ ساعت','۱ روز'][i],k===interval?'chosen':'',k)).join('')
 $('coins').innerHTML=coins.slice(0,5).map(s=>{
 let q=market.ticks[s];if(!q)return '';let points=line(archive[s].slice(-30).map(v=>v[4]),55,23)
 return btn('symbol',token(s)+'<div><strong>'+s+'</strong><small>$'+en(q.p)+'</small></div>'+(market.archive?'<svg viewBox="-1 -2 58 27"><polyline points="'+points.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="'+(q.change>=0?'#56e5b3':'#ff829a')+'" stroke-width="2"/></svg>':'')+'<span class="'+color(q.change)+'">'+pct(q.change)+'</span>','ticker',s)
 }).join('')
}
function fallback(){
 market={archive:true,candles:charts[symbol+interval]||archive[symbol],ticks:Object.fromEntries(coins.filter(s=>archive[s]).map(s=>{let a=archive[s];return [s,{p:a.at(-1)[4],change:100*(a.at(-1)[4]/a.at(-25)[4]-1),at:a.at(-1)[0]}]}))}
}
async function refresh(manual=false){
 const id=++seq
 try{let x=await api('market?s='+symbol+'&i='+interval);if(id!==seq)return;market=x}
 catch{if(id!==seq)return;fallback();if(manual)toast('قیمت به‌روز در دسترس نیست. آرشیو بازار نمایش داده می‌شود.')}
 draw();if(tab==='desk')marks()
}
const lessons=[
 ['آشنایی با بازار','ChartCandlestick','جفت‌ارز را چطور بخوانیم؟','در BTC/USDT قیمت نشان می‌دهد برای یک بیت‌کوین چند تتر لازم است. هر شمع چهار قیمت آغاز، بیشینه، کمینه و پایان را نشان می‌دهد. نماد را از ردیف بازار انتخاب کن و با دکمه نمودار، نمایش شمعی را امتحان کن.'],
 ['مدیریت ریسک','ShieldCheck','اول اندازه معامله را تعیین کن','اگر سرمایه‌ات ۱٬۰۰۰ تتر و ریسک قابل‌قبول ۱٪ باشد، بودجه زیان تو ۱۰ تتر است. با فاصله ۵٪ تا خروج فرضی و حدود ۰٫۳٪ هزینه، اندازه موقعیت تقریبی ۱۸۹ تتر است. این محاسبه سفارش حد ضرر نمی‌گذارد.'],
 ['تمرین ورود و خروج','Target','یک معامله آزمایشی بساز','بعد از تأیید عضویت وارد داشبورد شو. معامله مجازی را انتخاب کن، نماد و مبلغ را مشخص کن و خرید را بزن. برای فروش کل مقدار باقی‌مانده، در موقعیت‌های باز دکمه بستن را بزن. پیش از ورود به بازار واقعی همین مراحل را تمرین کن.'],
 ['محاسبه سود خالص','Receipt','هزینه‌ها چه اثری دارند؟','اگر ۱۰۰ تتر خرید کنی و قیمت ۵٪ رشد کند، ارزش فروش ۱۰۵ تتر می‌شود. مجموع هزینه دو طرف ۰٫۳۰۷۵ تتر و سود خالص ۴٫۶۹۲۵ تتر است. تغییر قیمت را در مثال زیر امتحان کن.'],
 ['بررسی استراتژی','Gauge','فقط نرخ برد را نبین','ممکن است ده برد کوچک با یک زیان بزرگ از بین بروند. افت سرمایه، سود خالص و تعداد دوره‌های مستقل را کنار نرخ برد ببین. در آزمایش تاریخی پروژه با تأخیر دو ساعت، نرخ برد پنج‌ارزی به حدود ۶۹٪ رسید. این عدد پیش‌بینی آینده نیست.']
]
function teach(){
 $('lessons').innerHTML=lessons.map(([a,i],k)=>btn('lesson',icon(i)+a,'lesson '+(lesson===k?'current':''),k)).join('')
 const [,i,h,p]=lessons[lesson]
 $('class').innerHTML='<span class="kicker">درس '+fa(lesson+1)+' از ۵</span><h3>'+h+'</h3><p>'+p+'</p>'+(lesson===3?'<label>تغییر قیمت <input type="range" min="-20" max="20" value="5" id="move" dir="ltr"></label><p id="demo"></p>':'')+btn(lesson===4?'join':'lesson',lesson===4?'شروع دوره آزمایشی':'درس بعدی','secondary',lesson+1)
 if($('move')){let m=$('move');m.oninput=()=>$('demo').textContent=fa(m.value)+'٪ تغییر · سود خالص '+money(net(100000000,'100',String(100+(+m.value))));m.oninput()}
 paint()
}
const extras=[
 ['۳ موقعیت مجازی هم‌زمان با دفتر سود خالص','تحلیل یک‌ساعته و نمودار TradingView','هدف و حد ضرر پیشنهادی هنگام ورود','دستیار مرورگر برای صفحهٔ صرافی'],
 ['۱۵ موقعیت هم‌زمان در هر حالت و سفارش دستی Binance اسپات','تحلیل ۱۵ دقیقه تا ۴ ساعت، هدف و حد ضرر، دستیار مرورگر','اسکن فهرست شخصی هر ۱۵ دقیقه با داشبورد فعال و هشدار تلگرام','جریان معاملات بزرگ و لحن اخبار بازار','آزمون تاریخی و محاسبه اندازه موقعیت'],
 ['۳۰ موقعیت در هر حالت و تمام ابزارهای راهبرد','اسکن هر ۵ دقیقه با داشبورد فعال و هشدار تلگرام','تحلیل روزانه و تأیید روند در دو بازه','آزمون قابل تنظیم با حد متحرک شبیه‌سازی‌شده','پایش ریسک سبد مجازی، یادداشت و خروجی CSV']
]
let annual=false
function pricing(){
 $('period').innerHTML=btn('period','ماهانه',annual?'plain':'primary','month')+btn('period','سالانه · ۲۰٪ تخفیف',annual?'primary':'plain','year')
 $('prices').innerHTML=plans.map((p,k)=>'<div class="card '+(k===1?'mid':'')+'"><div class="row"><h3>'+p.name+'</h3>'+(k===1?'<span class="tag">پیشنهاد ویژه</span>':'')+'</div><p>'+['تمرین ورود و خروج','پیدا کردن فرصت‌های بازار','آزمون و مدیریت سبد'][k]+'</p><p><strong>'+fa(annual?p.annual:p.price)+'</strong> دلار</p><span class="muted">'+(annual?'۳۶۵ روز · ماهی '+fa(p.annual/12)+' دلار':'برای ۳۰ روز')+'</span><ul><li>'+fa(p.n)+' بازار نقدی</li>'+extras[k].map(a=>'<li>'+a+'</li>').join('')+'</ul>'+btn('plan','انتخاب '+p.name,k===1?'primary':'secondary',k+1)+'</div>').join('')
}
pricing()
const field=(label,name,opts='')=>'<label>'+label+'<input autocomplete="off" name="'+name+'" '+opts+' required></label>'
const form=(op,fields,title)=>'<form data-op="'+op+'">'+fields+'<div class="error" role="alert"></div><button class="primary">'+title+'</button></form>'
const agree=t=>'<label class="agree"><input type="checkbox" name="accept" required>'+t+'</label>'
const rules=(data=terms)=>'<div class="rules">'+data.map(([h,p])=>'<h4>'+esc(h)+'</h4><p>'+esc(p)+'</p>').join('')+'</div>'
function legal(){
 const p=user?.profile
 modal('سیاست‌ها و توافق‌نامه',rules(p?JSON.parse(p.agreement):terms)+(p?'<p>امضا · '+esc(p.signature)+' · '+day(p.signed)+' · نسخه '+p.version+'</p>':'')+btn('print','چاپ یا ذخیره PDF'))
}
async function load(){
 user=await api('me')
 if(user.prices){plans.forEach((p,i)=>{p.price=user.prices[i];p.annual=Math.round(p.price*960)/100});pricing()}
 $('login').textContent=user.profile?'حساب من':'ورود'
 $('join').textContent=user.profile?'داشبورد':'ثبت‌نام رایگان'
}
function credentials(signup){
 return '<label>ایمیل<input type="email" name="email" autocomplete="username" required dir="ltr"></label><label>رمز شخصی<input type="password" minlength="12" maxlength="128" dir="ltr" name="password" autocomplete="'+(signup?'new-password':'current-password')+'" required></label>'+(signup?field('تکرار رمز · حداقل ۱۲ کاراکتر','repeat','type="password" dir="ltr" minlength="12" maxlength="128"'):'')
}
function registerWeb(){
 modal('درخواست عضویت',form('register',credentials(true)+field('نام و نام خانوادگی','name','maxlength="79"')+'<h4>توافق‌نامه نسخه '+version+'</h4>'+rules()+btn('print','نسخه قابل چاپ','plain')+field('امضای الکترونیکی · نام کامل خود را تکرار کن','signature')+agree('شرایط را خواندم و ارسال نام و ایمیل برای تأیید مدیر در تلگرام را می‌پذیرم.'),'امضا و ثبت درخواست')+btn('join','قبلاً ثبت‌نام کرده‌ام','plain'))
}
function shop(){
 const wallet=esc(user.wallet)
 modal('تعرفه و کیف پول',form('catalog','<p>قیمت ماهانه به دلار · سالانه با ۲۰٪ تخفیف محاسبه می‌شود. استعلام‌های قبلی تا پایان اعتبارشان حفظ می‌شوند.</p>'+plans.map((p,i)=>field(p.name+' · سالانه '+fa(p.annual)+' دلار','p'+i,'type="number" dir="ltr" min="1" max="100000" value="'+p.price+'"')).join('')+'<h4>دریافت تتر (USDT)</h4><label>شبکه<select name="network" dir="ltr">'+['TRC20','ERC20','BEP20'].map(n=>'<option '+(user.network===n?'selected':'')+'>'+n+'</option>').join('')+'</select></label><p>فقط آدرس عمومی دریافت تتر را وارد کن. شبکه را با کیف پول تطبیق بده. با خالی کردن آدرس، پرداخت رمزارزی غیرفعال می‌شود.</p><label>آدرس دریافت<input dir="ltr" name="wallet" autocomplete="off" value="'+wallet+'"></label><label>تکرار آدرس<input dir="ltr" name="confirmWallet" autocomplete="off" value="'+wallet+'"></label>'+agree('قیمت‌ها و مقصد واریز را بررسی کردم.'),'ذخیره قیمت و کیف پول'))
}
async function join(signup=false){
 await load()
 if(user.direct){
  if(signup)return registerWeb()
  modal('ورود به حساب',form('unlock',credentials(false),'ورود به داشبورد')+btn('signup','ایجاد حساب','plain'))
  return
 }
 if(user.locked){
  const init=user.setup
  modal(init?'تعیین رمز شخصی':'ورود به حساب',form('unlock','<p>'+(init?'برای اولین ورود یک رمز مخصوص این سایت بساز. از رمز ChatGPT استفاده نکن.':'رمز شخصی همین سایت را وارد کن.')+'</p><label>ایمیل تأییدشده<input type="text" dir="ltr" readonly autocomplete="username" value="'+esc(user.email)+'"></label>'+field('رمز شخصی · حداقل ۱۲ کاراکتر','password','type="password" dir="ltr" minlength="12" maxlength="128"')+(init?field('تکرار رمز','repeat','type="password" dir="ltr"'):' '),init?'ذخیره رمز و ادامه':'ورود'))
  return
 }
 if(user.guest){modal('ورود به کوانت‌ترید','<p>با حساب خود وارد شو تا مشخصات عضویت و امضا ثبت شود.</p><a class="primary" target="_top" href="/signin-with-chatgpt?returnTo=%2F%23register">ورود با ChatGPT</a>');return}
 if(user.profile){
  const manage=location.hash==='#admin'
  if(!assistant)history.replaceState(null,'','#dashboard')
  renderDesk()
  scrollTo(0,0)
  if(manage&&user.owner)admin()
  if(manage&&!user.owner)toast('دسترسی مدیریت برای این حساب فعال نیست.')
  return
 }
 modal('درخواست عضویت','<p>'+esc(user.email)+' · '+(user.admin?'تکمیل مشخصات':'فعال‌سازی پس از تأیید مدیر در تلگرام')+'</p>'+
 form('register',field('نام و نام خانوادگی','name','maxlength="79"')+'<h4>توافق‌نامه نسخه '+version+'</h4>'+rules()+btn('print','نسخه قابل چاپ','plain')+field('امضای الکترونیکی · نام کاملت را دوباره بنویس','signature')+agree('همه بندها را خواندم و می‌پذیرم. ارسال مشخصاتم به مدیر در تلگرام را تأیید می‌کنم.'),'امضا و ثبت درخواست'))
}
async function plan(id){
 const p=plans[id-1]
 if(!user?.profile||user.profile.status!=='active')return join()
 const title='اشتراک '+p.name
 if(!user.owner&&user.invoice?.status==='pending')return modal(title,'یک پرداخت در انتظار بررسی مدیر داری.')
 if(!user.owner&&user.level&&user.profile.plan!==id&&user.profile.expires>user.profile.approved+72*3600000)return modal(title,'تغییر سطح پس از پایان دوره فعلی ممکن است.')
 const days=annual?365:30,usd=annual?p.annual:p.price
 modal(title,'<p id="quoting">دریافت نرخ دلار آزاد…</p>')
 const pending=$('quoting')
 try{
  const q=await api('quote',{plan:id,days})
  if(!pending.isConnected)return
  const date=n=>new Date(n).toLocaleString('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'})
  const total='<div class="bill"><h3>'+fa(q.usd)+' دلار · '+fa(days)+' روز</h3>'+(q.rate?'<p>'+(q.live?'نرخ لحظه‌ای دلار آزاد':'آخرین نرخ منتشرشده، غیرلحظه‌ای')+' · '+fa(q.rate)+' تومان</p><small>شبکه طلا و ارز · '+date(q.published)+' به وقت تهران</small><h2>'+fa(q.amount)+' تومان</h2>':'<p>نرخ دلار در دسترس نیست. پرداخت تومانی غیرفعال است.</p>')+'اعتبار مبلغ تا '+date(q.expires)+'</div>'
  const bank=q.rate&&user.payment
  const destination=q.wallet?'<div class="notice">واریز دقیق <b dir="ltr">'+q.usd+' USDT</b> فقط روی شبکه <b>'+esc(q.network)+'</b><input dir="ltr" readonly id="address" value="'+esc(q.wallet)+'">'+btn('copy','کپی آدرس')+'<p>کارمزد شبکه جداست. انتقال به آدرس یا شبکه اشتباه قابل بازگشت نیست.</p></div>':''
  const pay=user.owner?'<p>پیش‌نمایش پرداخت · حساب شما نیاز به خرید ندارد.</p>':(bank||q.wallet)?'<p>فقط یک روش پرداخت را انتخاب کن. اگر قبلاً پرداخت کرده‌ای دوباره واریز نکن.</p>'+form('invoice','<input type="hidden" name="plan" value="'+id+'"><input type="hidden" name="quote" value="'+q.id+'"><label>روش پرداخت<select name="kind">'+(bank?'<option value="bank">واریز تومانی</option>':'')+(q.wallet?'<option value="wallet">انتقال تتر</option>':'')+'</select></label>'+field('کد پیگیری بانکی یا شناسه تراکنش تتر (TXID)','ref','dir="ltr" maxlength="128"'),'ارسال برای تأیید تلگرام'):'<p>فعلاً واریز نکن.</p>'
  modal(title,total+(bank?'<p class="notice">'+esc(user.payment)+'</p>':'')+destination+pay+btn('plan','دریافت نرخ تازه','plain',id))
 }catch(err){if(pending.isConnected)modal(title,'<p>'+esc(err.message)+'</p>'+btn('plan','دریافت دوباره نرخ','secondary',id))}
}
function admin(){
 const waiting=user.users.filter(m=>m.status==='pending')
 modal('مدیریت سرویس',btn('shop','تعرفه و کیف پول')+'<h4>کاربران · '+fa(user.users.length)+' نفر</h4><p>'+fa(waiting.length)+' عضویت و '+fa(user.requests.length)+' پرداخت در انتظار تصمیم شما هستند. تأیید یا رد فقط از چت خصوصی ربات انجام می‌شود.</p>'+btn('sync','دریافت تصمیم‌های تلگرام')+[...waiting,...user.requests].map(i=>'<div class="item"><b>'+esc(i.name)+'</b> '+esc(i.email)+(i.reference?'<br>'+fa(i.amount)+' تومان · '+esc(i.reference):' · عضویت')+' '+btn('resend','ارسال مجدد','plain',i.request_id||i.id)+'</div>').join('')+
 '<details><summary>فهرست عضویت‌ها</summary>'+user.users.map(u=>'<p>'+esc(u.name)+' · '+({active:'تأییدشده',pending:'در انتظار',rejected:'رد شده'}[u.status])+(u.expires?' · '+plans[u.plan-1].name+' · '+day(u.expires):'')+'</p>').join('')+'</details><h4>ربات اختصاصی تأیید '+(user.configured?'· متصل':'')+'</h4><p>برای پشتیبانی کاربر /start و سپس «ارتباط مستقیم با پشتیبان» را می‌زند. برای پاسخ روی پیام شماره‌دار ربات ریپلای کن. در BotFather یک ربات اختصاصی بساز و در گفت‌وگوی خصوصی آن /start را بزن. شناسه عددی خودت را وارد کن. این ربات نباید وب‌هوک یا مصرف‌کننده دیگری داشته باشد. با ذخیره، پیام آزمایشی به همان شناسه فرستاده می‌شود.</p>'+form('config','<label>توکن ربات اختصاصی<input type="password" dir="ltr" name="token" autocomplete="new-password" '+(user.configured?'placeholder="خالی بگذار تا تغییر نکند"':'required')+'></label><label>شناسه عددی تلگرام مدیر<input name="chat" dir="ltr" inputmode="numeric"></label><label>راهنمای واریز، نام گیرنده و راه پشتیبانی<textarea name="payment" maxlength="500">'+esc(user.payment)+'</textarea></label>','ذخیره تنظیمات'))
}
function options(){return '<select name="symbol" dir="ltr">'+coins.slice(0,plans[user.level-1]?.n||0).map(s=>'<option>'+s+'</option>').join('')+'</select>'}
function steps(){
 const real=view==='real'
 const list=real?['کلید حساب نقدی Binance را بدون اجازه برداشت متصل کن.','نماد و مبلغ را مشخص کن و خرید واقعی را تأیید کن.','برای خروج، فروش واقعی را در فهرست سفارش‌ها تأیید کن.']:['با ۱٬۰۰۰ تتر مجازی شروع کن. یک نماد و مبلغ خرید انتخاب کن.','خرید مجازی را بزن. موقعیت در دفتر معاملات ثبت می‌شود.','بستن موقعیت را بزن و فروش را تأیید کن تا سود قطعی ثبت شود.']
 return '<section class="guide"><b>'+(real?'معامله با پول واقعی':'تمرین بدون واریز')+' · ورود و خروج دستی</b><ol>'+list.map(s=>'<li>'+s+'</li>').join('')+'</ol></section>'
}
function estimate(){
 const el=$('estimate')
 if(!el)return
 const f=el.closest('form'),s=f.elements.symbol.value,q=latest(s),amount=+f.elements.amount.value
 const fresh=!!q
 el.textContent=fresh?'قیمت مرجع '+q.source+' · '+fa(q.p,8)+' تتر'+(amount>0?' · حدود '+fa(amount/q.p,8)+' '+s+' پیش از کارمزد':''):'قیمت مرجع تازه در دسترس نیست. برای دریافت دوباره، تازه‌سازی را بزن.'
}
document.addEventListener('input',estimate)
function tradeForm(real){
 return form(real?'buy':'open','<label>بازار نقدی · USDT'+options()+'</label>'+field('مبلغ خرید به تتر','amount','type="number" dir="ltr" min="10" '+(real?'step="1"':'max="1000" step="0.01" value="100"'))+(!real&&user.level===3?'<label>یادداشت<input name="note" maxlength="300"></label>':'')+'<div id="estimate" class="notice"></div>'+btn('update','تازه‌سازی قیمت','plain')+(real?'<p class="error">سفارش بازار با پول واقعی در حساب Binance ارسال می‌شود. هیچ حد ضرر یا خروج خودکاری ثبت نمی‌شود.</p>':''),real?'بررسی خرید واقعی':'شروع معامله · خرید مجازی')
}
function realDesk(){
 const fills=user.positions.filter(p=>p.exit_fill).map(p=>JSON.parse(p.exit_fill))
 const total=fills.reduce((sum,t)=>{
  const [whole,fraction='']=t.pnl.split('.')
  return sum+BigInt(whole+fraction.padEnd(12,'0'))
 },0n)
 const digits=String(total<0n?-total:total).padStart(13,'0')
 const realized=(total<0n?'-':'')+digits.slice(0,-12)+'.'+digits.slice(-12).replace(/0+$/,'').padEnd(1,'0')
 const stats='<div class="panel"><small>مجموع سود و زیان فروش‌های ثبت‌شده در این پنل</small><h3 dir="ltr" class="'+color(total)+'">'+realized+' USDT</h3>'+(fills.some(x=>x.other)?'<p class="error">کارمزد ارز ثالث در مجموع کسر نشده است. جزئیات هر فروش را ببین.</p>':'')+'<p>فقط بخش فروخته‌شده در محاسبه منظور می‌شود. مانده و معاملات خارج از این پنل در جمع نیستند.</p></div>'

 const connect=user.connected?'<div class="row"><b>Binance · ****'+esc(user.connected)+'</b>'+btn('unlink','قطع اتصال')+'</div>'+(user.level>=2?tradeForm(true):''):user.level>=2?'<p>از یک کلید HMAC اختصاصی با اجازه خواندن و اسپات، بدون مجوز برداشت، انتقال، مارجین یا آتی استفاده کن. کشور و حساب تو باید مجاز باشند. کلید رمزگذاری می‌شود. از کلید اصلی استفاده نکن.</p>'+form('connect',field('API Key','key','type="password" dir="ltr"')+field('Secret','secret','type="password" dir="ltr"')+agree('اتصال به حساب واقعی و مسئولیت سفارش‌ها را می‌پذیرم.'),'بررسی دسترسی و اتصال'):''
 return stats+'<div class="layout"><div class="panel"><h3>اتصال به بازار نقدی</h3>'+connect+'</div><div class="panel"><h3>سفارش‌های صرافی من</h3>'+btn('refresh','تازه‌سازی')+'<p>مانده‌های کوچک ممکن است از حداقل فروش صرافی کمتر باشند. در صورت ابهام در پاسخ، بدون بررسی سابقه در صرافی، سفارش را تکرار نکن.</p>'+user.positions.map(t=>{
 let e=JSON.parse(t.entry),x=JSON.parse(t.exit_fill)
 return '<div class="item"><b>'+t.symbol+' · '+({open:'باز',opening:'در انتظار خرید',closing:'در انتظار فروش',closed:'بسته',failed:'ناموفق'}[t.status])+'</b><br>'+day(t.created)+(e?'<p>میانگین ورود '+e.price+' · مقدار '+e.netQty+'</p>':'')+
 (x?'<p>میانگین فروش '+x.price+' · سود بخش فروخته‌شده <b dir="ltr" class="'+color(+x.pnl)+'">'+x.pnl+' USDT</b></p><p>مانده '+x.dust+' '+t.symbol+'</p>':'')+
 (e?'<small>کارمزد خرید '+esc(JSON.stringify(e.fees))+(x?' · فروش '+esc(JSON.stringify(x.fees)):'')+'</small>':'')+
 (x?.other?'<p class="error">کارمزد ارز ثالث جداست و از عدد تتر کسر نشده است.</p>':'')+
 (t.status==='open'?'<div id="r'+t.id+'"></div>'+btn('sell','فروش واقعی','danger',t.id):['opening','closing'].includes(t.status)?'<p>شناسه سفارش '+t.order_key+'</p>'+btn('reconcile','همگام‌سازی','secondary',t.id):'')+'</div>'
 }).join('')+(!user.positions.length?'<p>سفارش واقعی ثبت نشده است.</p>':'')+'</div></div>'
}
function paperDesk(){
 const ended=user.trades.filter(x=>x.ended),open=user.trades.filter(x=>!x.ended),total=ended.reduce((a,t)=>a+t.profit,0)
 const stat=(l,v,id)=>'<div class="panel"><small>'+l+'</small><h3 id="'+id+'">'+v+'</h3></div>'
 return (user.level===3?'<div class="notice" id="riskSummary"></div>':'')+'<div class="grid">'+stat('موجودی آزاد مجازی',money(1e9+total-open.reduce((s,x)=>s+x.capital,0)),'balance')+stat('سود و زیان قطعی پس از هزینه‌ها',money(total),'realized')+stat('سود باز برآوردی','—','unrealized')+'</div><div class="layout"><div class="panel"><h3>باز کردن معامله</h3><p>اسپات مجازی · ۰٫۱۵٪ هزینه هر طرف. در قطع منبع، قیمت شبیه‌سازی می‌تواند از بازار نقدی دیگری دریافت شود.</p>'+(user.level?tradeForm(false):'اشتراک به پایان رسیده است.')+'</div><div class="panel"><div class="row"><h3>دفتر معاملات</h3>'+btn('refresh',icon('RefreshCw'),'icon')+'</div><p id="quoteTime"></p>'+(!user.trades.length?'<p>هنوز معامله‌ای نداری. از خرید آزمایشی شروع کن.</p>':'')+user.trades.map(t=>'<div class="item"><div class="row"><b>'+t.symbol+' / USDT</b>'+(t.ended?'<strong class="'+color(t.profit)+'">'+money(t.profit)+'</strong>':btn('close','بستن موقعیت','secondary',t.id))+'</div><span>خرید '+en(t.entry)+' · مبلغ '+money(t.capital)+'</span><br><small>'+day(t.started)+'</small>'+(t.ended?'<p>فروش '+en(t.exit_price)+' · '+day(t.ended)+'</p>':'<div id="t'+t.id+'">در حال دریافت قیمت…</div>')+(t.note?'<p>'+esc(t.note)+'</p>':'')+'</div>').join('')+'</div></div>'
}
function marks(){
 estimate()
 if(!user?.trades)return
 let total=0,stale=false
 const quote=s=>latest(s)?.p
 const tick=latest(selectedPair)
 if($('liveQuote'))$('liveQuote').textContent=tick?en(tick.p)+' USDT':'…'
 for(let t of user.trades.filter(a=>!a.ended)){
  let px=quote(t.symbol);if(!px)stale=true
  let v=px?net(t.capital,t.entry,px):0;total+=v
  if($('t'+t.id))$('t'+t.id).innerHTML=px?'قیمت '+en(px)+' · <b class="'+color(v)+'">'+money(v)+'</b>':'قیمت تازه در دسترس نیست'
 }
 if($('riskSummary')){
  const positions=user.trades.filter(x=>!x.ended)
  const invested=positions.reduce((sum,t)=>sum+t.capital,0)
  const capital=1e9+user.trades.reduce((sum,t)=>sum+(t.profit||0),0)
  const largest=Math.max(0,...positions.map(t=>t.capital))
  $('riskSummary').textContent=capital>0?'درگیر بر اساس بهای خرید '+fa(100*invested/capital)+'٪ · بزرگ‌ترین موقعیت '+fa(100*largest/capital)+'٪ · زیان فرضی افت ۵٪ '+money(invested*.05):'سرمایه کافی نیست'
 }
 if($('unrealized'))$('unrealized').textContent=stale?'—':money(total)
 if($('quoteTime'))$('quoteTime').textContent=tick?'مرجع '+selectedPair+' · '+tick.source+' · '+day(tick.at):'در انتظار قیمت تازه'
 for(const t of user.positions.filter(t=>t.status==='open')){
  const e=JSON.parse(t.entry),px=quote(t.symbol)
  if($('r'+t.id))$('r'+t.id).textContent=px?'تغییر ارزش باز پیش از هزینه خروج · '+fa(+px*+e.netQty-Number(e.cost),8)+' تتر':'قیمت به‌روز در دسترس نیست'
 }
}
const periods={'15m':'۱۵ دقیقه','1h':'۱ ساعت','4h':'۴ ساعت','1d':'روزانه'}
const direction={up:'صعودی',down:'نزولی',flat:'نامشخص'}
let localChart=false
function chartMode(){
 $('tv').hidden=localChart
 $('localChart').hidden=!localChart
 $('chartMode').textContent=localChart?'نمای TradingView':'نمودار داخلی'
}
const assistant=location.hash.startsWith('#assistant/')
const requested=assistant?location.hash.split('/')[1]:''
let scannerTimer,scanVersion=0
function benefits(l){
 const p=user.profile
 const valid=l?plans[l-1]:null
 const active=view==='paper'?user.trades.filter(t=>!t.ended):user.positions.filter(t=>['open','opening','closing'].includes(t.status))
 const expire=user.owner?'':(valid?' · '+fa(Math.max(0,Math.ceil((p.expires-Date.now())/86400000)))+' روز مانده':'')
 const features=valid?extras[l-1].map(x=>'<li>'+x+'</li>').join(''):''
 const upgrade=l<3&&!user.owner?btn('plans','مقایسه و ارتقا'):''
 const start=user.invoice?.status==='paid'?user.invoice.resolved:p.approved
 const controls=location.hostname!=='quant-trade-fa.vercel.app'?'<a href="https://quant-trade-fa.vercel.app/#dashboard">باز کردن ابزارهای ورسل</a>':l>=2?btn('scanner','اسکن و هشدار')+btn('insights','اخبار و معاملات بزرگ'):''
 return `<div class="benefits">${valid?'<b>'+valid.name+' · '+fa(active.length)+' از '+fa(valid.limit)+' موقعیت'+expire+'</b>':''}
 ${controls}${btn('addon','افزونه صرافی')}
 <details><summary>جزئیات دسترسی</summary>
 ${!user.owner&&start?'<p>آخرین تأیید '+day(start)+' · پایان '+day(p.expires)+'</p>':''}
 <ul>${features}</ul>${upgrade}</details></div>`
}
function addon(){
 modal('دستیار صرافی کوانت‌ترید',`<p>در Chrome یا Edge روی رایانه، فایل را دریافت و از حالت فشرده خارج کن.</p>
 <a class="primary" href="https://quant-trade-fa.vercel.app/quant-trade-extension.zip" download>دریافت افزونه</a>
 <ol><li>در chrome://extensions یا edge://extensions حالت Developer mode را روشن کن.</li>
 <li>با Load unpacked پوشهٔ حاوی manifest.json را انتخاب کن.</li>
 <li>در مرورگر وارد کوانت‌ترید شو. روی صفحه جفت‌ارز تتر صرافی، آیکون افزونه را بزن.</li></ol>
 <p>افزونه فقط هنگام کلیک، نام جفت‌ارز را از آدرس صفحه می‌خواند. نماد و منبع تحلیل را با صرافی تطبیق بده. سفارش را خودت داخل صرافی ثبت کن.</p>`)
}
async function inspectMarket(){
 const s=selectedPair,i=selectedFrame,l=user.level
 modal('تحلیل بازار · '+s+' / USDT',`<p>${periods[i]} · بازار نقدی Bitget</p>
 ${l===3?'<div class="researchForm"><label>کندل<select id="bars"><option>500</option><option>200</option><option>1000</option></select></label><label>حد متحرک آزمایشی<select id="trail"><option value="0">خاموش</option><option value="2">۲٪</option><option value="4">۴٪</option><option value="6">۶٪</option></select></label>'+btn('retest','اجرای آزمون')+'</div>':''}
 <div id="intel" aria-live="polite"></div>`)
 await readInsights(s,i)
}
async function readInsights(s,i){
 const box=$('intel')
 box.textContent='در حال دریافت داده‌های عمومی…'
 const bars=$('bars')?.value||500,trail=$('trail')?.value||0
 const {flow:f,history:h,news}=await api('advice?mode=research&s='+s+'&i='+i+'&bars='+bars+'&trail='+trail)
 const sentiment=['منفی','خنثی','مثبت']
 const value=n=>fa(n)+' تتر'
 box.innerHTML='<h4>معاملات بزرگ · حداقل ۵۰ هزار تتر</h4>'+(f?
 `<p>${fa(f.count)} معامله بزرگ از ${fa(f.sample)} معامله اخیر در یک ساعت گذشته · تا ${day(f.at)}</p>
 <p>خرید تهاجمی ${value(f.buy)} · فروش تهاجمی ${value(f.sell)}</p>
 <b>${f.buy===f.sell?'بدون برتری':f.buy>f.sell?'غلبه خرید':'غلبه فروش'} · خالص ${value(f.buy-f.sell)}</b>
 <p>سمت سفارش‌بردار مبناست. هویت و موجودی نهنگ‌ها از این داده مشخص نمی‌شود.</p>`:'داده تازه دریافت نشد.')+
 '<h4>آزمون تاریخی ورود تک‌بازه‌ای</h4>'+(h?
 `<p>${day(h.from)} تا ${day(h.to)} · ${fa(h.bars)} کندل با دورهٔ آماده‌سازی</p>
 <b>${fa(h.closed)} معامله بسته · ${h.closed?'برد '+fa(100*h.wins/h.closed)+'٪':'نرخ برد نامشخص'}</b>
 <p>سود قطعی ${value(h.net)} · افت بر مبنای پایان کندل ${fa(h.drawdown)}٪ · ${h.open?'یک موقعیت باز':'بدون موقعیت باز'}</p>
 <small>سرمایه ۱۰۰۰ تتر، ورود در بازگشایی بعدی، هزینه هر طرف ۰٫۱۵٪، بدون لغزش. در برخورد هم‌زمان، توقف مقدم است. حد متحرک از کندل بعدی اعمال می‌شود. ${h.closed<30?'تعداد معاملات برای برآورد قابل اتکا کم است.':''} این آمار احتمال موفقیت سیگنال فعلی نیست.</small>`:'تاریخچهٔ پیوسته در دسترس نیست.')+
 '<h4>اخبار عمومی بازار · CoinDesk</h4><small>لحن تقریبی بر اساس واژه‌های تیتر</small>'+
 (news?news.map(x=>`<p><a dir="ltr" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)} ↗</a><br>${sentiment[x.tone+1]} · ${day(x.at)}</p>`).join(''):'خبر تازه در دسترس نیست.')
}
function stopScan(){
 clearInterval(scannerTimer)
 scannerTimer=null
 scanVersion++
 if($('scanState'))$('scanState').textContent='اسکن متوقف است.'
}
let watch=[],lastResults='',notifyScan=false
async function scanner(){
 const status=await api('alerts',{action:'status'})
 const minutes=user.level===3?5:15
 if(!watch.length)watch=coins.slice(0,5)
 modal('اسکن بازار و هشدار شخصی',`<p>تا ۱۰ نماد، تحلیل یک‌ساعته هر ${fa(minutes)} دقیقه در زمان باز و فعال بودن داشبورد. برای تغییر فهرست، اسکن را دوباره شروع کن.</p>
 <div class="watch">${coins.slice(0,plans[user.level-1].n).map(s=>`<label><input type="checkbox" value="${s}" ${watch.includes(s)?'checked':''}>${s}</label>`).join('')}</div>
 <div class="actions">${btn('startScan','شروع اسکن','primary')}${btn('stopScan','توقف')}${btn('alerts',status.linked?'قطع تلگرام':'اتصال تلگرام','secondary',status.linked?'off':'link')}</div>
 ${status.linked?'<label class="agree"><input type="checkbox" id="notifyScan" '+(notifyScan?'checked':'')+'>ارسال نتایج ورود و خروج به تلگرام هنگام اسکن</label>':''}
 <p id="scanState">${scannerTimer?'اسکن فعال است.':'اسکن متوقف است.'}</p><div id="scanResults">${lastResults}</div>`)
}
async function startScan(){
 const list=[...document.querySelectorAll('.watch input:checked')].map(x=>x.value)
 if(!list.length||list.length>10){$('scanState').textContent='بین ۱ تا ۱۰ نماد انتخاب کن.';return}
 stopScan()
 const version=scanVersion
 watch=list
 notifyScan=!!$('notifyScan')?.checked
 let running=false
 async function run(){
  if(running||document.hidden||version!==scanVersion||tab!=='desk'||user.level<2)return
  running=true
  if($('scanState'))$('scanState').textContent='اسکن در حال اجراست…'
  try{
   const data=await api('advice?mode=scan&i=1h&s='+watch[0]+'&watch='+watch.join(','),{notify:notifyScan})
   if(version!==scanVersion)return
   const labels={entry:'بررسی ورود',exit:'بررسی خروج',wait:'صبر',missing:'داده ناکافی'}
   lastResults='<p>'+day(Date.now())+(data.sent?' · هشدار ارسال شد':data.sent===null?' · خطای هشدار':'')+'</p>'+
    data.signals.map(x=>btn('selectScan',x.symbol+' · '+labels[x.action],'secondary',x.symbol)).join(' ')
   if($('scanResults'))$('scanResults').innerHTML=lastResults
   if($('scanState'))$('scanState').textContent='اسکن فعال است.'
  }catch(e){if($('scanState'))$('scanState').textContent=e.message}
  finally{running=false}
 }
 scannerTimer=setInterval(run,(user.level===3?5:15)*60000)
 await run()
}

let selectedPair=requested||'BTC',selectedFrame='1h',signalVersion=0
const quotes=new Map()
function latest(s){
 const q=quotes.get(s)
 return q&&Math.abs(Date.now()-q.at)<120000?q:null
}
async function refreshQuotes(){
 if(tab!=='desk'||!user?.trades)return
 const symbols=new Set([...user.trades.filter(t=>!t.ended),...user.positions.filter(t=>t.status==='open')].map(t=>t.symbol))
 if(user.level)symbols.add(selectedPair)
 async function read(s){
  try{
   const frame=s===selectedPair?selectedFrame:'1h'
   const data=await api('market?s='+s+'&i='+frame)
   if(s===selectedPair&&frame===selectedFrame&&$('localChart')&&data.candles?.length){
    $('localChart').innerHTML='<b dir="ltr">'+s+'/USDT · '+esc(data.source)+' · '+frame+'</b>'+candleChart(data.candles,frame,true)
   }
   for(const [key,t] of Object.entries(data.ticks)){
    if(t.at>=(quotes.get(key)?.at||0))quotes.set(key,{...t,source:data.source})
   }
  }catch{
   if(s===selectedPair&&$('localChart'))$('localChart').textContent='قیمت تازه دریافت نشد. دوباره تحلیل کن.'
  }
 }
 if(symbols.has(selectedPair))await read(selectedPair)
 const missing=[...symbols].filter(s=>s!==selectedPair&&!latest(s))
 if(tab==='desk')marks()
 for(let n=0;n<missing.length;n+=3){
  await Promise.all(missing.slice(n,n+3).filter(s=>!latest(s)).map(read))
  if(tab==='desk')marks()
 }
}
function robot(l){
 if(!l)return ''
 const plan=plans[l-1],allowed=coins.slice(0,plan.n)
 if(!allowed.includes(selectedPair))selectedPair=allowed[0]
 if(!plan.frames.includes(selectedFrame))selectedFrame='1h'
 return `<section class="terminal">
  <div id="chartArea">
   <div class="tools">
    <select id="pair" aria-label="بازار" dir="ltr">${allowed.map(s=>`<option value="${s}" ${s===selectedPair?'selected':''}>${s} / USDT</option>`).join('')}</select>
    <select id="frame" aria-label="بازه نمودار">${plan.frames.map(i=>`<option value="${i}" ${i===selectedFrame?'selected':''}>${periods[i]}</option>`).join('')}</select>
    <b dir="ltr" id="liveQuote"></b>
    <button id="chartMode" class="plain" data-act="chartMode">نمودار داخلی</button>
    <a id="tvLink"  target="_blank" rel="noopener noreferrer">TradingView ↗</a>
    ${btn('expand','تمام‌صفحه')}
   </div>
   <div id="localChart" hidden></div>
   <iframe id="tv"  title="نمودار TradingView" allowfullscreen></iframe>
  </div>
  <aside class="ticket">
   <div class="row"><b>پیشنهاد ربات</b>${btn('signal','تحلیل دوباره','plain')}</div>
   <div id="signal" aria-live="polite"></div>
   <details><summary>منطق تحلیل و ریسک</summary><p>ربات ۷۰ کندل بسته را بررسی می‌کند. قیمت بالای EMA20، میانگین ۲۰ بالای ۵۰ و RSI از ۵۰ تا زیر ۷۰ شرط بررسی ورود است. ترتیب معکوس و RSI زیر ۵۰ شرط بررسی خروج است. ${l>=2?'فاصله توقف ۱٫۵ برابر میانگین دامنه واقعی ۱۴ کندل و فاصله هدف دو برابر آن است. ':''}${l===3?'مدار هم‌جهتی روند در بازه دوم را هم بررسی می‌کند. ':''}حدود پیشنهادی بدون کارمزد و لغزش محاسبه می‌شوند. ورود و خروج دستی است.</p></details>
   <div id="orderSlot"></div>
  </aside>
 </section>`
}
function chart(source){
 const ticker=source.toUpperCase()+':'+selectedPair+'USDT'
 const query='symbol='+encodeURIComponent(ticker)+'&interval='+(selectedFrame==='1d'?'D':frames[selectedFrame])
 const frame=$('tv')
 if(frame.dataset.query===query)return
 frame.dataset.query=query
 frame.src='https://s.tradingview.com/widgetembed/?'+query+'&theme=light&style=1&timezone=Asia%2FTehran&locale=en&allow_symbol_change=0'
 $('tvLink').href='https://www.tradingview.com/chart/?'+query
 $('tvLink').title=ticker
}
async function signal(){
 const box=$('signal')
 if(!box)return
 const s=selectedPair,i=selectedFrame,stamp=++signalVersion
 delete box.dataset.until
 box.textContent='بررسی کندل‌های بسته‌شده…'
 try{
  const a=await api('advice?s='+s+'&i='+i)
  if(stamp!==signalVersion||box!==$('signal'))return
  chart(a.source)
  const action={entry:'بررسی ورود',exit:'بررسی خروج از خرید قبلی',wait:'صبر کن'}[a.action]
  const detail=a.confirm?' · '+periods[a.confirm.i]+' '+direction[a.confirm.trend]+' ('+esc(a.confirm.source)+')':''
  const f=n=>fa(n,8)
  const held=!assistant&&(view==='paper'?user.trades.some(t=>!t.ended&&t.symbol===s):user.positions.some(t=>t.status==='open'&&t.symbol===s))
  box.innerHTML=`<h3 class="${a.action==='entry'?'up':a.action==='exit'?'down':''}">${action}</h3>
   <b dir="ltr">${s}/USDT · ${esc(a.source)}</b>
   <p>${periods[i]} ${direction[a.trend]}${detail}</p>
   <small>بسته‌شدن در ${f(a.price)} تتر · ${day(a.at)}</small>
   <p dir="ltr">EMA20 ${f(a.fast)} · EMA50 ${f(a.slow)} · RSI ${fa(a.rsi)}</p>
   ${a.stop?`<p>حد ضرر پیشنهادی ${f(a.stop)} · هدف ${f(a.target)} تتر</p>`:''}
   <small>اعتبار تا ${day(a.until)} · اجرای دستی</small>
   ${held?btn('ledger','دیدن موقعیت '+s+' و خروج','secondary',s):''}`
  box.dataset.until=a.until
 }catch(e){
  if(stamp!==signalVersion)return
  box.textContent='تحلیل در دسترس نیست. '+e.message
  box.dataset.until=Date.now()+60000
 }
}
function selectMarket(s,i){
 const changed=s!==selectedPair
 selectedPair=s
 selectedFrame=i
 $('pair').value=s
 $('frame').value=i
 const form=$('estimate')?.closest('form')
 if(form){
  form.elements.symbol.value=s
  if(changed&&view==='real')form.elements.amount.value=''
 }
 $('localChart').textContent='در حال دریافت کندل‌ها…'
 chartMode()
 chart(latest(s)?.source||'Binance')
 marks()
 refreshQuotes()
 signal()
}
document.addEventListener('change',e=>{
 if((e.target.id==='pair'||e.target.id==='frame')&&$('pair').value)selectMarket($('pair').value,$('frame').value)
 else if(e.target.matches('#orderSlot select[name=symbol]'))selectMarket(e.target.value,selectedFrame)
})
function expandChart(){
 const expanded=$('chartArea').classList.toggle('expanded')
 document.body.classList.toggle('chartOpen',expanded)
 $('chartArea').querySelector('[data-act=expand]').textContent=expanded?'بازگشت':'تمام‌صفحه'
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('chartArea')?.classList.contains('expanded'))expandChart()
})
function renderDesk(){
 if(!user?.profile)return
 const p=user.profile,l=user.level
 if(l<2){stopScan();lastResults='';watch=[]}
 document.body.classList.toggle('assistant',assistant)
 tab='desk';$('home').hidden=true;$('desk').hidden=false
 $('desk').innerHTML='<div class="row"><div><a href="#home" class="backHome">خانه</a> <span class="kicker">حساب '+(user.owner?'مدیر کل':'کاربری')+'</span><h2>'+esc(p.name)+'</h2></div>'+btn('exit','خروج')+'</div>'+(p.status!=='active'?'<div class="panel"><h3>'+(p.status==='pending'?'در انتظار تأیید مدیر در تلگرام':'درخواست عضویت رد شد')+'</h3><p>'+(p.notified?'درخواست ارسال شده است.':'وضعیت درخواست در سرویس ثبت شده است.')+'</p>'+btn('sync','بررسی وضعیت')+'</div>':'<p class="muted">'+(user.owner?'دسترسی کامل · مدیر کل':(l?plans[l-1].name+(p.expires===p.approved+72*3600000?' · آزمایشی':' · اشتراک فعال'):'پایان دسترسی')+' · اعتبار تا '+day(p.expires))+'</p><div class="actions">'+btn('paper','معامله مجازی',view==='paper'?'primary':'secondary')+btn('real','صرافی واقعی',view==='real'?'primary':'secondary')+(l?btn('ticket','تحلیل و سفارش'):'')+btn('orders','موقعیت‌ها و سود')+(user.owner?btn('admin',icon('Settings')+' مدیریت')+btn('shop','تعرفه و کیف پول'):btn('plans','اشتراک'))+(l>=2?btn('risk','اندازه موقعیت')+btn('reports','آزمایش استراتژی'):'')+(l===3?btn('export',icon('Download')+' دفتر مجازی'):'')+'</div>'+(user.invoice?'<p>آخرین پرداخت · '+({paid:'تأیید شد',pending:'در انتظار بررسی مدیر',rejected:'رد شد'}[user.invoice.status])+'</p>':'')+(user.invoice?.status==='pending'?btn('sync','بررسی پرداخت'):'')+benefits(l)+robot(l)+(view==='real'?realDesk():paperDesk())+'<details><summary>راهنمای معامله</summary>'+steps()+'</details>')
 document.body.classList.remove('chartOpen')
 if($('orderSlot')){
  const layout=document.querySelector('#desk .layout')
  $('orderSlot').append(layout.firstElementChild)
  layout.classList.add('ledger')
  if(assistant){
   const note=document.createElement('p')
   note.textContent=requested===selectedPair?'نماد صرافی · '+requested+'/USDT':'نماد صفحه شناسایی نشد یا خارج از اشتراک است. نماد را دستی انتخاب کن.'
   $('signal').before(note)
   if(requested!==selectedPair){
    $('pair').insertAdjacentHTML('afterbegin','<option value="" selected disabled>انتخاب بازار</option>')
    $('signal').textContent='برای شروع تحلیل، بازار را انتخاب کن.'
    paint()
    return
   }
  }
  selectMarket(selectedPair,selectedFrame)
 }else{marks();refreshQuotes()}
 paint()
}
function risk(){
 modal('محاسبه حجم بر اساس ریسک','<label>سرمایه به تتر<input id="cap" type="number" value="1000"></label><label>درصد ریسک<input id="risk" type="number" value="1"></label><label>فاصله تا خروج فرضی به درصد<input id="stop" type="number" value="5"></label><h3 id="size"></h3><p>هزینه رفت‌وبرگشت ۰٫۳٪ فرض شده است. این ابزار سفارشی ارسال نمی‌کند.</p>')
 let calc=()=>{let c=+$('cap').value,r=+$('risk').value,s=+$('stop').value;$('size').textContent=c>0&&r>0&&r<=100&&s>0&&s<=100?'حجم تقریبی '+fa(Math.min(c,c*r/(s+.3)))+' تتر':'ورودی نامعتبر است'}
 ;['cap','risk','stop'].forEach(i=>$(i).oninput=calc);calc()
}
async function reports(){
 const data=await api('research',{})
 function drawTable(){
  const rows=data.scenarios&&$('scenario').checked?data.scenarios:data.models
  $('result').innerHTML='<table><tr><th>مدل</th><th>شروع</th><th>هزینه ٪</th><th>برد ٪</th><th>افت ٪</th><th>سود $</th></tr>'+rows.map(r=>'<tr>'+[r.variant,r.start?.slice(0,4)||r.minutes+' دقیقه',fa(r.cost_per_side*100),fa(r.win_rate_pct),fa(Math.abs(r.quarter_dd||r.max_dd_pct)),fa(r.net_pnl)].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</table>'
 }
 modal('آزمایش تاریخی','<p>سرمایه ۱۰۰۰ تتر تا ۹ دسامبر ۲۰۲۶ · افت پایان‌روز در جدول دوره‌ها و افت ۱۵دقیقه‌ای در جدول تأخیر. نتایج روی داده‌های دیده‌شده انتخاب شده‌اند.</p>'+(data.scenarios?'<label class="agree"><input type="checkbox" id="scenario">نمایش ۱۴ سناریوی تأخیر و هزینه از ابتدای ۲۰۲۱</label>':'')+'<div id="result"></div>')
 if($('scenario'))$('scenario').onchange=drawTable;drawTable()
}
function home(id){
 stopScan()
 document.body.classList.remove('chartOpen')
 tab='home';$('home').hidden=false;$('desk').hidden=true
 requestAnimationFrame(()=>{($(id)||$('home')).scrollIntoView()})
}
function route(){
 const id=location.hash.slice(1)
 if(id.startsWith('assistant/')||['dashboard','admin','register'].includes(id))join(id==='register').catch(e=>toast(e.message))
 else home(id)
}
async function reload(message){
 await load()
 $('modal').close()
 if(user.profile){if(!assistant)history.replaceState(null,'','#dashboard');renderDesk()}
 if(message)toast(message)
}
async function csv(){
 const rows=await api('export',{})
 const lines=['symbol,capital_USDT,entry,exit,opened_UTC,closed_UTC,net_USDT',...rows.map(r=>[r.symbol,r.capital/1e6,r.entry,r.exit_price,new Date(r.started).toISOString(),r.ended?new Date(r.ended).toISOString():'',r.profit==null?'':r.profit/1e6].join(','))]
 const a=document.createElement('a')
 a.download='quant-trade.csv';a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
let busy=false
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-act]'),nav=document.querySelector('nav')
 if(!el){
  if(e.target.closest('a'))nav.classList.remove('show')
  return
 }
 const {act:a,val:v}=el.dataset
 
 nav.classList.remove('show')
 if(busy)return
 try{
  if(a==='addon')return addon()
  if(a==='insights')return await inspectMarket()
  if(a==='retest')return await readInsights(selectedPair,selectedFrame)
  if(a==='scanner')return await scanner()
  if(a==='startScan')return await startScan()
  if(a==='stopScan')return stopScan()
  if(a==='selectScan'){
   $('modal').close()
   selectMarket(v,'1h')
   $('chartArea').scrollIntoView()
   return
  }
  if(a==='alerts'){
   const data=await api('alerts',{action:v})
   if(data.url)modal('اتصال خصوصی تلگرام','<p>با حساب تلگرام خودت تا ۱۰ دقیقه آینده Start را بزن و دوباره وارد اسکن شو. لینک شخصی است.</p><a class="primary" target="_blank" rel="noopener noreferrer" href="'+esc(data.url)+'">باز کردن ربات</a>')
   else{notifyScan=false;await scanner()}
   return
  }
  if(a==='chartMode'){localChart=!localChart;chartMode();return}
  if(a==='signal'&&$('pair').value){refreshQuotes();return signal()}
  if(a==='ticket')return document.querySelector('.ticket').scrollIntoView({block:'start'})
  if(a==='orders')return document.querySelector('#desk .layout')?.scrollIntoView({block:'start'})
  if(a==='expand')return expandChart()
  if(a==='ledger'){
   const t=view==='paper'?user.trades.find(t=>!t.ended&&t.symbol===v):user.positions.find(t=>t.status==='open'&&t.symbol===v)
   if(t)$( (view==='paper'?'t':'r')+t.id)?.closest('.item').scrollIntoView({block:'center'})
   return
  }
  if(a==='join')await join(el.id==='join'||el.classList.contains('big'))
  if(a==='signup')await join(true)
  if(a==='shop')shop()
  if(a==='copy'){await navigator.clipboard.writeText($('address').value);el.textContent='کپی شد'}
  if(a==='dismiss')$('modal').close()
  if(a==='terms')legal()
  if(a==='print')window.print()
  if(a==='interval'){interval=v;await refresh(true)}
  if(a==='style'){candle=!candle;if(market.ticks[symbol])draw()}
  if(a==='symbol'){symbol=v;fallback();draw();$('asset').scrollIntoView({block:'center'});await refresh(true)}
  if(a==='lesson'){lesson=+v;teach()}
  if(a==='period'){annual=v==='year';pricing()}
  if(a==='plan')await plan(+v)
  if(a==='plans'){$('modal').close();location.hash='plans'}
  if(a==='exit'){stopScan();if(location.hostname==='quant-trade-fa.vercel.app'){await api('logout',{});location.replace('/')}else{if(user.owner)await api('logout',{});window.open('/signout-with-chatgpt?returnTo=%2F','_top')}}
  if(a==='admin'){await load();admin()}
  if(a==='paper'||a==='real'){
   if(a===view)return
   if(a==='real'&&user.level<2&&!user.connected&&!user.positions.length)return modal('معامله واقعی','<p>برای اتصال صرافی، راهبرد یا مدار را انتخاب کن.</p>'+btn('plans','مقایسه اشتراک‌ها'))
   view=a;renderDesk()
  }
  if(a==='risk')risk()
  if(a==='reports')await reports()
  if(a==='export')await csv()
  if(a==='update')await refreshQuotes()
  if(a==='refresh')await reload()
  if(a==='sell'){
   const t=user.positions.find(t=>t.id===v)
   modal('تأیید فروش واقعی',form('sell','<input type="hidden" name="id" value="'+v+'"><p>تا '+JSON.parse(t.entry).netQty+' '+t.symbol+' با قیمت بازار فروخته می‌شود. مقدار نهایی تابع گام مجاز صرافی است و قیمت می‌تواند تغییر کند.</p>'+agree('فروش با پول واقعی و کسر کارمزد را تأیید می‌کنم.'),'ارسال فروش واقعی'))
  }
  if(a==='unlink')modal('حذف کلید از سرویس',form('unlink','<p>برای ابطال کامل کلید، آن را در صرافی هم غیرفعال کن.</p>','قطع اتصال'))
  if(a==='close')modal('بستن معامله مجازی',form('close','<input type="hidden" name="id" value="'+v+'"><p>فروش مجازی '+user.trades.find(t=>t.id===v).symbol+' با قیمت تازه بازار محاسبه می‌شود.</p>','بستن موقعیت'))
  if(['sync','resend','reconcile'].includes(a)){
   busy=true;el.disabled=true
   await api(a,{id:v});await reload(a==='resend'?'درخواست ارسال شد.':'وضعیت به‌روز شد.')
  }
 }catch(err){
  if($('modal').open){const m=document.createElement('p');m.textContent=err.message;m.className='error';$('content').prepend(m)}
  else toast(err.message)
 }finally{busy=false;el.disabled=false}
})
document.addEventListener('submit',async e=>{
 e.preventDefault()
 if(busy)return
 const f=e.target,b=Object.fromEntries(new FormData(f)),button=f.querySelector('button.primary'),op=f.dataset.op
 if(op==='buy'){
  modal('تأیید خرید واقعی',form('purchase','<input type="hidden" name="symbol" value="'+esc(b.symbol)+'"><input type="hidden" name="amount" value="'+esc(b.amount)+'"><input type="hidden" name="id" value="'+crypto.randomUUID()+'"><p>خرید '+esc(b.symbol)+' با '+fa(b.amount)+' تتر واقعی در Binance. قیمت نهایی با اجرای سفارش بازار تعیین می‌شود. امکان لغزش قیمت و زیان وجود دارد.</p>'+agree('خرید با پول واقعی و کسر کارمزد را تأیید می‌کنم.'),'ارسال خرید واقعی'))
  return
 }
 button.disabled=true;busy=true
 const error=f.querySelector('[role=alert]');error.textContent=''
 try{
  if(op==='unlock'){await api('unlock',user.direct?b:{...b,email:user.email});$('modal').close();$('content').replaceChildren();await join();return}
  if(op==='register'){b.accept=!!b.accept;b.version=version}
  if(op==='catalog')b.prices=[+b.p0,+b.p1,+b.p2]
  if(op==='invoice')b.plan=+b.plan
  if(op==='connect')b.consent=!!b.accept
  if('amount' in b)b.amount=+b.amount
  if(op==='purchase'||op==='sell')b.confirm=!!b.accept
  await api(op==='purchase'?'buy':op,b)
  await reload(({catalog:'قیمت‌ها و مقصد پرداخت ذخیره شد.',config:'تنظیمات ذخیره شد.',invoice:'کد برای بررسی ثبت شد.',register:'امضا و درخواست ثبت شد.'})[op]||'انجام شد.')
  if(op==='open'||op==='close')document.querySelector('.layout .panel:last-child')?.scrollIntoView({block:'center'})
  if(op==='invoice')scrollTo(0,0)
  if(op==='register'){scrollTo(0,0);if(user.owner)admin()}
 }catch(err){
  if(['purchase','sell'].includes(op)){
   $('modal').close();toast(err.message+' پیش از هر اقدام، وضعیت سفارش را بررسی کن.')
   await reload().catch(()=>{})
  }else error.textContent=err.message
 }finally{button.disabled=false;busy=false}
})
$('modal').addEventListener('cancel',e=>{if(busy)e.preventDefault()})
window.addEventListener('hashchange',route)

fallback();draw();teach()
load().then(()=>{if(location.hash)route()}).catch(e=>toast(e.message))
refresh()
setInterval(()=>{if(!document.hidden)tab==='desk'?refreshQuotes():refresh()},30000)
let syncing=false,lastCheck=0
function accessKey(u){
 return [u.profile?.status,u.level,u.profile?.expires,u.invoice?.id,u.invoice?.status].join('|')
}
async function checkAccess(force=false){
 if(syncing||document.hidden||busy||$('modal').open||tab!=='desk'||!user?.profile)return
 const pending=user.profile.status==='pending'||user.invoice?.status==='pending'
 if(!force&&!pending&&Date.now()-lastCheck<30000)return
 syncing=true
 const before=user
 try{
  const next=await api('me')
  if(user!==before||busy||$('modal').open||tab!=='desk')return
  lastCheck=Date.now()
  if(!next.profile){location.reload();return}
  if(accessKey(next)!==accessKey(before)){
   if(next.level!==user.level)stopScan()
   user=next;renderDesk()
   toast(next.level&&next.invoice?.status==='paid'?'اشتراک '+plans[next.level-1].name+' فعال شد.':'وضعیت درخواست به‌روز شد.')
  }
 }catch{if(pending)toast('ارتباط با سرور برقرار نشد. بررسی دوباره خودکار است.')}finally{syncing=false}
}
setInterval(()=>{
 checkAccess()
 const box=$('signal')
 if(tab==='desk'&&!document.hidden&&box?.dataset.until&&Date.now()>=+box.dataset.until){
  delete box.dataset.until;signal()
 }
},5000)
window.addEventListener('focus',()=>checkAccess(true))
document.addEventListener('visibilitychange',()=>checkAccess(true))
