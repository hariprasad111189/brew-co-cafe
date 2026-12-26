import secrets
from playwright.sync_api import sync_playwright
import os, subprocess, time, tempfile
tmp=tempfile.TemporaryDirectory()
def start(worker='0'):
 proc=subprocess.Popen(['node','server.js'],env=dict(os.environ,PORT='3034',DB=os.path.join(tmp.name,'test.sqlite'),TEST_WORKER=worker))
 time.sleep(.6)
 assert proc.poll() is None
 return proc
server=start()
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(channel='chrome')
  for w in (1360,390):
   page=browser.new_page(viewport={'width':w,'height':740},has_touch=w<500,is_mobile=w<500)
   page.set_default_timeout(7000)
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto('http://127.0.0.1:3034')
   page.wait_for_selector('.card')
   page.wait_for_timeout(550)
   page.screenshot(path=os.path.join(tmp.name,str(w)+'.png'))
   def click(a):page.locator('[data-action="'+a+'"]:visible').first.click()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && [...document.images].every(i=>i.naturalWidth)')
   click('theme')
   assert page.locator('html').get_attribute('data-theme')=='dark'
   click('slide:1')
   assert 'Burger' in page.inner_text('#hero')
   click('slide:0')
   click('fav:0')
   click('Favorites')
   assert page.locator('.card').count()==1
   click('fav:0')
   assert 'No favorites' in page.inner_text('#grid')
   click('Menu')
   page.fill('input','unknown-drink')
   assert 'No matches' in page.inner_text('#grid')
   page.locator('.empty button').click()
   for c in ['Tea','Food','Bakery','Cold Coffee','Hot Coffee','Burgers']:click('filter:'+c)
   assert page.locator('.card').count()==9
   click('item:15')
   click('choice:Extras:Avocado')
   click('add')
   if w==390:page.click('#floatCart')
   else:click('cart')
   page.locator('.pair').first.click()
   page.click('dialog .close')
   assert '₹379' in page.inner_text('dialog')
   click('remove:0')
   click('close')
   click('filter:All')
   assert page.locator('.card').count()==29
   page.fill('input','vanilla')
   assert page.locator('.card').count()==1
   click('item:12')
   click('choice:Size:Large')
   click('choice:Milk:Oat')
   click('up:draft')
   click('add')
   page.reload()
   page.wait_for_selector('.card')
   click('cart')
   assert '₹548' in page.inner_text('dialog')
   click('edit:0')
   click('down:draft')
   click('add')
   click('up:0')
   click('down:0')
   click('checkout')
   click('signup')
   page.fill('[name=email]',f'local_{w}@example.invalid')
   page.fill('[name=password]',secrets.token_hex(8))
   page.click('form .primary')
   page.wait_for_selector('text=Place order')
   assert '₹274' in page.inner_text('dialog')
   click('Dine in')
   page.click('form .primary')
   assert page.locator('form:invalid').count()==1
   page.fill('[name=table]','8')
   page.fill('[name=customer]','Alex')
   page.fill('[name=note]','Easy ice')
   page.click('form .primary')
   page.wait_for_selector('text=confirmed')
   assert page.locator('.confetti').count()>0
   click('close')
   page.click('#account')
   page.fill('[name=nickname]','Alex')
   page.click('.profile form button')
   assert 'Alex' in page.inner_text('#hello')
   click('Orders')
   page.wait_for_selector('.history article button')
   assert '₹274' in page.inner_text('#grid')
   page.click('.history article button')
   click('remove:0')
   click('close')
   click('Menu')
   click('item:1')
   click('add')
   click('cart')
   click('checkout')
   page.fill('[name=customer]','Sam')
   page.route('**/api/orders',lambda route:route.abort(),times=1)
   page.click('form .primary')
   page.wait_for_selector('[role=alert]')
   assert page.is_enabled('form .primary')
   page.click('form .primary')
   page.wait_for_selector('text=confirmed')
   assert not errors,errors
   print(w,'passed')
  import uuid
  base='http://127.0.0.1:3034'
  headers={'Origin':base,'X-Cafe-Account':page.request.get(base+'/api/auth/session').json()['user']['id']}
  payload=dict(currency='INR',name='Test',note='',mode='Pickup',token=str(uuid.uuid4()),items=[dict(id=2,qty=1,price=1)])
  def post():
   return page.request.post('http://127.0.0.1:3034/api/orders',headers=headers,data=payload)
  for m in page.request.get('http://127.0.0.1:3034/api/menu').json():
   choices={key:list(values)[-1] for key,values in m['options'].items()}
   payload.update(token=str(uuid.uuid4()),items=[dict(id=m['id'],qty=2,choices=choices)])
   assert post().json()['total']==2*(m['price']+sum(m['options'][k][v] for k,v in choices.items()))
  payload.update(token=str(uuid.uuid4()),items=[dict(id=2,qty=1,price=1)])
  first=post().json()
  assert first['total']==12900 and first['currency']=='INR' and first==post().json()
  server.terminate()
  server.wait()
  server=start()
  def history(owner):
   return page.request.get('http://127.0.0.1:3034/api/orders',headers=owner).json()
  assert history(headers)[0]==first
  assert page.request.get(base+'/api/orders',headers={'X-Customer':str(uuid.uuid4())}).status==401
  payload['items'][0]['qty']=-1
  assert post().status==400
  payload['items']=[dict(id=0,qty=1,choices={'Milk':'Invalid','Size':'Large'})]
  assert post().status==400
  server.terminate()
  server.wait()
  server=start('1')
  payload.update(token=str(uuid.uuid4()),name='Private Name',note='Private Note',items=[dict(id=15,qty=1,choices={'Extras':'Cheese'})])
  assert post().status==401
  endpoint='http://127.0.0.1:3034/api/orders'
  assert page.request.get(endpoint).status==401
  assert page.request.get(endpoint,headers={'x-test-limit':'deny'}).status==429
  page.reload()
  page.wait_for_selector('.card')
  page.locator('#hero .panel:not([inert]) .primary').tap()
  click('add')
  click('cart')
  click('checkout')
  page.wait_for_selector('text=Sign-in unavailable')
  print('Worker closed to guests, persistence and INR API checks passed')
  browser.close()
finally:
 server.terminate()
 server.wait()
 tmp.cleanup()
