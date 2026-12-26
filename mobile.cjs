// Provider boundary. Hosts must enforce their own quota before provider.start.
// A successful check must be bound to the original challenge, never a client ID.
const {randomBytes,randomInt,timingSafeEqual}=require('node:crypto')
function mobileChallenges(provider,clock=Date.now){
 const pending=new Map(), cooldown=new Map()
 return async function verify(path,input,send){
  const now=clock()
  for(const [number,until] of cooldown)if(until<=now)cooldown.delete(number)
  if(path==='/api/auth/mobile/start'){
   for(const [id,entry] of pending)if(entry.expires<=now)pending.delete(id)
   const phone=input?.phone
   if(typeof phone!=='string'||!/^\+91[6-9]\d{9}$/.test(phone))return send({error:'Enter a valid Indian mobile number.'},400)
   if(cooldown.has(phone))return send({error:'Wait one minute before requesting another code.'},429)
   cooldown.set(phone,now+60000)
   for(const [id,entry] of pending)if(entry.phone===phone)pending.delete(id)
   const request=await provider.start(phone)
   const challenge=randomBytes(32).toString('hex')
   pending.set(challenge,{phone,request,intent:input.intent,expires:now+300000,tries:0})
   return send({challenge},200)
  }
  const invalid=()=>send({error:'Incorrect OTP. Check the six digits and try again.'},401)
  const entry=pending.get(input?.challenge)
  if(!entry||entry.intent!==input.intent||entry.expires<=now)
   return send({error:'This OTP has expired or was used. Request a new code.'},401)
  if(entry.tries>=5)return send({error:'Too many attempts. Request a new OTP.'},429)
  entry.tries++
  if(typeof input.code!=='string'||!/^\d{6}$/.test(input.code))return invalid()
  const proof=await provider.verify(entry.request,input.code)
  if(!proof?.verified||!proof.subject||entry.expires<=clock()||
     !pending.delete(input.challenge))return invalid()
  return {subject:proof.subject,label:'Mobile ••'+entry.phone.slice(-2)}
 }
}

// Synthetic transport for isolated tests. No network, SMS, fixed codes or API keys.
function testProvider(deliver){
 return {
  async start(phone){
   const code=String(randomInt(0,1000000)).padStart(6,'0')
   deliver(code)
   return {code,phone}
  },
  async verify(request,code){
   return {verified:timingSafeEqual(Buffer.from(code),Buffer.from(request.code)),subject:'test:'+request.phone}
  }
 }
}
module.exports={mobileChallenges,testProvider}
