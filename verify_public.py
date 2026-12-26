"""Public smoke test. Only GET requests are permitted. No checkout submission."""
from playwright.sync_api import sync_playwright
import sys
updated='--inr' in sys.argv
url='https://cafe.example.invalid'
with sync_playwright() as p:
 browser=p.chromium.launch(channel='chrome')
 for w in [1360,390]:
  page=browser.new_page(viewport={'width':w,'height':800},is_mobile=w==390,has_touch=w==390)
  page.set_default_timeout(9000)
  blocked=[]
  errors=[]
  def guard(route):
   if route.request.method!='GET' or not route.request.url.startswith(url+'/'):
    blocked.append(route.request.method)
    route.abort()
   else:route.continue_()
  page.route('**/*',guard)
  page.on('pageerror',lambda e:errors.append(str(e)))
  response=page.goto(url)
  print(w,response.status,page.title(),flush=True)
  assert response.status==200
  assert response.url.startswith(url+'/')
  menu=page.request.get(url+'/api/menu',max_redirects=0)
  print('menu',menu.status,menu.headers.get('x-public-demo'),flush=True)
  assert menu.status==200 and menu.headers.get('x-public-demo')=='1' and len(menu.json())==29
  if updated:
   page.click('#theme')
   assert page.locator('html').get_attribute('data-theme')=='dark'
   page.mouse.move(0,0)
   page.wait_for_selector('#hero [data-action="slide:1"].current')
   assert 'Burger' in page.inner_text('.panel:not([inert]) h1')
   page.click('[data-action=rotation]')
   page.click('[data-action="slide:0"]')
   assert page.request.get(url+'/api/picks').status==200
   assert all(item.get('currency')=='INR' for item in menu.json())
   assert page.request.get(url+'/api/orders',max_redirects=0).status==401
   assert page.request.get(url+'/api/owner/menu',max_redirects=0).status==401
  page.wait_for_selector('.card')
  page.wait_for_load_state('networkidle')
  assert page.locator('.card').count()==29
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && [...document.images].every(i=>i.naturalWidth)')
  def click(a):page.locator('[data-action="'+a+'"]:visible').first.click()
  for name,num in [('Hot Coffee',10),('Cold Coffee',3),('Tea',2),('Bakery',2),('Food',3),('Burgers',9)]:
   click('filter:'+name)
   assert page.locator('.card').count()==num
  click('fav:15')
  click('Favorites')
  assert page.locator('.card').count()==1
  click('Menu')
  page.fill('input','double smash')
  assert page.locator('.card').count()==1
  click('item:15')
  click('choice:Extras:Avocado')
  click('add')
  click('cart')
  assert ('₹379' if updated else '$13.45') in page.inner_text('dialog')
  click('up:0')
  assert ('₹758' if updated else '$26.90') in page.inner_text('dialog')
  click('checkout')
  if updated:
   page.wait_for_selector('dialog [name=email]')
   def check_auth():
    assert page.locator('dialog input[type=password]').first.get_attribute('minlength')=='8'
    assert not page.locator('dialog input[type=tel], dialog [name=username]').count()
    assert 'OTP' not in page.inner_text('dialog')
   check_auth()
   page.locator('dialog [data-action=recover]').click()
   page.wait_for_selector('dialog input[type=email]')
   page.locator('dialog [data-action=account]').click()
   click('signup')
   page.wait_for_selector('dialog input[type=email]')
   check_auth()
   click('close')
   click('cart')
   click('remove:0')
   click('close')
   click('Orders')
   page.wait_for_selector('dialog [name=email]')
   assert not blocked and not errors,(blocked,errors)
   print(w,'INR, protected checkout and owner API passed, GET only',flush=True)
   continue
  assert page.is_visible('form') and not page.is_visible('[name=customer]')
  click('Dine in')
  assert page.is_visible('[name=table]')
  page.locator('dialog [data-action=cart]').click()
  click('remove:0')
  assert 'empty' in page.inner_text('dialog')
  click('close')
  with page.expect_response(url+'/api/orders') as history:
   click('Orders')
  assert history.value.status==200 and history.value.json()==[]
  page.wait_for_selector('.history .empty')
  assert not blocked and not errors,(blocked,errors)
  print(w,'passed, no POSTs',flush=True)
 browser.close()
