// Never store credentials, orders, menu prices, or owner pages in Cache Storage.
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.mode!=='navigate'||req.method!=='GET'||url.origin!==location.origin||url.pathname!=='/')return
 event.respondWith(fetch(req).catch(()=>new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><main><h1>Brew &amp; Co.</h1><p>You are offline. Reconnect before ordering.</p><a href="/">Retry</a></main>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})))
})
