const $=s=>document.querySelector(s), dlg=$('dialog'), money=(n,currency='INR')=>new Intl.NumberFormat('en-IN',{style:'currency',currency,minimumFractionDigits:currency==='INR'&&n%100===0?0:2}).format(n/100)
const paths={
bean:'M5 20C-5 10 13 -4 20 4S13 28 5 20ZM5 20C6 9 17 15 20 4',
heart:'M12 21 3 12C-2 5 7 0 12 6C17 0 26 5 21 12Z',
bag:'M4 7H20L21 22H3ZM8 10V6a4 4 0 0 1 8 0v4',
search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
cup:'M3 8H17V14Q17 20 11 20H9Q3 20 3 14ZM17 9H19A3 3 0 0 1 19 15H17M6 2V4M11 2V4',
cold:'M5 8H19L17 22H7ZM4 8H20M12 8L15 2H19',
leaf:'M4 19Q0 5 21 3Q22 24 4 19ZM3 22L15 10',
bakery:'M7 9L9 17H15L17 9Q12 4 7 9ZM7 10Q0 12 2 21L8 16M17 10Q24 12 22 21L16 16',
food:'M2 17H22M4 17A8 8 0 0 1 20 17M12 9V6M10 6H14M4 20H20',
grid:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
plus:'M5 12H19M12 5V19',minus:'M5 12H19',close:'M6 6L18 18M6 18L18 6',arrow:'M3 12H21M14 5L21 12L14 19',check:'M4 12L10 18L20 6',star:'M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
const btn=(a,t,c='',label='')=>'<button type="button" data-action="'+a+'" class="'+c+'" '+(label?'aria-label="'+label+'"':'')+'>'+t+'</button>'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const read=k=>JSON.parse(localStorage[k]||'[]')
let menu=[],cart=read('cart'),fav=read('fav'),page='Menu',category='All',orders=[],draft,edit,timer

let picks={},slide=0
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches
const product=id=>menu.find(p=>p.id===id)
const amount=l=>Object.entries(l.choices).reduce((v,[k,c])=>v+product(l.id).options[k][c],product(l.id).price)*l.qty
const total=()=>money(cart.reduce((s,l)=>s+amount(l),0))
paths.burger='M3 10a9 7 0 0 1 18 0ZM2 14H22M3 17H21Q21 21 17 21H7Q3 21 3 17Z'
const categories={'All':'grid','Hot Coffee':'cup','Cold Coffee':'cold',Burgers:'burger',Tea:'leaf',Bakery:'bakery',Food:'food'}
let publicDemo=false,user=null,generation=0,mobileTest=false,managedLogin=false
const channel=new BroadcastChannel('cafe-account')
const identity=()=>user?.id||'guest'
async function api(path,body){
 const atStart=generation
 const headers={'Content-Type':'application/json','X-Cafe-Account':identity()}

 if(path.startsWith('auth/'))headers['X-Cafe-Request']='account'
 const r=await fetch('/api/'+path,{headers,method:body?'POST':'GET',body:JSON.stringify(body),cache:'no-store',mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(15000)})
 if(r.headers.get('X-Public-Demo'))publicDemo=true
 const data=await r.json()
 if(['orders','reviews'].includes(path)&&atStart!==generation)throw Error('Account changed.')
 if(['orders','reviews'].includes(path)&&r.status===401)await syncSession()
 if(!r.ok)throw Object.assign(Error(data.error),{status:r.status})
 return data
}
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',2400)}
function save(){
 if(user)sessionStorage.memberBasket=JSON.stringify({id:user.id,cart,fav})
 else{
 localStorage.cart=JSON.stringify(cart)
 localStorage.fav=JSON.stringify(fav)
 }
 const float=$('#floatCart')
 float.hidden=!menu.length||!cart.length
 if(!float.hidden)float.innerHTML=icon('bag')+' View cart · '+total()+icon('arrow')
 $('#cart').innerHTML=icon('bag')+' Cart <b>'+cart.reduce((s,l)=>s+l.qty,0)+'</b>'
}
function empty(title,sub){return '<div class="empty"><h3>'+title+'</h3><p>'+sub+'</p>'+btn('Menu','Browse menu','primary')+'</div>'}
function render(){
 $('nav').innerHTML=['Menu','Favorites','Orders'].map(p=>btn(p,p,p===page?'active':'')).join('')
 $('#hello').hidden=!user||page!=='Menu'
 $('#hello').textContent=user?'Welcome back, '+displayName()+'!':''
 $('#hero').hidden=page!=='Menu'
 scheduleSlide()
 $('main h2').textContent=page==='Menu'?'Our menu':page==='Orders'?'My orders':page
 $('#search').hidden=page==='Orders'
 $('#filters').innerHTML=page==='Orders'?'':Object.entries(categories).map(([k,v])=>btn('filter:'+k,icon(v)+k,k===category?'selected':'')).join('')
 cards()
}
const stages=['Received','Preparing','Ready','Completed']
function tracker(o){
 if(!o.status)return '<small>Past order · Tracking unavailable</small>'
 const index=stages.indexOf(o.status)
 const message=index<0?'Order '+esc(o.status.toLowerCase()):['Waiting for kitchen acceptance','Your order is being prepared',o.table?'Ready for your table':'Ready for pickup','Order completed'][index]
 return '<div class="track" data-ticket="'+o.id+'" data-status="'+esc(o.status)+'" role="status"><b>'+message+'</b>'+
 (index<0?'':'<div>'+stages.map((s,i)=>'<span class="'+(i<=index?'done':'')+'">'+s+'</span>').join('')+'</div>')+'<small></small></div>'
}
let tracking=false
async function refreshTracking(){
 if(tracking||!user||document.hidden)return
 const active=[...document.querySelectorAll('.track')].filter(t=>t.getClientRects().length&&stages.slice(0,3).includes(t.dataset.status))
 if(!active.length)return
 tracking=true
 const version=generation
 try{
  const latest=await api('orders')
  if(version!==generation)return
  for(const el of active){
   const item=latest.find(o=>o.id===Number(el.dataset.ticket))
   if(!item){el.querySelector('small').textContent='Refresh Orders to check availability.';continue}
   if(el.dataset.status!==item.status){
    const record=orders.find(o=>o.id===item.id)
    if(record)Object.assign(record,item)
    const actions=el.closest('article')?.querySelector('.documents')
    if(actions)actions.outerHTML=documents(item)
    el.outerHTML=tracker(item)
   }
   else el.querySelector('small').textContent=''
  }
 }catch{
  for(const el of active)el.querySelector('small').textContent='Updates paused. Retrying…'
 }finally{tracking=false}
}
setInterval(refreshTracking,12000)
document.addEventListener('visibilitychange',refreshTracking)
function documents(o){
 return '<div class="documents">'+btn('receipt:'+o.id,'Receipt')+(o.status==='Completed'?btn('review:'+o.id,o.review?'★ '+o.review.rating+' · View review':'Rate order'):'')+'</div>'
}
function receipt(o){
 const format=n=>money(n,o.currency||'USD')
 modal('<section class="receipt"><small>BREW &amp; CO. · ORDER RECEIPT</small><h2>Order #'+o.id+'</h2><p>'+new Date(o.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST<br>'+esc(o.mode)+(o.table?' · Table '+esc(o.table):'')+' · '+esc(o.status||'Past order')+'</p>'+
 o.items.map(l=>'<div><b>'+l.qty+' × '+esc(l.name||'Menu item')+'</b><strong>'+format(l.price*l.qty)+'</strong><small>'+esc(Object.values(l.choices||{}).join(' · '))+'</small></div>').join('')+
 '<footer>Order total <b>'+format(o.total)+'</b></footer><p>Demo receipt · No payment collected. Not a tax invoice.</p>'+btn('print','Print / Save PDF','primary wide')+'</section>')
}
function reviewOrder(o){
 if(o.review)return modal('<section><h2>Your review</h2><h3>'+o.review.rating+' / 5 stars</h3><p>'+esc(o.review.comment)+'</p></section>')
 modal('<section><h2>Rate order #'+o.id+'</h2><p>Shared privately with the café owner. Leave out personal details.</p><form method="dialog"><fieldset><legend>Your rating</legend>'+[1,2,3,4,5].map(n=>'<label><input type="radio" name="rating" value="'+n+'" required aria-label="'+n+' stars"><span>★</span></label>').join('')+'</fieldset><label>Comment (optional)<textarea name="comment" maxlength="300" rows="4"></textarea></label><p role="alert"></p><button class="primary wide">Submit review</button></form></section>')
 const form=dlg.querySelector('form')
 form.onsubmit=async e=>{
  e.preventDefault()
  const submit=form.querySelector('button')
  submit.disabled=true
  try{
   o.review=await api('reviews',{id:o.id,rating:Number(form.elements.rating.value),comment:form.elements.comment.value})
   if(form.isConnected)dlg.close()
   if(page==='Orders')cards()
   toast('Thank you for your review')
  }catch(error){
   submit.disabled=false
   form.querySelector('[role=alert]').textContent=error.message
  }
 }
}
function cards(){
 const grid=$('#grid')
 grid.className=page==='Orders'?'history':''
 if(page==='Orders'){
 grid.innerHTML=orders.map(o=>'<article><h3>#'+o.id+' · '+o.mode+' '+(o.table?'· Table '+esc(o.table):'')+'</h3>'+tracker(o)+'<p>'+new Date(o.time).toLocaleString()+' · '+esc(o.name)+'</p>'+summary(o.items,false,o.currency||'USD')+'<p>'+esc(o.note)+'</p><footer>'+money(o.total,o.currency||'USD')+btn('again:'+o.id,'Add to cart','primary')+'</footer>'+documents(o)+'</article>').join('')||empty('No orders yet',user?'Orders placed while signed in will appear here.':'Guest orders stay in this browser.')
 if(user)grid.insertAdjacentHTML('afterbegin','<div class="history-note">Signed in as <b>'+esc(user.label)+'</b> · Latest 100 orders</div>')
 return
 }
 const q=$('input').value.trim().toLowerCase()
 const list=menu.filter(p=>(page==='Menu'||fav.includes(p.id))&&(category==='All'||category===p.category)&&(p.name+' '+p.category+' '+p.description).toLowerCase().includes(q))
 grid.innerHTML=list.map(p=>'<article class="card">'+badge(p)+'<button class="open" data-action="item:'+p.id+'" '+(p.soldOut?'disabled':'')+'><img alt="" src="'+p.photo+'.jpg"><strong>'+esc(p.name)+'</strong><span>'+esc(p.description)+'</span></button>'+heart(p.id)+'<footer>'+money(p.price)+(p.soldOut?'<small class="sold">Sold out</small>':btn('item:'+p.id,icon('plus'),'round','Add '+esc(p.name)))+'</footer></article>').join('')||(page==='Favorites'&&!fav.length?empty('No favorites yet','Tap the heart on a menu item to save it.'):empty('No matches','Try another category or search.'))
}
function heart(id){return btn('fav:'+id,icon('heart'),'round heart '+(fav.includes(id)?'liked':''),(fav.includes(id)?'Unsave ':'Save ')+esc(product(id).name))}
function modal(html){
 delete dlg.dataset.pair
 dlg.setAttribute('aria-label','Cafe details')
 dlg.innerHTML=btn('close',icon('close'),'round close','Close')+html
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
}
const step=(i,n)=>'<div class="step">'+btn('down:'+i,icon('minus'),'','Decrease quantity')+'<b>'+n+'</b>'+btn('up:'+i,icon('plus'),'','Increase quantity')+'</div>'
function customize(id,index){
 if(!product(id))return toast('Menu is loading. Please try again.')
 edit=index
 const p=product(id)
 if(p.soldOut)return toast('This item is sold out.')
 draft=index===undefined?{id,qty:1,choices:Object.fromEntries(Object.entries(p.options).map(([k,v])=>[k,Object.keys(v)[0]]))}:structuredClone(cart[index])
 modal('<img class="detail" src="'+p.photo+'.jpg" alt=""><section><h2>'+esc(p.name)+'</h2><p>'+esc(p.description)+'</p>'+Object.entries(p.options).map(([k,v])=>'<h4>'+k+'</h4><div class="choices">'+Object.entries(v).map(([c,n])=>btn('choice:'+k+':'+c,c+(n?' +'+money(n):''),draft.choices[k]===c?'selected':'')).join('')+'</div>').join('')+'<footer>'+step('draft',draft.qty)+btn('add','','primary commit')+'</footer></section>')
 update()
}
function update(){$('.commit').textContent=(edit===undefined?'Add to cart':'Update')+' · '+money(amount(draft))}
function summary(lines,editable=false,currency='INR'){
 return lines.map((l,i)=>{
 const p=product(l.id),sold=editable&&p.soldOut
 return '<div class="line"><img alt="" src="'+p.photo+'.jpg"><div><b>'+(editable?'':l.qty+' × ')+esc(editable?p.name:l.name||p.name)+'</b><small>'+esc(Object.values(l.choices).join(' · '))+'</small>'+(editable?(sold?'<span class="sold">Sold out</span>':btn('edit:'+i,'Edit'))+btn('remove:'+i,'Remove'):'')+'</div><div>'+money(editable?amount(l):l.price*l.qty,currency)+(editable&&!sold?step(i,l.qty):'')+'</div></div>'
 }).join('')
}
function basket(message=''){
 const blocked=cart.some(l=>product(l.id).soldOut)
 modal('<section><h2>Your cart</h2>'+(message?'<p role="alert">'+esc(message)+'</p>':'')+(cart.length?summary(cart,true)+(blocked?'<p>Remove sold-out items to continue.</p>':'<footer>Total <b>'+total()+'</b></footer>'+btn('checkout','Checkout '+icon('arrow'),'primary wide'))+pairings():empty('Your cart is empty','Choose something from the menu.'))+'</section>')
}
function checkout(){
 modal('<section><h2>Checkout</h2><form><h4>Order type</h4><div class="choices">'+btn('Pickup','Pickup','selected')+btn('Dine in','Dine in')+'</div><label hidden>Table number<input name="table" disabled required pattern="[1-9][0-9]?" placeholder="1–99"></label><label>Nickname (use sample details)<input required maxlength="50" pattern=".*\\S.*" name="customer" autocomplete="given-name"></label><label>Order notes (optional)<input name="note" maxlength="200" placeholder="No personal details"></label>'+summary(cart.map(l=>({...l,price:amount(l)/l.qty})))+'<p>Cafe demo · Pay at the counter. No payment will be taken.</p><button class="primary wide">Place order · '+total()+'</button>'+btn('cart','Back to cart','wide')+'</form></section>')
 const form=$('form'),token=crypto.randomUUID()
 if(tableNumber){
  form.querySelector('[data-action="Dine in"]').click()
  form.elements.table.value=tableNumber
 }
 if(publicDemo){
 form.elements.customer.value='Guest'
 form.elements.customer.parentElement.hidden=true
 form.elements.note.parentElement.hidden=true
 form.querySelector('p').textContent='Order details are saved to your account. Demo tickets appear on the owner dashboard. No payment or real food preparation.'
 }
 form.onsubmit=async e=>{
 e.preventDefault()
 const submit=form.querySelector('.primary')
 submit.disabled=true
 try{
 const o=await api('orders',{currency:'INR',items:cart,expectedTotal:cart.reduce((sum,line)=>sum+amount(line),0),mode:$('.choices .selected').textContent,table:form.elements.table.value,name:form.elements.customer.value,note:form.elements.note.value,token})
 clearTable()
 cart=[];save()
 modal('<section class="empty"><h2>Order #'+o.id+' confirmed</h2>'+tracker(o)+'<p>Thanks, '+esc(o.name)+'! '+(o.table?'Table '+esc(o.table):'Pickup at the counter')+' · '+money(o.total,o.currency||'USD')+'</p><p>Demo order saved. No charge made.</p>'+btn('Orders','View orders','primary')+btn('Menu','Back to menu','wide')+'</section>')
 celebrate()
  }catch(err){
 if(err.status===401){accountDialog(false,'cart');return}
 if(err.status===409){
 try{await refreshMenu();basket(err.message);return}catch{}
 }
 submit.disabled=false
 if(!form.querySelector('[role=alert]'))submit.insertAdjacentHTML('beforebegin','<p role="alert"></p>')
 form.querySelector('[role=alert]').textContent=err.message
 }
 }
}
paths.member='M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0'
function setAccount(next){
 generation++
 user=next
 dlg.close()
 dlg.replaceChildren()
 orders=[]
 draft=edit=undefined
 page='Menu'
 category='All'
 $('#search input').value=''
 const saved=JSON.parse(sessionStorage.memberBasket||'null')
 if(user){
  cart=saved?.id===user.id?saved.cart:[]
  fav=saved?.id===user.id?saved.fav:[]
 }else{
  sessionStorage.removeItem('memberBasket')
  cart=read('cart')
  fav=read('fav')
 }
 save()
 const button=$('#account')
 button.hidden=false
 button.innerHTML=icon('member')+'<span>'+esc(user?.label||'Sign in')+'</span>'
 button.setAttribute('aria-label',user?'Account for '+user.label:'Sign in')
 if(menu.length)render()
}
async function syncSession(){
 const before=generation
 const result=await api('auth/session')
 if(result.unavailable)return
 managedLogin=!!result.managed
 mobileTest=!publicDemo&&!!result.mobileTest&&['localhost','127.0.0.1'].includes(location.hostname)
 if(before===generation&&(result.user?.id!==user?.id||$('#account').hidden))setAccount(result.user)
}
function sessionError(){
 if(user)setAccount(null)
 toast('Could not verify your session. Refresh to retry.')
}
channel.onmessage=()=>syncSession().catch(sessionError)
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
function mobileDialog(after,signup,challenge){
 if(!mobileTest)return
 const intent=signup?'signup':'login'
 const verifying=!!challenge
 modal('<section class="auth"><div class="avatar">'+icon('member')+'</div><h2>'+(verifying?'Verify your number':signup?'Mobile sign-up':'Mobile sign-in')+'</h2><p>Test mode · No SMS. Use a dummy number. The OTP appears in the demo terminal.</p><div role="alert"></div><form method="dialog"><label>'+
 (verifying?'Six-digit OTP<input name="value" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6}" maxlength="6">':'Mobile number (+91)<input name="value" inputmode="tel" autocomplete="off" placeholder="10-digit number" required pattern="[6-9][0-9]{9}" maxlength="10">')+
 '</label><button class="primary wide">'+(verifying?'Verify and continue':'Request test code')+'</button></form>'+
 btn(verifying?'mobile':signup?'signup':'account',verifying?'Change number or request a new OTP':'Use email instead','wide')+
 '<small>First verification creates an account. Returning customers sign in with a new code.</small></section>')
 dlg.dataset.after=after
 dlg.dataset.intent=intent
 const form=dlg.querySelector('form')
 form.elements.value.focus()
 form.onsubmit=async e=>{
  e.preventDefault()
  const value=form.elements.value.value
  form.querySelector('button').disabled=true
  try{
   if(!verifying){
    const r=await api('auth/mobile/start',{intent,phone:'+91'+value})
    if(form.isConnected)mobileDialog(after,signup,r.challenge)
   }else{
    const r=await api('auth/mobile/verify',{challenge,code:value,intent})
    await finishLogin(r.user,after)
   }
  }catch(err){
  if(!form.isConnected)return
   dlg.querySelector('[role=alert]').textContent=err.message
   form.querySelector('button').disabled=false
  }
 }
}
function recoverDialog(after){
 modal('<section class="auth"><h2>Reset password</h2><p>Enter your account email to request a password reset link.</p><form method="dialog"><label>Email<input name="email" type="email" required autocomplete="email"></label><button class="primary wide">Request reset link</button></form><div role="alert"></div>'+btn('account','Back to sign in','wide')+'</section>')
 dlg.dataset.after=after
 const form=dlg.querySelector('form')
 form.onsubmit=async e=>{
  e.preventDefault()
  form.querySelector('button').disabled=true
  try{
   await api('auth/recover',{email:form.elements.email.value})
   if(form.isConnected){
    dlg.querySelector('p').textContent=managedLogin?'If an account matches, check your email for reset instructions.':'Local test mode · If the account exists, the reset link is in the server terminal. No email was sent.'
    form.remove()
   }
  }catch(err){
   form.querySelector('button').disabled=false
   if(form.isConnected)dlg.querySelector('[role=alert]').textContent=err.message
  }
 }
}
function accountDialog(signup=false,after=''){
 if(publicDemo&&!managedLogin)return modal('<section><h2>Sign-in unavailable</h2><p>Ordering is paused until secure sign-in is available.</p></section>')
 dlg.dataset.after=after
 if(user)return profile()
 const title=user?'Your account':signup?'Create account':'Welcome back'
 const intro=after==='cart'&&!signup?'Sign in or create an account to continue with your cart.':user?'Signed in as <b>'+esc(user.label)+'</b>':signup?'You’ll be signed in automatically after creating your account. Use a unique password for Brew & Co.':'Use your Brew & Co. account to track demo orders. Never enter your Google password.'
 const content=user?
   '<p>Orders belong to your account. Your cart and favorites stay in this tab until you sign out.</p>'+btn('Orders','View my orders','primary wide')+btn('logout','Sign out','wide'):
   '<form method="dialog"><label>Email<input name="email" type="email" maxlength="254" required autocomplete="email" placeholder="you@example.com"></label>'+
   '<label>Password<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="'+(signup?'new':'current')+'-password" placeholder="At least 8 characters"></label>'+
   '<button class="primary wide">'+(signup?'Create account':'Sign in')+'</button></form>'+
   (!signup?btn('recover','Forgot password?','wide'):'')+
   btn(signup?'account':'signup',signup?'Already registered? Sign in':'New here? Create account','wide switch')+
   '<small class="separate">Sign in to order. Your current cart comes with you.</small>'
 modal('<section class="auth"><div class="avatar">'+icon('member')+'</div><h2>'+title+'</h2><p>'+intro+'</p><div role="alert"></div>'+(!user&&mobileTest?btn('mobile','Mobile +91 · OTP test mode','primary wide'):'')+content+'</section>')
 dlg.setAttribute('aria-label',title)
 const form=dlg.querySelector('form')
 if(!form)return
 dlg.dataset.intent=signup?'signup':'login'
 form.elements.email.focus()
 form.onsubmit=async event=>{
  event.preventDefault()
  const submit=form.querySelector('button')
  submit.disabled=true
  submit.textContent='Please wait…'
  const password=form.elements.password.value
  form.elements.password.value=''
  try{
   const result=await api(signup?'auth/signup':'auth/login',{email:form.elements.email.value,password})
   await finishLogin(result.user,after)
  }catch(error){
   submit.disabled=false
   submit.textContent=signup?'Create account':'Sign in'
   if(form.isConnected){
    dlg.querySelector('[role=alert]').textContent=error.message
    form.elements.password.focus()
   }
  }
 }
}
async function finishLogin(next,after){
 const pending=cart
 setAccount(next)
 if(pending.length){
  cart=pending
  localStorage.removeItem('cart')
  save()
 }
 channel.postMessage('change')
 if(after==='cart')await startCheckout()
 else if(after==='Orders')document.querySelector('nav [data-action=Orders]').click()
 else toast('Signed in as '+user.label)
}
document.onclick=async e=>{
 const b=e.target.closest('[data-action]')
 if(!b){if(e.target===dlg)dlg.close();return}
 const [a,x,y]=b.dataset.action.split(':'),i=Number(x)
 if(a==='theme')return theme(document.documentElement.dataset.theme!=='dark')
 if(a==='slide')return showSlide(i)
 if(a==='rotation'){paused=!paused;return scheduleSlide()}
 if(a==='profile')return profile()
 if(a==='pair'){customize(i);dlg.dataset.pair='yes';return}
 if(a==='clearTable')return clearTable()
 if(a==='receipt')return receipt(orders.find(o=>o.id===i))
 if(a==='print')return window.print()
 if(a==='review')return reviewOrder(orders.find(o=>o.id===i))
 if(a==='install')return installApp()
 if(a==='recover')return recoverDialog(dlg.dataset.after)
 if(a==='mobile'&&mobileTest)return mobileDialog(dlg.dataset.after,dlg.dataset.intent==='signup')
 if(a==='account'||a==='signup')return accountDialog(a==='signup',dlg.open&&b.closest('.auth')?dlg.dataset.after:'')
 if(a==='logout'){
  b.disabled=true
  try{
   await api('auth/logout',{})
   setAccount(null)
   channel.postMessage('change')
   toast('Signed out')
  }catch{b.disabled=false;toast('Could not sign out. Retry.')}
  return
 }
 if(['Menu','Orders','Favorites'].includes(a)){
 dlg.close()
 if(a==='Orders'&&!user)return accountDialog(false,'Orders')
 if(a==='Orders'){try{orders=await api('orders')}catch{return toast('Unable to load orders')}}
 page=a;category='All';$('input').value='';render();window.scrollTo(0,0)
 }else if(a==='filter'){category=x;render();$('#filters .selected').focus({preventScroll:true})}
 else if(a==='fav'){
 fav=fav.includes(i)?fav.filter(n=>n!==i):[...fav,i];save()
 if(page==='Favorites')cards();else b.outerHTML=heart(i)
 }else if(a==='item')customize(i)
 else if(a==='edit')customize(cart[i].id,i)
 else if(a==='close'){if(dlg.dataset.pair)basket();else dlg.close()}
 else if(a==='cart')basket()
 else if(['choice','Pickup','Dine in'].includes(a)){
 b.parentNode.querySelector('.selected').classList.remove('selected');b.classList.add('selected')
 if(a==='choice'){draft.choices[x]=y;update()
 if(motion())$('.commit').animate([{scale:'.95'},{scale:'1'}],230)}
 else{const t=$('[name=table]');t.disabled=t.parentNode.hidden=a==='Pickup'}
 }else if(a==='down'||a==='up'){
 const l=x==='draft'?draft:cart[i]
 l.qty=Math.min(20,Math.max(1,l.qty+(a==='up'?1:-1)))
 if(x==='draft'){$('.step b').textContent=l.qty;update()}else{save();basket()}
 }else if(a==='remove'){cart.splice(i,1);save();basket()}
 else if(a==='add'||a==='again'){
 const lines=a==='add'?[draft]:orders.find(o=>o.id===i).items
 if(edit!==undefined&&a==='add'){cart[edit]=draft;save();basket();return}
 if(cart.length+lines.length>100){dlg.close();return toast('Cart full. Please check out first.')}
 cart.push(...lines);save();dlg.close()
 if(a==='add'&&dlg.dataset.pair)basket()
 else if(a==='again')basket('Current menu prices in INR apply.');else toast(product(draft.id).name+' added to cart')
 }else if(a==='checkout')await startCheckout()
}
async function startCheckout(){
 if(!user)return accountDialog(false,'cart')
 const original=total(),atStart=generation
 try{await refreshMenu()}catch{return basket('Unable to verify prices. Please retry.')}
 if(!user||atStart!==generation||!cart.length)return
 if(original!==total()||cart.some(l=>product(l.id).soldOut))return basket('Menu updated. Check the changes before continuing.')
 checkout()
}
function localReset(){
 if(publicDemo||!['localhost','127.0.0.1'].includes(location.hostname))return
 const token=location.hash.match(/^#reset=([a-f0-9]{64})$/)?.[1]
 if(!token)return
 history.replaceState(null,'',location.pathname)
 modal('<section class="auth"><h2>Reset password</h2><form method="dialog"><label>New password<input name="password" required type="password" autocomplete="new-password" minlength="8" maxlength="128" placeholder="At least 8 characters"></label><button class="primary wide">Save password</button></form><div role="alert"></div></section>')
 const form=dlg.querySelector('form')
 form.onsubmit=async event=>{
  event.preventDefault()
  try{
   await api('auth/reset',{token,password:form.elements.password.value})
   setAccount(null)
   channel.postMessage('change')
   accountDialog()
   dlg.querySelector('p').textContent='Password updated. Sign in with your new password.'
  }catch(err){dlg.querySelector('[role=alert]').textContent=err.message}
 }
}
window.addEventListener('hashchange',localReset)
$('#logo').innerHTML=icon('bean')
$('#search span').innerHTML=icon('search')
$('input').oninput=cards
async function refreshMenu(){
 const latest=await api('menu')
 if(!Array.isArray(latest)||latest.some(item=>item.currency!=='INR'))throw Error('Restart the cafe server for the INR catalogue.')
 if(JSON.stringify(latest)===JSON.stringify(menu))return
 menu=latest
 feature(slide)
 save()
 render()
 $('#cart').disabled=false
}
function displayName(){
 return sessionStorage['nickname:'+user.id]||user.label.split('@')[0].split(/[._-]/)[0]
}
function theme(dark){
 document.documentElement.dataset.theme=dark?'dark':'light'
 localStorage.cafeTheme=document.documentElement.dataset.theme
 paths.moon='M21 13A9 9 0 1 1 11 3A8 8 0 0 0 21 13Z'
 paths.sun='M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0M12 1v2M12 21v2M1 12h2M21 12h2M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2'
 $('#theme').innerHTML=icon(dark?'sun':'moon')
 $('#theme').setAttribute('aria-label','Switch to '+(dark?'light':'dark')+' mode')
}
const banner=$('#hero'), reduced=matchMedia('(prefers-reduced-motion: reduce)')
let paused=reduced.matches,rotationTimer,hovering=false
function scheduleSlide(){
 clearTimeout(rotationTimer)
 const toggle=banner.querySelector('[data-action=rotation]')
 if(!toggle)return
 const label=paused?'Play slideshow':'Pause slideshow'
 if(!toggle.firstChild||toggle.getAttribute('aria-label')!==label){
  toggle.setAttribute('aria-label',label)
  toggle.innerHTML=paused?icon('play'):icon('pause')
 }
 if(paused||hovering||document.hidden||banner.hidden||dlg.open||banner.querySelector('.primary:focus'))return
 rotationTimer=setTimeout(()=>showSlide(slide+1),6000)
}
paths.pause='M8 5v14M16 5v14'
paths.play='M6 4L20 12L6 20Z'
banner.onpointerenter=e=>{hovering=e.pointerType==='mouse';scheduleSlide()}
banner.onpointerleave=()=>{hovering=false;scheduleSlide()}
banner.onfocusin=scheduleSlide
banner.onfocusout=()=>queueMicrotask(scheduleSlide)
document.addEventListener('visibilitychange',scheduleSlide)
new MutationObserver(scheduleSlide).observe(dlg,{attributes:true,attributeFilter:['open']})
reduced.onchange=()=>{paused=reduced.matches;scheduleSlide()}
function showSlide(index){
 const panels=banner.querySelectorAll('.panel')
 slide=index%panels.length
 panels.forEach((panel,i)=>{
  panel.inert=i!==slide
  const order=panel.querySelector('button')
  if(order){
   order.dataset.item??=order.dataset.action
   order.dataset.action=i===slide?order.dataset.item:'inactive'
  }
  const dot=banner.querySelector('[data-action="slide:'+i+'"]')
  dot.classList.toggle('current',i===slide)
  dot.setAttribute('aria-current',String(i===slide))
 })
 scheduleSlide()
}
function feature(index){
 const slides=[1,15,2].map(product).filter(Boolean)
 banner.innerHTML=slides.map((p,i)=>'<div class="panel" inert><img alt="" src="'+p.photo+'.jpg"><small>'+icon('star')+['BARISTA’S PICK','BURGER SPOTLIGHT','FROM THE BAKERY'][i]+'</small><h1>'+esc(p.name)+'</h1><p>'+esc(p.description)+'</p>'+
 (p.soldOut?'<b>Sold out</b>':btn('item:'+p.id,'Order now '+icon('arrow'),'primary'))+
 '</div>').join('')+'<aside>'+btn('rotation','','','Pause slideshow')+slides.map((s,i)=>btn('slide:'+i,'','','Show '+esc(s.name))).join('')+'</aside>'
 showSlide(index)
}
function badge(p){
 if(p.soldOut)return ''
 const title=picks.best?.slice(0,1).includes(p.id)?'Best seller':picks.recent?.includes(p.id)?'Trending':[0,15,2].includes(p.id)?'Café pick':''
 return title?'<small class="badge">'+title+'</small>':''
}
function pairings(){
 const known=cart.flatMap(l=>picks[l.id]||[])
 const options=cart.some(l=>['Food','Burgers','Bakery'].includes(product(l.id).category))?[12,0,3]:[2,7,11]
 const available=ids=>[...new Set(ids)].map(product).filter(p=>p&&!p.soldOut&&!cart.some(l=>l.id===p.id))
 const pairs=available(known),list=pairs.length?pairs:available(options)
 if(!list.length)return ''
 return '<h4>'+(pairs.length?'Frequently bought together':'Pairs well with')+'</h4>'+list.slice(0,2).map(p=>btn('pair:'+p.id,'<img alt="" src="'+p.photo+'.jpg"><span>'+esc(p.name)+'</span>'+money(p.price)+icon('plus'),'pair')).join('')
}
function celebrate(){
 if(!motion())return
 for(let i=0;i<36;i++){
  const bit=document.createElement('i')
  bit.className='confetti'
  dlg.append(bit)
  bit.animate([{transform:'translate(0,0)'},{transform:'translate('+(Math.random()*460-230)+'px,-'+(80+Math.random()*130)+'px) rotate(200deg)',offset:.4},{transform:'translate('+(Math.random()*480-240)+'px,160px) rotate(480deg)',opacity:0}],1000+Math.random()*700).finished.then(()=>bit.remove())
 }
}
function profile(){
 const member=user
 modal('<section class="auth profile"><div class="avatar">'+esc(displayName().slice(0,1).toUpperCase())+'</div><h2>My profile</h2><p>'+esc(user.label)+'</p><div class="stats">'+btn('Orders',icon('bag')+' My orders')+btn('Favorites',icon('heart')+' Favorites · '+fav.length)+'</div><form method="dialog"><label>Display name for this tab<input name="nickname" maxlength="32" required pattern=".*\\S.*" value="'+esc(displayName())+'"></label><button class="primary wide">Save name</button></form><div id="lastOrder" role="status">Loading recent order…</div>'+btn('logout','Sign out','wide switch')+'</section>')
 dlg.setAttribute('aria-label','My profile')
 const last=$('#lastOrder')
 $('dialog form').onsubmit=e=>{
  e.preventDefault()
  sessionStorage['nickname:'+member.id]=e.target.elements.nickname.value.trim()
  render();dlg.close();toast('Display name saved')
 }
 api('orders').then(rows=>{
  if(!last.isConnected||member!==user)return
  const o=rows[0]
  last.textContent=o?'Last order · '+new Date(o.time).toLocaleDateString()+' · '+money(o.total,o.currency||'USD'):'No orders yet'
 }).catch(()=>last.textContent='Recent order unavailable')
}
let tableNumber=''
function readTable(){
 const n=location.hash.match(/^#table=([1-9][0-9]?)$/)?.[1]
 tableNumber=n||''
 $('#tableContext').hidden=!n
 $('#tableContext').innerHTML=n?'Dine in · Table '+n+btn('clearTable','Clear'):''
}
function clearTable(){
 if(!tableNumber)return
 history.replaceState(null,'',location.pathname)
 readTable()
}
readTable()
window.addEventListener('hashchange',readTable)
let installPrompt
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e})
window.addEventListener('appinstalled',()=>{$('#install').hidden=true;installPrompt=null})
async function installApp(){
 if(installPrompt){
  const prompt=installPrompt
  installPrompt=null
  await prompt.prompt()
  return
 }
 modal('<section><h2>Install Brew &amp; Co.</h2><p>In Safari, tap Share and choose Add to Home Screen. In Chrome or Edge, look for Install app in the browser menu.</p><p>If unavailable, open the site in a supported browser. Ordering needs an internet connection.</p></section>')
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)$('#install').hidden=true
theme(localStorage.cafeTheme==='dark')
api('picks').then(data=>{picks=data;if(menu.length&&page!=='Orders')cards()}).catch(()=>{})
save()
$('#cart').disabled=true
refreshMenu().then(()=>syncSession().then(localReset).catch(sessionError)).catch(()=>{$('#grid').innerHTML='<a href="/">Menu unavailable. Retry</a>'})
window.addEventListener('focus',()=>{
 if(!menu.length)return
 syncSession().catch(sessionError)
 if(!dlg.open)refreshMenu().catch(()=>{})
})


