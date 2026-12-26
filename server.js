const http=require('node:http'), fs=require('node:fs'), {DatabaseSync}=require('node:sqlite')
const db=new DatabaseSync(process.env.DB || 'cafe.sqlite')
db.exec(fs.readFileSync(__dirname+'/schema.sql','utf8'))
db.exec(fs.readFileSync(__dirname+'/menu.sql','utf8'))
db.exec(fs.readFileSync(__dirname+'/accounts.sql','utf8'))
const {mobileChallenges,testProvider}=require('./mobile.cjs')
const simulated=process.env.TEST_MOBILE==='1' && process.env.DB===':memory:'
const authenticate=require('./accounts.cjs')(db,simulated?
 mobileChallenges(testProvider(code=>console.log('TEST_CODE '+code))):null)
const {handle,default:worker}=require('./api.mjs')
const local={prepare(sql){
 const statement=db.prepare(sql)
 return {bind(...args){return {
 run:()=>statement.run(...args),
 first:()=>statement.get(...args),
 all:()=>({results:statement.all(...args)})
 }}}
}}
const types={'html':'text/html; charset=utf-8',css:'text/css',js:'text/javascript',jpg:'image/jpeg',png:'image/png',webmanifest:'application/manifest+json'}
http.createServer(async(req,res)=>{
 const send=(data,status=200,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data))}
 try{
 const port=req.socket.localPort
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return send({error:'Unknown host'},403)
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 const path=req.url==='/'?'/index.html':req.url==='/owner'?'/owner.html':req.url
 if(req.method==='GET'&&/^\/[\w-]+\.(html|css|js|jpg|png|webmanifest)$/.test(path)){
 const file=__dirname+'/public'+path
 if(fs.existsSync(file)){res.setHeader('Content-Type',types[path.split('.')[1]]);return fs.createReadStream(file).pipe(res)}
 }

 const body=[]
 let bytes=0
 for await(const chunk of req){
 bytes+=chunk.length
 if(bytes>30000)return send({error:'Request too large'},413)
 body.push(chunk)
 }
 const payload=bytes?Buffer.concat(body):undefined
 const request=new Request('http://localhost'+path,{headers:req.headers,method:req.method,body:payload})
 const route=new URL(request.url).pathname
 if(route!==path&&route!=='/api/owner/analytics')return send({error:'Invalid path'},400)
 const account=process.env.TEST_WORKER==='1'?{}:await authenticate(req,payload,route,send)
 if(res.writableEnded)return
 const response=process.env.TEST_WORKER==='1'
 ? await worker.fetch(request,{DB:local,CAFE_OWNER_KEY:process.env.CAFE_OWNER_KEY,ORDER_LIMIT:{limit:async()=>({success:req.headers['x-test-limit']!=='deny'})}})
 : await handle(request,local,false,process.env.CAFE_OWNER_KEY,account.id)
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(await response.text())
 }catch{send({error:'Could not save order. Check your details and try again.'},400)}
}).listen(process.env.PORT||3000,'127.0.0.1',()=>console.log('Cafe running on http://127.0.0.1:'+(process.env.PORT||3000)))
