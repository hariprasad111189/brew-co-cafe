import {managed} from './firebase.mjs'
const menu=[

[0,'Cappuccino',14900,'Hot Coffee','Espresso, steamed milk, silky foam'],
[12,'Iced Vanilla Latte',19900,'Cold Coffee','Vanilla, espresso, milk over ice'],
[2,'Butter Croissant',12900,'Bakery','Golden, flaky layers of butter'],
[3,'Matcha Latte',19900,'Tea','Stone-ground matcha, steamed milk'],
[4,'Espresso',9900,'Hot Coffee','Rich and bold double shot'],
[6,'Avocado & Egg Toast',24900,'Food','Smashed avocado, fried egg, toast'],
[1,'Iced Caramel Macchiato',21900,'Cold Coffee','Caramel, cold milk, espresso'],
[7,'Chocolate Chunk Cookie',9900,'Bakery','Brown sugar, dark chocolate chunks'],
[8,'Chai Latte',11900,'Tea','Spiced black tea with warm milk'],
[11,'Grilled Sandwich',19900,'Food','Toasted bread with melted cheese'],
[13,'Americano',12900,'Hot Coffee','Double espresso with hot water'],
[25,'Long Black',13900,'Hot Coffee','Hot water topped with espresso'],
[27,'Hazelnut Latte',19900,'Hot Coffee','Roasted hazelnut, espresso, milk'],
[28,'House Filter Coffee',9900,'Hot Coffee','Slow brewed medium roast'],
[31,'Ristretto',9900,'Hot Coffee','Short, concentrated espresso'],
[32,'Cinnamon Cortado',15900,'Hot Coffee','Equal parts coffee and milk, cinnamon'],
[33,'Iced Brown Sugar Latte',21900,'Cold Coffee','Brown sugar, milk, shaken espresso'],
[5,'Coffee Tasting Trio',29900,'Hot Coffee','Two milk coffees and a black coffee'],
[15,'Double Smash Burger',32900,'Burgers','Two beef patties, cheddar, onion'],
[16,'Garden Beef Burger',27900,'Burgers','Greens, tomato, beef, sesame bun'],
[17,'Pastrami Stack',36900,'Burgers','Pastrami, double beef, sharp cheddar'],
[18,'Bacon Club Burger',31900,'Burgers','Bacon, lettuce, tomato, beef'],
[20,'Mustard Melt',28900,'Burgers','Beef, mustard, cheese and lettuce'],
[21,'Classic Cheeseburger',24900,'Burgers','Beef, cheese, tomato, lettuce'],
[22,'Loaded Smash & Fries',39900,'Burgers','Double beef, house sauce, fries'],
[23,'Crispy Chicken & Fries',32900,'Burgers','Crispy chicken, lettuce, fries'],
[24,'Garden Veggie Burger',22900,'Burgers','Vegetable patty, greens, tomato'],
[19,'BBQ Chicken Pizza',39900,'Food','Chicken, red onion, barbecue sauce'],
[14,'Flat White',16900,'Hot Coffee','Double shot with velvety microfoam']
].map(([id,name,price,category,description])=>({id,name,price,category,description,options:category==='Burgers'?{Extras:{Standard:0,Cheese:3000,Avocado:5000}}:[0,12,3,1,8,14,27,32,33].includes(id)?{Size:{Regular:0,Large:4000},Milk:{Whole:0,Oat:3500,Almond:3500}}:{}}))
function check(ok){if(!ok)throw Error('Invalid order')}
const defaults=menu.map(item=>({...item,photo:item.id,soldOut:false,currency:'INR'}))
const photos=menu.map(({id,name})=>({id,name}))
const categories=[...new Set(menu.map(item=>item.category))]
async function catalog(db){
 const row=await db.prepare('SELECT revision,items FROM cafe_menu WHERE id=1').bind().first()
 const items=row.items?JSON.parse(row.items):defaults
 if(items.some(p=>p.currency!=='INR'))throw Error('Review legacy menu prices before switching currencies')
 return {revision:row.revision,items}
}

// A high-entropy owner key is supplied only by the server environment.
async function authorized(req,key){
 const supplied=req.headers.get('authorization')||''
 if(!key || !/^[A-Za-z0-9_-]{32,128}$/.test(key) || !/^Bearer [A-Za-z0-9_-]{32,128}$/.test(supplied))return false
 const hash=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))
 const [a,b]=await Promise.all([hash(key),hash(supplied.slice(7))])
 let diff=0
 for(let i=0;i<a.length;i++)diff|=a[i]^b[i]
 return diff===0
}

async function ownerMenu(req,db,key,send){
 if(!await authorized(req,key))return send({error:'Owner access denied. Check your key or contact the operator.'},401)
 const state=await catalog(db)
 if(req.method==='GET')return send({...state,photos,categories})
 if(!['POST','PUT'].includes(req.method))return send({error:'Method not allowed'},405)
 const input=await readBody(req)
 const conflict=()=>send({error:'Menu changed elsewhere. Refresh before editing again.'},409)
 if(input.revision!==state.revision)return conflict()
 const creating=req.method==='POST'
 const existing=state.items.find(p=>p.id===input.id)
 if(creating?input.id!==undefined:!existing)return send({error:'Invalid menu item.'},400)
 if(creating&&state.items.length>=200)return send({error:'Menu limit reached (200 items).'},400)
 const {name,description,photo,price,category,soldOut}=input
 const validText=(s,n)=>typeof s==='string' && s.trim().length>0 && s.length<=n && !/[<>\x00-\x1f]/.test(s)
 if(!validText(name,60)||!validText(description,160)||!categories.includes(category)||
    !photos.some(p=>p.id===photo)||!Number.isInteger(price)||price<1||price>999999||typeof soldOut!=='boolean')
   return send({error:'Check the name, description, photo and price (₹0.01 to ₹9,999.99).'},400)
 if(state.items.some(p=>p!==existing && p.name.toLowerCase()===name.trim().toLowerCase()))
   return send({error:'An item already uses this name.'},400)
 const id=existing?.id??Math.max(...state.items.map(p=>p.id))+1
 const item={id,currency:'INR',name:name.trim(),description:description.trim(),photo,price,category,soldOut,options:existing?.options??{}}
 const items=creating?[...state.items,item]:state.items.map(p=>p.id===id?item:p)
 const saved=await db.prepare('UPDATE cafe_menu SET items=?, revision=revision+1 WHERE id=1 AND revision=? RETURNING revision')
   .bind(JSON.stringify(items),state.revision).first()
 return saved?send({items,revision:saved.revision,photos,categories},creating?201:200):conflict()
}

function quote(line,items){
 const item=items.find(m=>m.id===line.id)
 check(item&&Number.isInteger(line.qty)&&line.qty>=1&&line.qty<=20)
 let price=item.price
 const choices={}
 for(const [key,values] of Object.entries(item.options)){
  const value=line.choices[key]
  check(typeof value==='string'&&Object.hasOwn(values,value))
  choices[key]=value
  price+=values[value]
 }
 return {id:item.id,name:item.name,qty:line.qty,choices,price}
}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

async function readBody(req){
 check(req.headers.get('content-type')==='application/json')
 const reader=req.body.getReader()
 let size=0, raw=''
 const decoder=new TextDecoder()
 while(true){
 const {value,done}=await reader.read()
 if(done)break
 size+=value.length
 check(size<=30000)
 raw+=decoder.decode(value,{stream:true})
 }
 return JSON.parse(raw+decoder.decode())
}
// Publish only aggregate product IDs from a bounded window. Never expose counts or buyers.
const insightsCache=new WeakMap()
async function insights(db){
 const now=Date.now(), cached=insightsCache.get(db)
 if(cached?.expires>now)return cached.value
 const {results}=await db.prepare(`SELECT owner,data FROM orders ORDER BY id DESC LIMIT 100`).bind().all()
 const scores=new Map()
 function record(key,owner){
  if(!scores.has(key))scores.set(key,new Set())
  scores.get(key).add(owner)
 }
 for(const {owner,data} of results){
  const {items,time}=JSON.parse(data)
  if(!owner.startsWith('account:')||!Array.isArray(items))continue
  const ids=[...new Set(items.map(i=>i.id))].slice(0,10)
  for(const id of ids){
   record('best:'+id,owner)
   if(time>now-7*86400000)record('recent:'+id,owner)
   for(const other of ids)if(id!==other)record(id+':'+other,owner)
  }
 }
 const value={}
 for(const [key,people] of [...scores].sort((a,b)=>b[1].size-a[1].size)){
  if(people.size<3)continue
  const [group,id]=key.split(':')
  const list=value[group]??=[]
  if(list.length<3)list.push(Number(id))
 }
 insightsCache.set(db,{value,expires:now+300000})
 return value
}
const transitions={Received:['Preparing','Rejected'],Preparing:['Ready','Cancelled'],Ready:['Completed','Cancelled']}
async function kitchen(req,db,key,send){
 if(!await authorized(req,key))return send({error:'Owner access denied.'},401)
 if(req.method==='GET'){
  const rows=await db.prepare(`SELECT id,data FROM orders
   WHERE json_extract(data,'$.status') IN ('Received','Preparing','Ready')
   ORDER BY id LIMIT 101`).bind().all()
  const history=await db.prepare(`SELECT id,data FROM orders
   WHERE json_extract(data,'$.status') IN ('Completed','Rejected','Cancelled')
   ORDER BY json_extract(data,'$.updated') DESC LIMIT 30`).bind().all()
  const ticket=({id,data})=>{
   const {status,mode,table,time,updated,items,note,total}=JSON.parse(data)
   return {id,status,mode,table,time,updated,items,note,total}
  }
  return send({active:rows.results.slice(0,100).map(ticket),more:rows.results.length>100,closed:history.results.map(ticket)})
 }
 if(req.method!=='PUT')return send({error:'Method not allowed.'},405)
 const {id,from,to}=await readBody(req)
 if(!Number.isSafeInteger(id)||typeof from!=='string'||!Object.hasOwn(transitions,from)||!transitions[from].includes(to))
  return send({error:'Invalid order transition.'},400)
 const saved=await db.prepare(`UPDATE orders SET data=json_set(data,'$.status',?,'$.updated',?)
   WHERE id=? AND json_extract(data,'$.status')=? RETURNING id`).bind(to,Date.now(),id,from).first()
 return saved?send({id,status:to}):send({error:'Ticket changed. Refresh before continuing.'},409)
}
async function analytics(req,db,key,send){
 if(!await authorized(req,key))return send({error:'Owner access denied.'},401)
 if(req.method!=='GET')return send({error:'Method not allowed.'},405)
 const days=Number(new URL(req.url).searchParams.get('days')||7)
 check([1,7,30].includes(days))
 const offset=19800000,day=86400000
 const start=Math.floor((Date.now()+offset)/day)*day-offset-(days-1)*day
 const base=`WITH sales AS (SELECT data,json_extract(data,'$.time') AS placed FROM orders
  WHERE json_extract(data,'$.currency')='INR' AND json_extract(data,'$.status')='Completed'
  AND json_extract(data,'$.time')>=? AND json_extract(data,'$.time')<?) `
 const query=async sql=>(await db.prepare(base+sql).bind(start,start+days*day).all()).results
 const daily=await query(`SELECT date(placed/1000,'unixepoch','+330 minutes') AS date,count(*) AS orders,
 sum(json_extract(data,'$.total')) AS total,avg(json_extract(data,'$.review.rating')) AS rating,
 count(json_extract(data,'$.review.rating')) AS ratings FROM sales GROUP BY date ORDER BY date`)
 const popular=await query(`SELECT json_extract(i.value,'$.name') AS name,sum(json_extract(i.value,'$.qty')) AS qty
 FROM sales,json_each(sales.data,'$.items') AS i GROUP BY name ORDER BY qty DESC,name LIMIT 5`)
 const reviews=await query(`SELECT json_extract(data,'$.review.rating') AS rating,json_extract(data,'$.review.comment') AS comment,
 json_extract(data,'$.review.time') AS time FROM sales WHERE json_extract(data,'$.review.rating') IS NOT NULL ORDER BY time DESC LIMIT 30`)
 return send({start,days,daily,popular,reviews})
}
export async function handle(req,db,publicDemo=false,key,accountId){
 const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
 try{
 const path=new URL(req.url).pathname
 if(path==='/api/owner/analytics')return await analytics(req,db,key,send)
 if(path==='/api/owner/orders')return await kitchen(req,db,key,send)
 if(path==='/api/owner/menu')return await ownerMenu(req,db,key,send)
 if(path==='/api/menu'&&req.method==='GET')return send((await catalog(db)).items)
 if(path==='/api/picks'&&req.method==='GET')return send(await insights(db))
 if(!['/api/orders','/api/reviews'].includes(path))return send({error:'Not found'},404)

 if(!accountId||!uuid.test(accountId))return send({error:'Please sign in to access orders.'},401)
 const owner='account:'+accountId
 if(path==='/api/reviews'){
  if(req.method!=='POST')return send({error:'Method not allowed.'},405)
  const {id,rating,comment}=await readBody(req)
  if(!Number.isSafeInteger(id)||!Number.isInteger(rating)||rating<1||rating>5||typeof comment!=='string'||comment.length>300)
   return send({error:'Choose 1–5 stars and use up to 300 characters.'},400)
  const review={rating,comment:comment.trim(),time:Date.now()}
  const saved=await db.prepare(`UPDATE orders SET data=json_set(data,'$.review',json(?))
   WHERE id=? AND owner=? AND json_extract(data,'$.status')='Completed'
   AND json_extract(data,'$.review') IS NULL RETURNING id`).bind(JSON.stringify(review),id,owner).first()
  return saved?send(review,201):send({error:'Only completed, unreviewed orders in your account can be rated.'},409)
 }
 if(req.method==='GET'){
 const rows=await db.prepare('SELECT id,data FROM orders WHERE owner=? ORDER BY id DESC LIMIT 100').bind(owner).all()
 return send(rows.results.map(row=>({id:row.id,...JSON.parse(row.data)})))
 }
 check(req.method==='POST'&&req.headers.get('content-type')==='application/json')
 const {items,name,mode,table,note,token,expectedTotal,currency}=await readBody(req)
 if(currency!=='INR')return send({error:'Refresh the INR menu to continue.'},409)
 check(typeof name==='string'&&name.trim()&&name.length<=50&&typeof note==='string'&&note.length<=200)
 check(mode==='Pickup'||mode==='Dine in'&&typeof table==='string'&&/^[1-9]\d?$/.test(table))
 check(typeof token==='string'&&uuid.test(token)&&Array.isArray(items)&&items.length&&items.length<=100)
 const prior=await db.prepare('SELECT id,data FROM orders WHERE token=? AND owner=?').bind(token,owner).first()
 if(prior){
 const order=JSON.parse(prior.data)
 check(items.length===order.items.length&&items.every((l,i)=>l.id===order.items[i].id&&l.qty===order.items[i].qty&&JSON.stringify(l.choices??{})===JSON.stringify(order.items[i].choices)))
 return send({id:prior.id,...order},201)
 }
 const state=await catalog(db)
 const stale=()=>send({error:'Menu updated. Review prices and availability in your cart.'},409)
 if(items.some(l=>state.items.find(p=>p.id===l.id)?.soldOut))return stale()
 const lines=items.map(l=>quote(l,state.items))
 const order={currency:'INR',items:lines,name:name.trim(),mode,table:mode==='Pickup'?'':table,note,total:lines.reduce((s,l)=>s+l.qty*l.price,0),time:Date.now()}

 order.status='Received'
 if(publicDemo){order.name='Guest';order.note=''}
 if(expectedTotal!==undefined&&order.total!==expectedTotal)return stale()
 await db.prepare('INSERT OR IGNORE INTO orders(owner,token,data) SELECT ?,?,? FROM cafe_menu WHERE id=1 AND revision=?').bind(owner,token,JSON.stringify(order),state.revision).run()
 const row=await db.prepare('SELECT id,data FROM orders WHERE token=? AND owner=?').bind(token,owner).first()
 if(!row)return stale()
 return send({id:row.id,...JSON.parse(row.data)},201)
 }catch{return send({error:'Could not process request. Check your details and try again.'},400)}
}
export default {async fetch(req,env){
 const path=new URL(req.url).pathname
 const auth=path.startsWith('/api/auth/')
 if(['/api/orders','/api/reviews','/api/picks','/api/owner/menu','/api/owner/orders','/api/owner/analytics'].includes(path)||(auth&&req.method!=='GET')){
 const key=req.headers.get('CF-Connecting-IP')||'unknown'
 const {success}=await env.ORDER_LIMIT.limit({key})
 if(!success)return Response.json({error:'Please try again in a minute.'},{status:429,headers:{'Cache-Control':'no-store'}})
 }
 let identity
 if(auth||path==='/api/orders'||path==='/api/reviews'){
  try{
   identity=await managed(req,env,readBody)
   if(identity instanceof Response)return identity
  }catch{
   return Response.json({error:'Account service unavailable. Try again later.'},{status:503,headers:{'Cache-Control':'no-store'}})
  }
 }
 const response=await handle(req,env.DB,true,env.CAFE_OWNER_KEY,identity?.id)
 response.headers.set('X-Public-Demo','1')
 return response
}}
