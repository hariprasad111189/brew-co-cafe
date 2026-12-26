from playwright.sync_api import sync_playwright
import os,subprocess,time
server=subprocess.Popen(['node','server.js'],env=dict(os.environ,DB=':memory:',PORT='3087'))
try:
 time.sleep(.6)
 assert server.poll() is None
 with sync_playwright() as p:
  b=p.chromium.launch(channel='chrome')
  for width in (1360,390):
   t=b.new_page(viewport={'width':width,'height':800},is_mobile=width<500,has_touch=width<500)
   t.set_default_timeout(9000)
   t.goto('http://127.0.0.1:3087')
   t.wait_for_selector('.panel:not([inert])')
   t.mouse.move(0,0)
   active='.panel:not([inert]) '
   assert 'Caramel' in t.inner_text(active+'h1')
   height=t.locator('#hero').bounding_box()['height']
   t.wait_for_selector('[data-action="slide:1"].current')
   assert height==t.locator('#hero').bounding_box()['height']
   t.click('[data-action=rotation]')
   assert t.is_visible('[aria-label="Play slideshow"]')
   t.mouse.move(0,0)
   t.wait_for_timeout(6300)
   assert 'Burger' in t.inner_text(active+'h1')
   t.click('[data-action="slide:2"]')
   t.click(active+'button')
   assert 'Croissant' in t.inner_text('dialog')
   t.click('dialog .close')
   t.click('[data-action=rotation]')
   assert t.is_visible('[aria-label="Pause slideshow"]')
   t.mouse.move(0,0)
   t.wait_for_selector('[data-action="slide:0"].current')
   t.emulate_media(reduced_motion='reduce')
   t.wait_for_selector('[aria-label="Play slideshow"]')
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
   print(width,'rotation, pause, product, resume, reduced motion passed',flush=True)
  b.close()
finally:
 server.terminate()
 server.wait()
