// Local Node adapter. The Worker must not import the Node password verifier.
const {randomBytes,randomUUID,createHash,timingSafeEqual,scrypt}=require('node:crypto')
const derive=require('node:util').promisify(scrypt)
const ttl=8*60*60
const sha=value=>createHash('sha256').update(value).digest('hex')
const cookieName='cafe_local_session'
const cookie=(value,age)=>cookieName+'='+value+'; Max-Age='+age+'; Path=/; HttpOnly; SameSite=Strict'
const fail={error:'Incorrect email or password.'}
const invalid={error:'Your session changed. Please sign in again.'}

module.exports=function accounts(db,mobile){
 const lookup=db.prepare('SELECT c.id,c.username FROM customer_sessions s JOIN customers c ON s.customer=c.id WHERE s.digest=? AND s.expires>?')
 const revoke=db.prepare('DELETE FROM customer_sessions WHERE digest=?')
 const prune=db.prepare('DELETE FROM customer_sessions WHERE expires<=?')
 const attempts=new Map(),resets=new Map()
 const label=value=>value.split(':')[0]
 let active=0
 function issue(id,identifier,digest,send,status=200){
  const token=randomBytes(32).toString('hex')
  const now=Date.now()
  db.exec('BEGIN IMMEDIATE')
  try{
   prune.run(now)
   if(digest)revoke.run(digest)
   db.prepare('INSERT INTO customer_sessions(digest,customer,expires) VALUES(?,?,?)').run(sha(token),id,now+ttl*1000)
   db.exec('COMMIT')
  }catch(error){db.exec('ROLLBACK');throw error}
  return send({user:{id,label:label(identifier)}},status,{'Set-Cookie':cookie(token,ttl)})
 }
 function limited(key,max){
  const now=Date.now()
  for(const [name,bucket] of attempts)if(bucket.until<=now)attempts.delete(name)
  if(!attempts.has(key))attempts.set(key,{until:now+60000,count:0})
  return ++attempts.get(key).count>max
 }
 return async function authenticate(req,body,path,send){
  const {headers}=req
  const raw=(headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(cookieName+'='))
  const digest=raw?sha(raw.slice(cookieName.length+1)):null
  const user=digest?lookup.get(digest,Date.now()):null
  const expected=headers['x-cafe-account']
  const auth=path.startsWith('/api/auth/')
  if(!auth&&path!=='/api/orders'&&path!=='/api/reviews')return {}
  if(headers['sec-fetch-site'] && !['same-origin','none'].includes(headers['sec-fetch-site']))
    return send({error:'Cross-site request denied.'},403)
  if(headers.origin && headers.origin!=='http://'+headers.host)
    return send({error:'Unexpected origin.'},403)

  if(path==='/api/auth/session' && req.method==='GET'){
   if(user){user.label=label(user.username);delete user.username}
   return send({user:user||null,mobileTest:!!mobile},200,raw&&!user?{'Set-Cookie':cookie('',0)}:{})
  }
  if(!auth){
   // A guest identifier can never select an account. Reject stale tabs, even
   // if the browser has acquired another user's cookie in the meantime.
   if(!user||expected!==user.id)
     return send(invalid,401)
   if(user && (expected!==user.id || (req.method==='POST' && !headers.origin)))
     return send(invalid,401)
   return {id:user?.id}
  }
  if(req.method!=='POST'||!headers.origin||headers['content-type']!=='application/json'||
     headers['x-cafe-request']!=='account')return send({error:'Invalid account request.'},403)
  if(path==='/api/auth/logout'){
   if(user&&expected!==user.id)return send(invalid,401)
   if(digest)revoke.run(digest)
   return send({user:null},200,{'Set-Cookie':cookie('',0)})
  }
  if(user)return send({error:'Sign out before switching accounts.'},409)
  const input=JSON.parse(body)
  if(mobile&&['/api/auth/mobile/start','/api/auth/mobile/verify'].includes(path)){
   if(limited('mobile:'+req.socket.remoteAddress,20))return send({error:'Try again in one minute.'},429)
   const signup=input.intent==='signup'
   if(!signup&&input.intent!=='login')return send({error:'Choose sign in or create account.'},400)
   const proof=await mobile(path,input,send)
   if(!proof)return
   let link=db.prepare('SELECT customer FROM mobile_customers WHERE subject=?').get(proof.subject)
   if(link&&signup)return send({error:'This number is already registered. Sign in instead.'},409)
   if(!link&&!signup)return send({error:'No account for this number. Create an account first.'},404)
   if(!link){
    const id=randomUUID()
    db.exec('BEGIN IMMEDIATE')
    try{
     db.prepare('INSERT INTO customers VALUES(?,?,?,?,?)').run(id,proof.label+':'+id,'','',Date.now())
     db.prepare('INSERT INTO mobile_customers VALUES(?,?)').run(proof.subject,id)
     db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
    link={customer:id}
   }
   return issue(link.customer,proof.label,digest,send)
  }
  const signup=path==='/api/auth/signup',reset=path==='/api/auth/reset'
  const email=typeof input?.email==='string'?input.email.trim().toLowerCase():''
  if(!signup&&!reset&&!['/api/auth/login','/api/auth/recover'].includes(path))return send({error:'Not found'},404)
  if(!reset&&(!/^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(email)||email.length>254))return send({error:'Enter a valid email address.'},400)
  if(active>=2||limited('ip:'+req.socket.remoteAddress,30)||limited('email:'+email,8))
    return send({error:'Too many attempts. Try again in a minute.'},429)
  const account=reset?null:db.prepare('SELECT * FROM customers WHERE username=?').get(email)
  if(path==='/api/auth/recover'){
   if(account){
    const token=randomBytes(32).toString('hex')
    resets.set(account.id,{hash:sha(token),expires:Date.now()+900000})
    console.log('LOCAL_RESET http://'+headers.host+'/#reset='+token)
   }
   return send({accepted:true})
  }
  const password=input?.password
  if(typeof password!=='string'||[...password].length<8||[...password].length>128||!password.trim())
    return send({error:'Use a password with 8–128 characters.'},400)
  const salt=signup||!account?randomBytes(16).toString('hex'):account.salt
  let hash
  active++
  try{
   hash=await derive(password,Buffer.from(salt,'hex'),64,{N:131072,r:8,p:1,maxmem:160*1024*1024})
  }finally{active--}
  if(reset){
   const key=sha(String(input.token))
   const match=[...resets].find(([,entry])=>entry.hash===key&&entry.expires>Date.now())
   if(!match)return send({error:'This reset link is invalid or expired.'},400)
   const [id]=match
   resets.delete(id)
   db.exec('BEGIN IMMEDIATE')
   try{
    db.prepare('UPDATE customers SET salt=?,password_hash=? WHERE id=?').run(salt,hash.toString('hex'),id)
    db.prepare('DELETE FROM customer_sessions WHERE customer=?').run(id)
    db.exec('COMMIT')
   }catch(error){db.exec('ROLLBACK');throw error}
   return send({reset:true})
  }
  if(!signup&&(!account||!timingSafeEqual(hash,Buffer.from(account.password_hash,'hex'))))
    return send(fail,401)
  if(signup){
   const id=randomUUID()
   const created=db.prepare('INSERT OR IGNORE INTO customers(id,username,salt,password_hash,created) VALUES(?,?,?,?,?)')
     .run(id,email,salt,hash.toString('hex'),Date.now())
   if(!created.changes)return send({error:'This email is already registered. Sign in or reset your password.'},409)
   return issue(id,email,digest,send,201)
  }
  return issue(account.id,account.username,digest,send)
 }
}
