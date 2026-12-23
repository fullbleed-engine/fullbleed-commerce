"""Download real PDFs and portable templates from an isolated copy of the designer."""
# SPDX-License-Identifier: MIT
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from pypdf import PdfReader


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


out = Path('target/evidence')
out.mkdir(parents=True, exist_ok=True)


def check(browser, url):
    origin = urlsplit(url).netloc
    page = browser.new_page(viewport={'width': 1360, 'height': 930}, accept_downloads=True)
    page.set_default_timeout(45000)
    errors, requests, files = [], set(), {}
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)

    def static_only(route):
        request = route.request
        loc = urlsplit(request.url)
        if loc.netloc != origin or request.method != 'GET' or loc.query or not loc.path.startswith(urlsplit(url).path):
            errors.append('Unexpected request ' + loc.path)
            route.abort()
        else:
            requests.add(loc.path)
            route.continue_()

    page.route('**/*', static_only)

    def screenshot(name):
        # WebKit's Playwright screenshot helper injects an inline stylesheet.
        # Keep the real site CSP and the console-error check intact.
        if browser.browser_type.name != 'webkit':
            page.screenshot(path=out/name, full_page=True)

    def ready():
        page.locator('#preview[aria-busy=false]').wait_for()
        assert re.fullmatch(r'\d+ / \d+', page.inner_text('#count')), (page.inner_text('#status'), errors)
        assert page.locator('#pdf').is_enabled() and page.locator('#template').is_enabled()
        assert page.locator('canvas').evaluate('el => el.width > 600 && el.height > 600')
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')

    def save(button, filename):
        with page.expect_download() as download:
            page.click('#' + button)
        dest = out / filename
        download.value.save_as(dest)
        files[filename] = {'sha256': sha256(dest.read_bytes()).hexdigest(),
                           'bytes': dest.stat().st_size, 'download': download.value.suggested_filename}
        return dest

    def pdf(name):
        dest = save('pdf', name + '.pdf')
        reader = PdfReader(dest)
        assert len(reader.pages) == int(page.inner_text('#count').split('/')[-1])
        files[dest.name]['pages'] = len(reader.pages)
        return reader, ' '.join(p.extract_text() for p in reader.pages)

    try:
        page.goto(url)
        ready()
        screenshot('desktop.png')
        _, text = pdf('order-summary')
        assert 'CF-1042' in text and '$282.96' in text and 'Stoneware' in text, text[:500]
        page.check('[name=style][value=press]')
        page.select_option('#paper', 'Letter')
        page.fill('#hex', '123xyz')
        page.locator('#status.error').wait_for()
        assert page.is_disabled('#pdf') and page.is_disabled('#template')
        page.fill('#hex', '136B75')
        page.fill('#note', 'Pack & post with care')
        ready()
        page.click('#customize')
        page.fill('#html', '<script>bad()</script>')
        page.locator('#status.error').wait_for()
        assert page.is_disabled('#pdf') and page.is_disabled('#template')
        page.once('dialog', lambda dialog: dialog.accept())
        page.click('#back')
        ready()
        page.click('#customize')
        page.fill('#html', page.input_value('#html').replace('YOUR ORDER, IN DETAIL', 'STUDIO ORDER'))
        page.fill('#css', page.input_value('#css') + '\n.brand { font-size:17pt; }')
        ready()
        reader, text = pdf('press')
        assert round(float(reader.pages[0].mediabox.width)) == 612
        assert 'Pack & post with care' in text and 'STUDIO ORDER' in re.sub(r'\s+', ' ', text), text[:500]
        summary = json.loads(save('template', 'order-summary.json').read_bytes())
        assert summary['kind'] == 'order-summary' and '{{order.number}}' in summary['html']
        assert '#136b75' in summary['css'] and page.input_value('#hex') == '#136B75'
        assert 'CF-1042' not in str(summary) and 'Alex Morgan' not in str(summary)
        assert page.locator('#transfer').evaluate('el => el.open')
        page.check('[name=kind][value=packing-slip]')
        page.fill('#hex', '#C5542D')
        page.check('[name=style][value=line]')
        page.fill('#note', 'Packed by the studio')
        page.select_option('#sample', 'long')
        ready()
        reader, text = pdf('packing-slip')
        assert len(reader.pages) == 3 and 'CF-1043' in text
        last = reader.pages[-1].extract_text()
        assert 'SET-136' in last and 'Packed by the studio' in last
        assert re.findall(r'SET-\d+', text) == [f'SET-{n}' for n in range(101, 137)]
        assert '$' not in text and 'Packed by the studio' in text
        page.click('#next')
        ready()
        assert page.inner_text('#count').startswith('2 /')
        page.click('#prev')
        ready()
        assert page.inner_text('#count').startswith('1 /')
        page.click('#zoom')
        assert page.locator('#paperView').evaluate('el => el.scrollWidth > el.clientWidth')
        page.click('#zoom')
        slip = json.loads(save('template', 'packing-slip.json').read_bytes())
        assert slip['kind'] == 'packing-slip' and '{{shipping.name}}' in slip['html']
        assert 'item.total' not in slip['html'] and '{{customer.' not in slip['html']
        page.select_option('#sample', 'short')
        page.check('[name=kind][value=order-summary]')
        ready()
        assert 'STUDIO ORDER' in page.input_value('#html')
        assert page.input_value('#hex') == '#136B75'
        page.set_viewport_size({'width': 360, 'height': 780})
        page.check('[name=kind][value=packing-slip]')
        ready()
        page.locator('nav .jump').click()
        assert page.locator('#preview').bounding_box()['y'] < 400
        screenshot('mobile.png')
        _, text = pdf('mobile')
        assert 'Packed by the studio' in text and 'CF-1042' in text and '$' not in text
        assert not errors, errors
        report = {'browser': browser.version, 'files': files, 'requests': sorted(requests), 'errors': errors}
        (out/'verification.json').write_text(json.dumps(report, indent=2), encoding='utf8')
        print(json.dumps(report))
    except Exception:
        screenshot('failure.png')
        print(page.inner_text('#status'), page.inner_text('#count'), errors)
        raise
    finally:
        page.close()


if __name__ == '__main__':
    handler = partial(Quiet, directory='target')
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel='chrome', headless=True)
        try:
            check(browser, f'http://127.0.0.1:{server.server_port}/site/')
        finally:
            browser.close()
            server.shutdown()
