"""Run from repo root: python tests/webkit.py (Playwright WebKit installed)."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect

class Handler(SimpleHTTPRequestHandler):
    unavailable = False

    def do_GET(self):
        if self.unavailable:
            self.send_error(503)
            return
        super().do_GET()

    def translate_path(self, path):
        return super().translate_path(path.removeprefix('/repetdic'))

os.chdir(Path(__file__).resolve().parent.parent)
server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/repetdic/'
mock = """
window.played = []; window.stops = 0;
window.SpeechSynthesisUtterance = function(text) { this.text = text; };
window.getTestVoices = () => [
  {lang:'en-US',name:'Local Premium',localService:true},
  {lang:'ar-SA',name:'Network Premium',localService:false},
  {lang:'ar-SA',name:'Local Arabic',localService:true}
];
Object.defineProperty(window, 'speechSynthesis', {value:{
  getVoices: () => window.getTestVoices(),
  cancel: () => {window.stops++},
  speak(u) { window.utterance=u; window.played.push([u.text,u.lang,u.voice?.name]); u.onstart?.(); }
}});
"""
with sync_playwright() as pw:
    engine = os.environ.get('TEST_BROWSER', 'webkit')
    binary = os.environ.get('TEST_BROWSER_PATH')
    browser = getattr(pw, engine).launch(**({'executable_path': binary} if binary else {}))
    for width,height in [(320,568),(375,667),(430,932)]:
        c = browser.new_context(viewport={'width':width,'height':height}, is_mobile=True, has_touch=True)
        c.add_init_script(mock)
        page = c.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=12000)
        page.evaluate("localStorage.kidsWordIndex = 5; localStorage.kidsGood = 3")
        page.reload()
        expect(page.locator('#progressPill')).to_have_text('الكلمة 6 من 50')
        expect(page.locator('#enWord')).to_have_text('Monkey')
        assert page.evaluate('played.length') == 0
        assert page.evaluate('document.documentElement.scrollWidth') == width
        for b in ['#speakEn','#speakAr','#next','#prev']:
            box=page.locator(b).bounding_box()
            assert box['height'] >= 48 and box['y']+box['height'] <= height, (width,b,box)
        page.locator('#speakEn').click()
        page.locator('#speakAr').click()
        assert page.evaluate("played.map(x=>x[2])") == ['Local Premium','Local Arabic']
        stale=page.evaluate_handle('utterance')
        stops=page.evaluate('stops')
        page.locator('#next').click(click_count=2)
        assert page.evaluate('stops') > stops
        page.evaluate('(u) => u.onerror?.({error:"network"})',stale)
        expect(page.locator('#audioStatus')).to_be_empty()
        expect(page.locator('#enWord')).to_have_text('Cow')
        page.evaluate("window.getTestVoices = () => [{lang:'ar-SA',localService:false}]")
        count=page.evaluate('played.length')
        page.locator('#speakAr').click()
        expect(page.locator('#audioStatus')).to_contain_text('غير متوفر')
        assert page.evaluate('played.length') == count
        page.locator('[data-view=words]').click()
        page.locator('#category').select_option('الأرقام')
        expect(page.locator('.mini')).to_have_count(10)
        page.get_by_role('button',name='Ten عشرة').click()
        expect(page.locator('#enWord')).to_have_text('Ten')
        page.locator('[data-view=quiz]').click()
        expect(page.locator('#good')).to_have_text('3')
        q=page.locator('#quizWord').inner_text()
        assert page.locator('.choice').count()==3
        wrong=page.locator(f'.choice:not([data-en="{q}"])').first
        wrong.click(click_count=2)
        expect(page.locator('#bad')).to_have_text('1')
        expect(page.locator('#reviewCount')).to_have_text('1')
        page.locator('#quizReview').click()
        expect(page.locator('#wordGrid .mini')).to_have_count(1)
        expect(page.locator('#wordGrid .mini [lang="en"]')).to_have_text(q)
        page.locator('[data-view=quiz]').click()
        expect(page.locator('#quizWord')).to_have_text(q)
        wrong_key = wrong.get_attribute('data-en')
        answers = page.locator('.choice').evaluate_all('(buttons) => buttons.map(b => b.dataset.en)')
        page.reload()
        page.locator('[data-view=quiz]').click()
        expect(page.locator('#quizWord')).to_have_text(q)
        assert page.locator('.choice').evaluate_all('(buttons) => buttons.map(b => b.dataset.en)') == answers
        expect(page.locator(f'.choice[data-en="{wrong_key}"]')).to_be_disabled()
        expect(page.locator('#bad')).to_have_text('1')
        another = next(key for key in answers if key != wrong_key and key != q)
        page.locator(f'.choice[data-en="{another}"]').click()
        expect(page.locator('#bad')).to_have_text('1')
        page.locator(f'.choice[data-en="{q}"]').click(click_count=2)
        expect(page.locator('#good')).to_have_text('4')
        expect(page.locator('#quizNext')).to_be_enabled()
        expect(page.locator('#msg')).to_contain_text(q)
        page.reload()
        page.locator('[data-view=quiz]').click()
        expect(page.locator('#quizWord')).to_have_text(q)
        expect(page.locator('.choice:disabled')).to_have_count(3)
        expect(page.locator('#good')).to_have_text('4')
        expect(page.locator('#quizNext')).to_be_enabled()
        page.locator('#quizNext').click()
        expect(page.locator('#quizWord')).not_to_have_text(q)
        page.reload()
        expect(page.locator('#enWord')).to_have_text('Ten')
        assert page.evaluate('localStorage.kidsGood') == '4'
        page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=5000)
        page.locator('summary').click()
        with page.expect_download() as dl:
            page.locator('#reminder button').click()
        assert dl.value.suggested_filename == 'repetdic-practice.ics'
        ics = dl.value.path().read_bytes()
        assert b'BEGIN:VALARM\r\n' in ics and b'DTSTART:' in ics
        Handler.unavailable = True
        try:
            page.goto(url + '?offline=1', wait_until='domcontentloaded')
            expect(page.locator('#enWord')).to_have_text('Ten')
        finally:
            Handler.unavailable = False
        assert errors == [], errors
        c.close()
        print(f'PASS {engine} {width}x{height}: input, speech state, quiz, persistence, offline')
