"""Only loopback servers, synthetic accounts and temporary SQLite databases."""
from playwright.sync_api import sync_playwright
import os, subprocess, tempfile, uuid, json, sqlite3, secrets, hashlib
from contextlib import contextmanager

@contextmanager
def cafe(port,db,mobile=False,owner=''):
    env=dict(os.environ,PORT=str(port),DB=db,TEST_MOBILE=str(int(mobile)),TEST_WORKER='0',CAFE_OWNER_KEY=owner)
    proc=subprocess.Popen(['node','server.js'],env=env,stdout=subprocess.PIPE,text=True)
    base=f'http://127.0.0.1:{port}'
    try:
        assert base in proc.stdout.readline()
        yield base,proc
    finally:
        proc.terminate()
        proc.wait()
        proc.stdout.close()

def run(p):
    with tempfile.TemporaryDirectory() as tmp:
        db=os.path.join(tmp,'private.sqlite')
        with cafe(3041,db) as (url,proc):
            con=sqlite3.connect(db)
            legacy=str(uuid.uuid4())
            con.execute('insert into orders(owner,token,data) values (?,?,?)',(legacy,str(uuid.uuid4()),'{}'))
            con.commit()
            headers={'Origin':url,'X-Cafe-Request':'account'}
            def new():return p.request.new_context(base_url=url,extra_http_headers=headers)
            def auth(ctx,op,**kw):return ctx.post('/api/auth/'+op,data=kw)
            def history(ctx,uid):
                return ctx.get('/api/orders',headers={'X-Cafe-Account':uid,'X-Customer':legacy})
            a,b,g=new(),new(),new()
            def order(ctx,uid,item=2,price=12900,currency='INR'):
                return ctx.post('/api/orders',headers={'X-Cafe-Account':uid},data=dict(
                    items=[dict(id=item,qty=1,price=1,choices={})],expectedTotal=price,currency=currency,
                    name='Dummy',note='',mode='Pickup',token=str(uuid.uuid4())))
            assert history(g,'guest').status==401 and order(g,'guest').status==401
            assert g.get('/api/owner/menu').status==401
            assert auth(g,'mobile/start',phone='+919000000000').status==404
            pwd=secrets.token_hex(4); updated=secrets.token_hex(10)
            def credentials(name):return dict(email=name+'@example.invalid',password=pwd)
            assert auth(a,'signup',email='test@example.invalid',password='1234567').status==400
            assert a.post('/api/auth/signup',data=credentials('demo'),headers={'Origin':'https://untrusted.invalid'}).status==403
            for ctx,name in [(a,'alpha'),(b,'bravo')]:
                signup=auth(ctx,'signup',**credentials(name))
                assert signup.status==201
                assert ctx.get('/api/auth/session').json()['user']==signup.json()['user']
            assert auth(g,'signup',**credentials('ALPHA')).status==409
            assert auth(g,'login',email='alpha@example.invalid',password=pwd+'x').status==401
            def login(ctx,name):
                r=auth(ctx,'login',**credentials(name))
                assert r.status==200 and 'HttpOnly' in r.headers['set-cookie'] and 'SameSite=Strict' in r.headers['set-cookie']
                return r.json()['user']['id']
            alice,bob=[ctx.get('/api/auth/session').json()['user']['id'] for ctx in [a,b]]
            assert alice!=bob and history(a,alice).json()==[] and history(b,bob).json()==[]
            assert order(g,alice).status==401 and history(b,alice).status==401 and order(b,alice).status==401
            assert order(a,alice,price=1).status==409 and order(a,alice,currency='USD').status==409
            one,two=order(a,alice).json(),order(b,bob,7,9900).json()
            assert one['total']==12900 and two['total']==9900
            assert history(a,alice).json()==[one] and history(b,bob).json()==[two]
            assert a.put('/api/owner/menu',data={}).status==401
            old=a.storage_state()
            replay=p.request.new_context(base_url=url,storage_state=old)
            assert a.post('/api/auth/logout',data={},headers={'X-Cafe-Account':alice}).status==200
            assert history(a,alice).status==401 and history(replay,alice).status==401
            assert login(a,'alpha')==alice and history(a,alice).json()==[one]
            assert old!=a.storage_state()
            rows=con.execute('select salt,password_hash from customers').fetchall()
            assert len(set(rows))==2 and all(pwd not in h and len(h)==128 for salt,h in rows)
            raw=a.storage_state()['cookies'][0]['value']
            assert con.execute('select digest from customer_sessions where customer=?',(alice,)).fetchone()[0]==hashlib.sha256(raw.encode()).hexdigest()
            con.execute('update customer_sessions set expires=0 where customer=?',(alice,))
            con.commit()
            assert history(a,alice).status==401 and order(a,alice).status==401
            assert con.execute('select count(*) from orders where owner=?',(legacy,)).fetchone()[0]==1
            for _ in range(8):assert auth(g,'login',**credentials('unknown')).status==401
            assert auth(g,'login',**credentials('unknown')).status==429
            # A historical account snapshot without a currency remains in USD.
            snapshot=dict(one,total=450,items=[dict(id=0,name='Original cup',price=450,qty=1,choices={})])
            snapshot.pop('currency')
            con.execute('insert into orders(owner,token,data) values (?,?,?)',('account:'+alice,str(uuid.uuid4()),json.dumps(snapshot)))
            con.commit()
            con.close()
            browser=p.chromium.launch(channel='chrome')
            tab=browser.new_page(viewport={'width':390,'height':800})
            tab.set_default_timeout(6000)
            tab.goto(url)
            tab.click('nav [data-action=Orders]')
            tab.fill('[name=email]','ALPHA@example.invalid')
            tab.fill('[name=password]',pwd)
            tab.click('form .primary')
            tab.wait_for_selector('.history article')
            assert '$4.50' in tab.inner_text('.history') and '₹129' in tab.inner_text('.history') and '₹99' not in tab.inner_text('.history')
            tab.reload()
            tab.wait_for_selector('[aria-label="Account for alpha@example.invalid"]')
            tab.click('#account')
            tab.click('[data-action=logout]')
            tab.wait_for_selector('[aria-label="Sign in"]')
            assert 'Original cup' not in tab.inner_text('body')
            assert tab.request.get(url+'/api/orders').status==401
            tab.click('#account')
            tab.click('[data-action=recover]')
            tab.fill('[name=email]','bravo@example.invalid')
            tab.click('form .primary')
            tab.wait_for_selector('text=Local test mode')
            link=proc.stdout.readline().strip().split()[1]
            assert link.startswith(url+'/#reset=')
            tab.goto(link)
            tab.fill('[name=password]',updated)
            tab.click('form .primary')
            tab.wait_for_selector('text=Password updated')
            assert history(b,bob).status==401
            assert auth(g,'reset',token=link.split('=')[1],password=pwd).status==400
            assert auth(g,'login',email='bravo@example.invalid',password=updated).json()['user']['id']==bob
            print('PASS signup/login, guest blocking, isolated histories, origin, prices, USD, logout, expiry, throttling')
            browser.close()
    with cafe(3042,':memory:',True) as (url,proc):
        browser=p.chromium.launch(channel='chrome')
        page=browser.new_page(viewport={'width':390,'height':800})
        page.set_default_timeout(6000)
        page.goto(url)
        page.locator('#hero .panel:not([inert]) .primary').click()
        page.click('[data-action=add]')
        page.click('#cart')
        page.click('[data-action=checkout]')
        page.click('[data-action=signup]')
        page.click('[data-action=mobile]')
        page.fill('[name=value]','9000000000')
        page.click('form .primary')
        page.wait_for_selector('text=Verify your number')
        code=proc.stdout.readline().strip().split()[1]
        page.fill('[name=value]',code)
        page.click('form .primary')
        page.wait_for_selector('text=Place order')
        assert '₹219' in page.inner_text('dialog')
        page.click('[data-action=close]')
        page.wait_for_selector('[aria-label^="Account for Mobile"]')
        page.click('#account')
        page.click('[data-action=logout]')
        page.wait_for_selector('[aria-label="Sign in"]')
        h={'Origin':url,'X-Cafe-Request':'account'}
        ctx=p.request.new_context(base_url=url,extra_http_headers=h)
        def start(number):return ctx.post('/api/auth/mobile/start',data={'phone':number,'intent':'signup'})
        def verify(challenge,code):return ctx.post('/api/auth/mobile/verify',data=dict(challenge=challenge,code=code,intent='signup'))
        assert start('+919000000000').status==429
        assert start('+441234567890').status==400
        nonce=start('+919000000001').json()['challenge']
        code=proc.stdout.readline().strip().split()[1]
        bad=str((int(code)+1)%1000000).zfill(6)
        for _ in range(5):assert verify(nonce,bad).status==401
        assert verify(nonce,code).status==429
        nonce=start('+919000000002').json()['challenge']
        code=proc.stdout.readline().strip().split()[1]
        uid=verify(nonce,code).json()['user']['id']
        assert ctx.post('/api/auth/logout',headers={'X-Cafe-Account':uid},data={}).status==200
        assert verify(nonce,code).status==401
        print('PASS in-memory simulated mobile sign-in, India format, retry cap, cooldown, replay rejection')
        browser.close()

if __name__=='__main__':
    with sync_playwright() as playwright:run(playwright)
