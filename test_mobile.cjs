// Test the actual account adapter with an isolated clock and no outbound transport.
const {DatabaseSync}=require('node:sqlite')
const {readFileSync}=require('node:fs')
const assert=require('node:assert/strict')
const {mobileChallenges,testProvider}=require('./mobile.cjs')
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('accounts.sql','utf8'))
let now=0,code
const simulator=mobileChallenges(testProvider(value=>{code=value}),()=>now)
const authenticate=require('./accounts.cjs')(db,simulator)
const headers={host:'localhost:3045',origin:'http://localhost:3045','content-type':'application/json','x-cafe-request':'account'}
async function post(action,fields){
 let result
 await authenticate({method:'POST',headers,socket:{remoteAddress:'127.0.0.1'}},JSON.stringify(fields),
   '/api/auth/mobile/'+action,(body,status)=>{result={body,status}})
 return result
}
const phone='+919000000000'
const start=intent=>post('start',{phone,intent})
const verify=(intent,challenge,value=code)=>post('verify',{intent,challenge,code:value})
async function run(){
 let challenge=(await start('login')).body.challenge
 assert.equal((await verify('login',challenge)).status,404)
 now+=60001
 challenge=(await start('signup')).body.challenge
 assert.equal((await start('signup')).status,429)
 assert.match((await verify('signup',challenge,code==='999999'?'000000':'999999')).body.error,/Incorrect OTP/)
 const id=(await verify('signup',challenge)).body.user.id
 assert.ok(id)
 assert.equal((await verify('signup',challenge)).status,401)
 now+=60001
 challenge=(await start('signup')).body.challenge
 assert.equal((await verify('signup',challenge)).status,409)
 now+=60001
 challenge=(await start('login')).body.challenge
 now+=300001
 assert.match((await verify('login',challenge)).body.error,/expired/)
 challenge=(await start('login')).body.challenge
 assert.equal((await verify('signup',challenge)).status,401)
 assert.equal((await verify('login',challenge)).body.user.id,id)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM customers').get().n,1)
 console.log('PASS test OTP registration, duplicate, cooldown, invalid, expiry, replay, intent and returning login')
}
run().finally(()=>db.close())
