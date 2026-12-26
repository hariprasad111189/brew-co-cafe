// No network transport. This exercises the Worker entry point against local SQLite.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from './api.mjs'

const sql=new DatabaseSync(':memory:')
for(const name of ['schema','menu','firebase'])sql.exec(readFileSync(name+'.sql','utf8'))
const DB={prepare(query){
 const stmt=sql.prepare(query)
 return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>stmt.run(...args),all:()=>({results:stmt.all(...args)})})}
}}
const origin='https://cafe.invalid'
const env={DB,CAFE_ORIGIN:origin,FIREBASE_WEB_KEY:'MOCK_ONLY',ORDER_LIMIT:{limit:async()=>({success:true})}}
const profiles=new Map(),messages=[]
let lookupMismatch=false
globalThis.fetch=async(url,init)=>{
 assert.equal(init.redirect,'manual')
 assert.equal(new URL(url).hostname,'identitytoolkit.googleapis.com')
 const method=new URL(url).pathname.split(':')[1],input=JSON.parse(init.body)
 const reply=Response.json
 const denied=()=>reply({error:{}},{status:400})
 const profile=profiles.get(input.email)
 switch(method){
  case 'signUp':{
   if(input.email==='offline@example.invalid')throw new TypeError('provider offline')
   if(profile)return denied()
   const data={localId:crypto.randomUUID(),email:input.email,idToken:crypto.randomUUID(),emailVerified:false,expiresIn:'3600'}
   profiles.set(input.email,data)
   return reply(data)
  }
  case 'signInWithPassword':
   return profile&&input.password===password?reply({...profile,idToken:profile.idToken=crypto.randomUUID()}):denied()
  case 'lookup':{
   const user=[...profiles.values()].find(x=>x.idToken===input.idToken)
   return user?reply({users:[lookupMismatch?{...user,localId:'other'}:user]}):denied()
  }
  case 'sendOobCode':messages.push(input.requestType);return reply({ok:true})
  default:throw Error('No network allowed')
 }
}
const password=crypto.randomUUID().slice(0,8)
async function request(path,data,session={},extra={}){
 const headers={'Content-Type':'application/json','X-Cafe-Request':'account','X-Cafe-Account':session.id||'guest',Origin:origin,...extra}
 if(session.cookie)headers.Cookie=session.cookie
 const response=await worker.fetch(new Request(origin+'/api/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined}),env)
 return {status:response.status,data:await response.json(),cookie:response.headers.get('Set-Cookie')}
}
const order=()=>({token:crypto.randomUUID(),name:'Sample',mode:'Pickup',note:'Private',currency:'INR',items:[{id:2,qty:1,choices:{}}]})
assert.equal((await request('orders',order())).status,401)
assert.equal((await request('auth/login',{},{},{Origin:'https://other.invalid'})).status,403)
assert.equal((await request('auth/signup',{email:'offline@example.invalid',password})).status,503)
assert.equal((await request('auth/signup',{email:'test@example.invalid',password:'1234567'})).status,400)
assert.equal((await request('auth/mobile/start',{intent:'signup',phone:'+919000000000'})).status,404)
assert.equal((await request('auth/session')).data.mobileTest,undefined)
assert.equal(sql.prepare("SELECT count(*) AS n FROM cafe_identities WHERE uid IS NULL").get().n,0)
sql.prepare('INSERT INTO cafe_identities(id,username,email,reserved) VALUES(?,?,?,?)').run(crypto.randomUUID(),'user_one','user_one@example.invalid',Date.now()-90000)
const users=[]
for(const email of ['user_one@example.invalid','user_two@example.invalid']){
 const credentials={email,password}
 const signup=await request('auth/signup',credentials)
 assert.equal(signup.status,201)
 const initial={id:signup.data.user.id,cookie:signup.cookie.split(';')[0]}
 assert.equal((await request('auth/session',null,initial)).data.user.label,email)
 assert.equal((await request('auth/logout',{},initial)).status,200)
 assert.equal((await request('auth/signup',{...credentials,email:email.toUpperCase()})).status,409)
 assert.equal((await request('auth/login',{email,password:'incorrect'})).status,401)
 lookupMismatch=true
 assert.equal((await request('auth/login',credentials)).status,401)
 lookupMismatch=false
 const result=await request('auth/login',{email:email.toUpperCase(),password})
 assert.equal(result.status,200)
 assert.match(result.cookie,/Secure; HttpOnly; SameSite=Strict/)
 assert.deepEqual(Object.keys(result.data.user).sort(),['id','label'])
 const session={id:result.data.user.id,cookie:result.cookie.split(';')[0]}
 users.push(session)
 assert.equal((await request('auth/session',null,session)).data.user.label,email)
 assert.deepEqual((await request('orders',null,session)).data,[])
 const placed=await request('orders',order(),session)
 assert.equal(placed.data.total,12900)
 assert.equal(placed.data.note,'')
 assert.equal((await request('owner/menu',null,session)).status,401)
}
const [a,b]=users
const review={id:(await request('orders',null,a)).data[0].id,rating:5,comment:'Great'}
assert.equal((await request('reviews',review)).status,401)
assert.equal((await request('reviews',review,{...a,id:b.id})).status,401)
assert.equal((await request('reviews',review,a)).status,409)
sql.prepare("UPDATE orders SET data=json_set(data,'$.status','Completed') WHERE id=?").run(review.id)
assert.equal((await request('reviews',review,b)).status,409)
assert.equal((await request('reviews',review,a)).status,201)
assert.equal((await request('reviews',review,a)).status,409)
assert.equal((await request('orders',null,{...a,id:b.id})).status,401)
assert.equal((await request('orders',null,{...a,cookie:a.cookie+'fake'})).status,401)
assert.notEqual((await request('orders',null,a)).data[0].id,(await request('orders',null,b)).data[0].id)
for(const email of ['user_one@example.invalid','unknown@example.invalid'])
 assert.deepEqual((await request('auth/recover',{email})).data,{accepted:true})
assert.deepEqual(messages,['PASSWORD_RESET'])
const legacyId=crypto.randomUUID(), legacyEmail='old@example.invalid'
profiles.set(legacyEmail,{email:legacyEmail,localId:'old-uid',emailVerified:true,expiresIn:'3600'})
sql.prepare('INSERT INTO cafe_identities VALUES(?,?,?,?,?)').run(legacyId,'old_handle',legacyEmail,'old-uid',Date.now())
sql.prepare('INSERT INTO orders(owner,token,data) VALUES(?,?,?)').run('account:'+legacyId,crypto.randomUUID(),'{"total":425}')
const legacy=await request('auth/login',{email:legacyEmail,password})
assert.equal(legacy.data.user.id,legacyId)
assert.equal((await request('orders',null,{id:legacyId,cookie:legacy.cookie.split(';')[0]})).data[0].total,425)
profiles.get('user_one@example.invalid').passwordUpdatedAt=Date.now()+5000
assert.equal((await request('orders',null,a)).status,401)
assert.equal((await request('auth/logout',{},b)).status,200)
assert.equal((await request('orders',null,b)).status,401)
console.log('PASS Worker mock: email signup, auto-login, legacy history, UID checks, isolation, reset only, revocation, logout')
sql.close()
