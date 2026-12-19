"""Run with CHROMIUM_EXEC set (optional) and a staged output directory as argument."""
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, sys
kind='repet'
path=Path(sys.argv[1]).resolve()
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=path))
Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXEC'),args=['--no-sandbox'])
 for width in (320,390):
  c=b.new_context(viewport={'width':width,'height':810},is_mobile=True,has_touch=True)
  page=c.new_page(); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
  if kind=='repet':
   page.add_init_script("""if(!localStorage.getItem('repetdic.spaced.v1'))localStorage.setItem('repetdic.spaced.v1',JSON.stringify(Object.fromEntries(['Apple','Banana','Orange','Grapes','Strawberry','Car'].map(k=>[k,{rated:1,due:86400001,reps:1,days:1,ease:2.5}]))));""")
  page.goto(f'http://127.0.0.1:{srv.server_port}/'+('ios-web/' if kind=='badr' else ''))
  page.wait_for_function('() => !!navigator.serviceWorker.controller')
  c.set_offline(True);page.reload()
  page.locator('#dailyReviewShortcut').click(timeout=2500)
  page.locator('#scheduledStart').click()
  expect(page.locator('#scheduledProgress')).to_have_text('البطاقة 1 من 5')
  page.locator('#scheduledPause').click()
  expect(page.locator('#scheduledCard')).to_be_hidden()
  page.locator('#scheduledStart').click()
  expect(page.locator('#scheduledProgress')).to_have_text('البطاقة 1 من 5')
  for i in range(5):
   page.locator('#scheduledReveal').click()
   page.locator('#scheduledGood').click()
  expect(page.locator('#scheduledProgress')).to_have_text('أنهيت 5 بطاقات في هذه الجولة.')
  expect(page.locator('#scheduledCount')).to_have_text('كلمات مستحقة: 1')
  page.locator('#scheduledStart').click()
  expect(page.locator('#scheduledProgress')).to_have_text('البطاقة 1 من 1')
  assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), (kind,width)
  assert not errors, errors
  print(width,'offline PASS')
  c.close()
 b.close()

