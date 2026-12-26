'use strict'
const get=id=>document.getElementById(id)
const ui=get('editor'), f=ui.elements, modal=document.querySelector('dialog')
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})
let key='',state,current,busy=false,timer,epoch=0
function lock(){
 epoch++
 board=null
 get('tickets').replaceChildren()
 get('problem').textContent=get('updated').textContent=''
 switchView('menu')
 clearTimeout(timer)
 key='';state=current=null
 modal.close();ui.reset()
 get('query').value=''
 get('unlock').querySelector('.error').textContent=''
 get('studio').hidden=get('lock').hidden=true
 get('gate').hidden=false
 get('catalog').replaceChildren()
 get('notice').textContent=''
 get('key').value=''
}
function touch(){
 clearTimeout(timer)
 if(key)timer=setTimeout(lock,15*60*1000)
}
window.addEventListener('pagehide',lock)
for(const event of ['keydown','pointerdown'])document.addEventListener(event,touch)
get('lock').onclick=lock
function options(select,items){
 select.replaceChildren(...items.map(([text,value])=>new Option(text,value)))
}
function populate(){
 options(get('category'),[['All categories',''],...state.categories.map(c=>[c,c])])
 options(f.category,state.categories.map(c=>[c,c]))
 options(f.photo,state.photos.map(p=>[p.name,p.id]))
}
async function request(method='GET',data){
 if(busy)return
 const version=epoch
 busy=true
 const error=modal.open?ui.querySelector('.error'):get('studio').hidden?get('unlock').querySelector('.error'):get('notice')
 error.textContent=''
 document.querySelectorAll('button:not(#lock)').forEach(b=>b.disabled=true)
 try{
  const response=await fetch('/api/owner/menu',{method,credentials:'omit',redirect:'error',cache:'no-store',
   headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:data?JSON.stringify({...data,revision:state.revision}):undefined})
  const result=await response.json()
  if(version!==epoch)return
  if(!response.ok){
   if(response.status===401){lock();get('unlock').querySelector('.error').textContent=result.error;return}
   throw Error(result.error)
  }
  const unlocking=!state
  if(unlocking){state=result;populate()}
  state=result
  get('gate').hidden=true
  get('studio').hidden=get('lock').hidden=false
  if(method==='POST'){get('query').value=get('filter').value=get('category').value=''}
  modal.close()
  render()
  if(unlocking) destination()
  get('notice').textContent=data?data.name+' saved':'Menu up to date'
  touch()
 }catch(err){
  if(version===epoch)error.textContent=err.message||'Unable to connect. Try again.'
 }finally{
  busy=false
  document.querySelectorAll('button').forEach(b=>b.disabled=false)
 }
}
get('unlock').onsubmit=e=>{
 e.preventDefault()
 if(busy)return
 key=get('key').value.trim()
 get('key').value=''
 request()
}
get('refresh').onclick=()=>request()
function node(tag,text,cls){
 const el=document.createElement(tag)
 if(text!==undefined)el.textContent=text
 if(cls)el.className=cls
 return el
}
function render(){
 const query=get('query').value.toLowerCase().trim(),category=get('category').value,status=get('filter').value
 const list=state.items.filter(p=>(!category||p.category===category)&&(!status||p.soldOut===(status==='no'))&&
  (p.name+' '+p.description).toLowerCase().includes(query))
 get('counts').textContent=list.length+' of '+state.items.length+' items · '+state.items.filter(p=>p.soldOut).length+' sold out'
 const rows=list.map(p=>{
  const row=node('div',undefined,'product')
  const image=node('img')
  image.src='/'+p.photo+'.jpg';image.alt=''
  const info=node('div')
  info.append(node('b',p.name),node('p',p.category))
  const toggle=node('button',p.soldOut?'Sold out':'Available','availability'+(p.soldOut?' out':''))
  toggle.title=toggle.ariaLabel=(p.soldOut?'Restock ':'Mark sold out: ')+p.name
  toggle.onclick=()=>request('PUT',{...p,soldOut:!p.soldOut})
  const edit=node('button','Edit','edit')
  edit.ariaLabel='Edit '+p.name
  edit.onclick=()=>editor(p)
  row.append(image,info,node('b',money.format(p.price/100)),toggle,edit)
  return row
 })
 get('catalog').replaceChildren(...(rows.length?rows:[node('p','No matching items. Try clearing a filter.','empty')]))
}
for(const id of ['query','category','filter'])get(id).oninput=render
function editor(item){
 current=item
 get('title').textContent=item?'Edit item':'Add item'
 ui.querySelector('.error').textContent=''
 f.itemName.value=item?.name||''
 f.description.value=item?.description||''
 f.category.value=item?.category||get('category').value||state.categories[0]
 f.price.value=item?(item.price/100).toFixed(2):''
 f.soldOut.checked=!!item?.soldOut
 f.photo.value=item?.photo??state.photos[0].id
 f.photo.onchange()
 get('extras').textContent=item?'Existing options and their extra charges stay the same.':'New items have a single price and no extras.'
 modal.showModal()
 f.itemName.focus()
}
get('new').onclick=()=>editor()
f.photo.onchange=()=>get('preview').src='/'+f.photo.value+'.jpg'
get('close').onclick=get('cancel').onclick=()=>modal.close()
ui.onsubmit=e=>{
 e.preventDefault()
 request(current?'PUT':'POST',{id:current?.id,name:f.itemName.value.trim(),description:f.description.value.trim(),
  category:f.category.value,price:Math.round(f.price.valueAsNumber*100),soldOut:f.soldOut.checked,photo:Number(f.photo.value)})
}

let board=null,syncing=false
const screens={menu:'menuStudio',kitchen:'kitchen',analytics:'analytics',tables:'tables'}
let reportVersion=0
function switchView(view){
 reportVersion++
 get('report').replaceChildren()
 for(const [name,id] of Object.entries(screens)){
  get(id).hidden=view!==name
  get(name+'Tab').className=view===name?'primary':''
 }
 if(view==='kitchen')syncBoard()
 if(view==='analytics')loadStats()
 if(view==='tables')renderCode()
}
for(const name of Object.keys(screens))get(name+'Tab').onclick=()=>{
 history.replaceState(null,'','#'+name)
 destination()
}
function destination(){
 const hash=location.hash.slice(1)
 const view=Object.hasOwn(screens,hash)?hash:'menu'
 get('unlock').querySelector('h1').textContent=get(view+'Tab').textContent
 if(state)switchView(view)
}
window.addEventListener('hashchange',destination)
destination()
get('sync').onclick=()=>syncBoard()
get('queue').onchange=drawTickets
function drawTickets(){
 if(!board)return
 const filter=get('queue').value
 const tickets=filter==='Closed'?board.closed:board.active.filter(t=>filter==='Active'||t.status===filter)
 const rows=tickets.map(t=>{
  const card=node('article',undefined,'ticket')
  const top=node('div',undefined,'row')
  top.append(node('b','#'+t.id+' · '+(t.table?'Table '+t.table:t.mode)),node('span',t.status,'state '+t.status))
  card.append(top,node('p',new Date(t.time).toLocaleString()+' · '+money.format(t.total/100)))
  for(const item of t.items){
   card.append(node('b',item.qty+' × '+item.name),node('p',Object.values(item.choices).join(' · ')))
  }
  if(t.note)card.append(node('p',t.note,'instructions'))
  const actions=node('div',undefined,'row')
  for(const to of ({Received:['Preparing','Rejected'],Preparing:['Ready','Cancelled'],Ready:['Completed','Cancelled']}[t.status]||[])){
   const stop=['Rejected','Cancelled'].includes(to)
   const action=node('button',({Preparing:'Accept & start',Ready:'Mark ready',Completed:'Complete',Rejected:'Reject',Cancelled:'Cancel'})[to],stop?'edit':'primary')
   action.onclick=()=>{
    if((stop||to==='Completed')&&!confirm(action.textContent+' order #'+t.id+'? This cannot be undone.'))return
    syncBoard({id:t.id,from:t.status,to})
   }
   actions.append(action)
  }
  card.append(actions)
  return card
 })
 get('tickets').replaceChildren(...(rows.length?rows:[node('p','No orders in this view.','empty')]))
}
async function syncBoard(change){
 if(!key||syncing||get('kitchen').hidden||document.hidden)return
 syncing=true
 const version=epoch
 const load=async data=>{
  const res=await fetch('/api/owner/orders',{method:data?'PUT':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},credentials:'omit',redirect:'error',cache:'no-store',body:JSON.stringify(data),signal:AbortSignal.timeout(8000)})
  if(version!==epoch)throw Error()
  if(res.status===401){lock();throw Error()}
  const result=await res.json()
  if(!res.ok)throw Error(result.error)
  return result
 }
 try{
  if(change)await load(change)
  const next=await load()
  if(version!==epoch)return
  if(JSON.stringify(next)!==JSON.stringify(board)){board=next;drawTickets()}
  get('updated').textContent=board.active.length+(board.more?'+':'')+' active · Updated '+new Date().toLocaleTimeString()
  get('problem').textContent=board.more?'Showing the oldest 100 active orders.':''
 }catch(err){
  if(version===epoch)get('problem').textContent=(err.message||'Unable to sync')+' · Refresh to confirm status.'
 }finally{syncing=false}
}
setInterval(()=>syncBoard(),12000)
document.addEventListener('visibilitychange',()=>syncBoard())
get('period').onchange=get('reloadStats').onclick=loadStats
async function loadStats(){
 const version=++reportVersion, box=get('report')
 box.textContent='Loading report…'
 try{
  const res=await fetch('/api/owner/analytics?days='+get('period').value,{headers:{Authorization:'Bearer '+key},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
  if(version!==reportVersion)return
  if(res.status===401)return lock()
  if(!res.ok)throw Error()
  const {daily,popular,reviews,start,days}=await res.json()
  if(version!==reportVersion)return
  const sum=fn=>daily.reduce((n,d)=>n+fn(d),0)
  const total=sum(d=>d.total),count=sum(d=>d.orders),ratings=sum(d=>d.ratings)
  const metrics=node('div',undefined,'metrics')
  for(const [label,value] of [['Order value',money.format(total/100)],['Completed',count],['Average ticket',count?money.format(total/count/100):'—'],['Rating · '+ratings+' reviews',ratings?(sum(d=>d.rating*d.ratings)/ratings).toFixed(1)+' / 5':'—']]){
   const metric=node('article')
   metric.append(node('p',label),node('h2',value))
   metrics.append(metric)
  }
  const graph=node('article'),top=node('article'),feedback=node('article')
  graph.append(node('h3','Daily order value'))
  const bars=node('div',undefined,'bars')
  const peak=Math.max(1,...daily.map(d=>d.total))
  for(let i=0;i<days;i++){
   const date=new Date(start+19800000+i*86400000).toISOString().slice(0,10)
   const day=daily.find(d=>d.date===date)
   const row=node('div',undefined,'barRow')
   const bar=node('progress')
   bar.max=peak;bar.value=day?.total||0
   bar.setAttribute('aria-label',date)
   row.append(node('span',date.slice(5).split('-').reverse().join('/')),bar,node('b',money.format(bar.value/100)))
   bars.prepend(row)
  }
  graph.append(bars)
  top.append(node('h3','Top items · units'))
  for(const item of popular){
   const row=node('p',undefined,'row')
   row.append(node('span',item.name),node('b',item.qty))
   top.append(row)
  }
  if(!popular.length)top.append(node('p','No completed orders in this period.'))
  feedback.append(node('h3','Customer feedback · latest 30'))
  if(!reviews.length)feedback.append(node('p','No reviews for these orders.'))
  for(const r of reviews){
   feedback.append(node('b','★'.repeat(r.rating)+' · '+new Date(r.time).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})),node('p',r.comment||'Rating only'))
  }
  const detail=node('div',undefined,'reports')
  detail.append(graph,top,feedback)
  box.replaceChildren(metrics,detail)
 }catch{if(version===reportVersion)box.textContent='Report unavailable. Try Refresh.'}
}
function renderCode(){
 const n=get('seat').valueAsNumber,valid=get('seat').checkValidity()
 get('placard').hidden=get('previewTable').hidden=!valid
 get('printQR').disabled=get('saveQR').disabled=!valid
 get('destination').textContent=valid?tableOrigin+'/#table='+n:'Enter a whole number from 1 to 99.'
 get('qrNotice').textContent=location.origin===tableOrigin?'Verify the table before printing.':'Preview uses this computer. QR codes target the public site. Wait for security clearance and deployment before distributing.'
 if(!valid)return
 get('previewTable').href='/#table='+n
 get('tableTitle').textContent='Table '+n
 const ctx=get('code').getContext('2d'),bits=atob(tableCodes[n-1])
 ctx.fillStyle='white';ctx.fillRect(0,0,450,450)
 ctx.fillStyle='#231811'
 for(let i=0;i<1369;i++)if(bits.charCodeAt(i>>3)&(128>>(i%8)))ctx.fillRect(40+i%37*10,40+Math.floor(i/37)*10,10,10)
}
get('seat').oninput=renderCode
get('printQR').onclick=()=>window.print()
get('saveQR').onclick=()=>{
 const a=node('a')
 a.download='brew-table-'+get('seat').valueAsNumber+'.png'
 a.href=get('code').toDataURL()
 a.click()
}

