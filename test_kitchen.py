from test_accounts import cafe
from playwright.sync_api import sync_playwright
import tempfile,secrets,os,uuid
key=secrets.token_urlsafe(32)
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
 db=os.path.join(tmp,'kitchen.sqlite')
 with cafe(3046,db,owner=key) as (url,proc):
  b=p.chromium.launch(channel='chrome')
  staff=b.new_page(viewport=dict(width=390,height=820))
  staff.set_default_timeout(16500)
  staff.goto(url+'/owner#kitchen')
  assert staff.inner_text('#unlock h1')=='Kitchen'
  assert not staff.is_visible('#kitchen')
  staff.fill('#key',key)
  staff.click('#unlock button')
  staff.wait_for_selector('#tickets .empty')
  staff.click('#menuTab')
  staff.wait_for_selector('.product')
  staff.click('#kitchenTab')
  path=url+'/api/owner/orders'
  h={'Authorization':'Bearer '+key}
  t=b.new_page()
  t.set_default_timeout(16500)
  t.goto(url)
  t.click('#account')
  t.click('[data-action=signup]')
  t.fill('[name=email]','test@example.invalid')
  t.fill('[name=password]',secrets.token_hex(10))
  t.click('dialog form button')
  t.wait_for_selector('[aria-label^="Account for"]')
  uid=t.request.get(url+'/api/auth/session').json()['user']['id']
  def order():
   return t.request.post(url+'/api/orders',headers={'Origin':url,'X-Cafe-Account':uid},data=dict(items=[dict(id=2,qty=1)],currency='INR',name='Test',note='No butter',mode='Pickup',token=str(uuid.uuid4()))).json()['id']
  i=order()
  t.click('nav [data-action=Orders]')
  t.wait_for_selector('[data-status=Received]')
  staff.wait_for_selector('.Received')
  assert 'No butter' in staff.inner_text('#tickets')
  assert staff.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert t.request.get(path).status==401
  def change(id,old,new,headers=h):
   return staff.request.put(path,headers=headers,data={'id':id,'from':old,'to':new}).status
  assert change(i,'Received','Preparing',{})==401
  assert change(i,'Received','Completed')==400
  staff.click('#tickets .primary')
  staff.wait_for_selector('.Preparing')
  assert change(i,'Received','Rejected')==409
  staff.click('#tickets .primary')
  t.wait_for_selector('[data-status=Ready]')
  staff.on('dialog',lambda d:d.accept())
  staff.click('#tickets .primary')
  staff.wait_for_selector('#tickets .empty')
  staff.select_option('#queue','Closed')
  staff.wait_for_selector('.Completed')
  assert change(i,'Completed','Ready')==400
  assert change(order(),'Received','Rejected')==200
  j=order()
  assert change(j,'Received','Preparing')==200
  assert change(j,'Preparing','Cancelled')==200
  staff.click('#lock')
  assert not staff.inner_text('#tickets')
  b.close()
 with cafe(3046,db,owner=key) as (url,proc):
  result=p.request.new_context().get(url+'/api/owner/orders',headers=h).json()
  assert not result['active'] and {r['status'] for r in result['closed']}=={'Rejected','Completed','Cancelled'}
  print('PASS live kitchen, customer tracking, permissions, conflicts, closed tickets, restart')
