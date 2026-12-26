// Disabled unless an exact HTTPS origin and a Firebase Web API key are supplied.
// Credentials go only to the fixed Identity Toolkit host. Never log request data.
const cookieName='__Host-cafe'
const cookie=(token,ttl)=>cookieName+'='+token+'; Max-Age='+ttl+'; Path=/; Secure; HttpOnly; SameSite=Strict'
const reply=(body,status=200,extra={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...extra}})
const denied=()=>reply({error:'Sign in to continue.'},401)
const invalid=()=>reply({error:'Incorrect email or password.'},401)
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),n=>n.toString(16).padStart(2,'0')).join('')
const sameUser=(record,profile)=>!!profile && !profile.disabled &&
 profile.localId===record.uid && profile.email?.toLowerCase()===record.email

export function firebaseClient(key,transport=fetch){
 return async (method,body)=>{
  // Do not follow redirects with credentials. Treat all 3xx responses as failures.
  const response=await transport('https://identitytoolkit.googleapis.com/v1/accounts:'+method+'?key='+encodeURIComponent(key),{
   method:'POST',redirect:'manual',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  })
  if(response.status===400){
   const error=(await response.json().catch(()=>null))?.error?.message||''
   if(method==='signUp'&&error==='EMAIL_EXISTS')return {duplicate:true}
   return null
  }
  if(!response.ok)throw Error('Authentication unavailable')
  return response.json()
 }
}

export async function managed(req,env,readBody,call=firebaseClient(env.FIREBASE_WEB_KEY)){
 const url=new URL(req.url),path=url.pathname,db=env.DB,h=req.headers
 if(!env.FIREBASE_WEB_KEY||!env.CAFE_ORIGIN||url.origin!==env.CAFE_ORIGIN||url.protocol!=='https:')
  return path==='/api/auth/session'?reply({user:null,unavailable:true}):denied()
 if((h.has('sec-fetch-site')&&h.get('sec-fetch-site')!=='same-origin')||
    (req.method!=='GET'&&h.get('origin')!==url.origin))return reply({error:'Invalid origin.'},403)
 const token=(h.get('cookie')||'').split(/;\s*/).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1)
 const key=token?await digest(token):null
 const now=Date.now()
 const session=key?await db.prepare('SELECT i.*,s.issued FROM cafe_logins s JOIN cafe_identities i ON i.id=s.account WHERE s.digest=? AND s.expires>?').bind(key,now).first():null
 const revoke=async()=>{if(key)await db.prepare('DELETE FROM cafe_logins WHERE digest=?').bind(key).run()}
 const profile=async idToken=>(await call('lookup',{idToken}))?.users?.[0]
 if(path==='/api/orders'||path==='/api/reviews'||(path==='/api/auth/session'&&req.method==='GET')){
  let user=null
  if(session){
   // Online verification through the provider, never decode untrusted client claims.
   const info=await profile(token)
   if(sameUser(session,info)&&Number(info.validSince||0)*1000<=session.issued&&Number(info.passwordUpdatedAt||0)<=session.issued){
    user={id:session.id,label:session.email}
   }else await revoke()
  }
  if(path==='/api/orders'||path==='/api/reviews')return user&&user.id===h.get('x-cafe-account')?user:denied()
  return reply({user,managed:true},200,token&&!user?{'Set-Cookie':cookie('',0)}:{})
 }
 if(req.method!=='POST'||h.get('x-cafe-request')!=='account')return denied()
 if(path==='/api/auth/logout'){
  if(session&&session.id!==h.get('x-cafe-account'))return denied()
  await revoke()
  return reply({user:null},200,{'Set-Cookie':cookie('',0)})
 }
 if(session)return reply({error:'Sign out first.'},409)
 const input=await readBody(req)
 const email=typeof input.email==='string'?input.email.trim().toLowerCase():''
 const password=input.password
 const emailOK=email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
 if(path==='/api/auth/recover'){
  if(emailOK){
   const known=await db.prepare('SELECT uid FROM cafe_identities WHERE email=? AND uid IS NOT NULL').bind(email).first()
   if(known)await call('sendOobCode',{requestType:'PASSWORD_RESET',email})
  }
  return reply({accepted:true})
 }
 if(!['/api/auth/login','/api/auth/signup'].includes(path))return reply({error:'Not found.'},404)
 if(!emailOK)return reply({error:'Enter a valid email address.'},400)
 if(typeof password!=='string'||[...password].length<8||[...password].length>128||!password.trim())
  return reply({error:'Use a password with 8–128 characters.'},400)
 const signup=path==='/api/auth/signup'
 let record,result
 if(signup){
  const id=crypto.randomUUID()
  const duplicate=()=>reply({error:'This email is already registered. Sign in or reset your password.'},409)
  await db.prepare('DELETE FROM cafe_identities WHERE uid IS NULL AND reserved<?').bind(now-60000).run()
  // Preserve old identifiers and the NOT NULL legacy column without asking for a handle.
  const reserved=await db.prepare('INSERT OR IGNORE INTO cafe_identities(id,username,email,reserved) VALUES(?,?,?,?) RETURNING id').bind(id,id,email,now).first()
  if(!reserved)return duplicate()
  try{
   result=await call('signUp',{email,password,returnSecureToken:true})
  }finally{
   if(!result?.localId||!result.idToken)
    await db.prepare('DELETE FROM cafe_identities WHERE id=? AND uid IS NULL').bind(id).run()
  }
  if(result?.duplicate)return duplicate()
  if(!result?.localId||!result.idToken)return reply({error:'Could not register. Check the email and password or try signing in.'},400)
  record=await db.prepare('UPDATE cafe_identities SET uid=? WHERE id=? AND uid IS NULL RETURNING id,uid,email').bind(result.localId,id).first()
  if(!record)return duplicate()
 }else{
  record=await db.prepare('SELECT id,uid,email FROM cafe_identities WHERE email=? AND uid IS NOT NULL').bind(email).first()
  if(!record)return invalid()
  result=await call('signInWithPassword',{email,password,returnSecureToken:true})
 }
 if(!result?.idToken||result.localId!==record.uid||!sameUser(record,await profile(result.idToken)))return invalid()
 const lifetime=Math.min(3300,Number(result.expiresIn)-30)
 if(!Number.isInteger(lifetime)||lifetime<=0)return invalid()
 await db.prepare('DELETE FROM cafe_logins WHERE expires<=?').bind(now).run()
 await db.prepare('INSERT INTO cafe_logins(digest,account,issued,expires) VALUES(?,?,?,?)')
  .bind(await digest(result.idToken),record.id,now,now+lifetime*1000).run()
 return reply({user:{id:record.id,label:record.email}},signup?201:200,{'Set-Cookie':cookie(result.idToken,lifetime)})
}
