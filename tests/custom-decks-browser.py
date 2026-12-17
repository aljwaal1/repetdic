from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
import os, json, tempfile
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=repo))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
 opts={'executable_path':os.environ['CHROMIUM_EXEC']} if os.environ.get('CHROMIUM_EXEC') else {}
 b=p.chromium.launch(**opts,args=['--no-sandbox'])
 for width in (320,390):
  c=b.new_context(viewport={'width':width,'height':810},is_mobile=True,has_touch=True)
  page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(url);page.wait_for_function('!!navigator.serviceWorker.controller')
  page.evaluate("localStorage.setItem('kidsGood','42')")
  c.set_offline(True);page.reload()
  page.locator('#customDecks summary').click();page.locator('#deckName').fill('رحلة')
  page.locator('#deckPaste').fill('ticket=تذكرة\nboarding pass=بطاقة الصعود')
  page.locator('#deckForm button').click();expect(page.locator('#deckOverview')).to_contain_text('2 مستحقة')
  page.locator('#deckBegin').click();expect(page.locator('#deckFront')).to_have_text('ticket')
  page.locator('#deckReveal').click();expect(page.locator('#deckBack')).to_be_visible()
  page.locator('#deckKnow').click();expect(page.locator('#deckFront')).to_have_text('boarding pass')
  with page.expect_download() as dl:page.locator('#deckExport').click()
  export=Path(tmp)/'decks.json';dl.value.save_as(export)
  data=json.loads(export.read_text());assert data['format']=='repetdic-decks-v1' and data['decks'][0]['rated']
  fresh=b.new_context();pg=fresh.new_page();pg.goto(url);pg.locator('#customDecks summary').click();pg.locator('#deckImport').set_input_files(str(export))
  expect(pg.locator('#deckOverview')).to_contain_text('1 مستحقة');fresh.close()
  page.reload();expect(page.locator('#deckOverview')).to_contain_text('1 مستحقة')
  assert page.evaluate("localStorage.getItem('kidsGood')")=='42'
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert not errors,errors
  print('PASS',width,'offline paste/learn/schedule, portable download+fresh import, legacy counters')
  c.close()
