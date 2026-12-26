from test_accounts import cafe
from playwright.sync_api import sync_playwright
import tempfile,secrets,os,uuid
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    db=os.path.join(tmp,'owner.sqlite')
    key=secrets.token_urlsafe(32)
    with cafe(3043,db,owner=key) as (base,proc):
        browser=p.chromium.launch(channel='chrome')
        page=browser.new_page(viewport=dict(width=1360,height=860))
        page.set_default_timeout(5000)
        page.goto(base+'/owner')
        url=base+'/api/owner/menu'
        h={'Authorization':'Bearer '+key}
        for method in ('GET','POST','PUT'):
            assert page.request.fetch(url,method=method,data=None if method=='GET' else {}).status==401
        page.fill('#key','bad')
        page.click('#unlock button')
        page.wait_for_selector('#unlock .error:not(:empty)')
        page.fill('#key',key)
        page.click('#unlock button')
        page.wait_for_selector('.product')
        assert page.locator('.product').count()==29
        assert not page.evaluate('Object.keys(localStorage).length')
        page.fill('#query','Cappuccino')
        page.click('#catalog .edit')
        page.fill('[name=price]','155.50')
        page.click('#editor .primary')
        page.wait_for_selector('text=Cappuccino saved')
        snap=page.request.get(url,headers=h).json()
        cap=snap['items'][0]
        assert cap['price']==15550 and cap['options']['Size']['Large']==4000
        for wrong in [{'price':0},{'price':99.2},{'photo':9999},{'name':'<img src=x>'}]:
            assert page.request.put(url,headers=h,data=dict(cap,revision=snap['revision'],**wrong)).status==400
        visitor=browser.new_page(viewport=dict(width=390,height=760))
        visitor.set_default_timeout(5000)
        visitor.goto(base)
        visitor.wait_for_selector('text=₹155.50')
        visitor.click('[aria-label="Add Cappuccino"]')
        visitor.click('[data-action=add]')
        visitor.click('#cart')
        visitor.click('[data-action=checkout]')
        visitor.click('[data-action=signup]')
        visitor.fill('[name=email]','shopper@example.invalid')
        password=secrets.token_urlsafe(20)
        visitor.fill('[name=password]',password)
        visitor.click('form .primary')
        visitor.wait_for_selector('text=Place order')
        visitor.locator('dialog [data-action=cart]').click()
        visitor.wait_for_selector('[data-action=checkout]')
        assert visitor.request.put(url,data=cap).status==401
        user=visitor.request.get(base+'/api/auth/session').json()['user']
        def post():
            return visitor.request.post(base+'/api/orders',headers={'Origin':base,'X-Cafe-Account':user['id']},data=dict(currency='INR',name='Demo',mode='Pickup',note='',token=str(uuid.uuid4()),items=[dict(id=0,price=1,qty=1,choices={'Size':'Large','Milk':'Whole'})]))
        assert post().json()['total']==19550
        page.click('.availability')
        page.wait_for_selector('.availability.out')
        assert page.request.put(url,headers=h,data=dict(cap,revision=snap['revision'])).status==409
        assert post().status==409
        visitor.click('[data-action=checkout]')
        visitor.wait_for_selector('dialog .sold')
        assert not visitor.is_visible('[data-action=checkout]')
        page.set_viewport_size({'width':390,'height':800})
        page.click('#new')
        page.fill('[name=itemName]','Demo roast')
        page.fill('[name=description]','Morning special')
        page.select_option('[name=photo]','4')
        page.fill('[name=price]','150.75')
        page.click('#editor .primary')
        page.wait_for_selector('text=Demo roast saved')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        visitor.reload()
        visitor.fill('#search input','demo roast')
        visitor.wait_for_selector('text=₹150.75')
        assert visitor.locator('.card img').get_attribute('src')=='4.jpg'
        page.select_option('#filter','no')
        page.click('.availability')
        page.wait_for_selector('text=No matching items')
        page.click('#lock')
        assert not page.is_visible('#studio')
        browser.close()
    with cafe(3043,db) as (base,proc):
        ctx=p.request.new_context(base_url=base)
        data=ctx.get('/api/menu').json()
        assert len(data)==30 and data[0]['price']==15550 and not data[0]['soldOut']
        assert ctx.get('/api/owner/menu',headers=h).status==401
    print('PASS private dashboard desktop/mobile, price validation, sold-out enforcement, stale edits, photos, restart and customer isolation')
