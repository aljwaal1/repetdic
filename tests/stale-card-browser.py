"""A revealed card in an older tab must not overwrite its newer grade."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root)) as server, sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM_EXEC'],args=['--no-sandbox'])
 url=f'http://127.0.0.1:{server.server_port}/'
 for width in (320,390):
  ctx=browser.new_context(viewport={'width':width,'height':810},is_mobile=True,has_touch=True)
  first=ctx.new_page(); first.goto(url)
  first.wait_for_function('!!navigator.serviceWorker.controller')
  first.locator('#customDecks summary').click()
  first.locator('#deckName').fill('سفر')
  first.locator('#deckPaste').fill('ticket=تذكرة\nboarding pass=بطاقة الصعود')
  first.locator('#deckForm button').click()
  ctx.set_offline(True)
  other=ctx.new_page(); other.goto(url)
  other.locator('#customDecks summary').click()
  for p in (first,other):
   p.locator('#deckBegin').click()
   expect(p.locator('#deckFront')).to_have_text('ticket')
   p.locator('#deckReveal').click()
  first.locator('#deckKnow').click()
  read="localStorage.getItem('repetdic.custom-decks.v1')"
  newest=first.evaluate(read)
  other.locator('#deckAgain').click()
  assert other.evaluate(read)==newest, 'A stale tab overwrote the rating saved in the first tab'
  expect(other.locator('#deckFront')).to_have_text('boarding pass')
  ctx.close()
 browser.close()
print('PASS 320/390 offline: stale grade skipped; newest review retained')
