"""Verify JSON transfers against the disposable, freshly seeded local store only."""
# SPDX-License-Identifier: MIT
import json
from hashlib import sha256
from pathlib import Path
import sys
from urllib.request import urlopen

from playwright.sync_api import sync_playwright
from pypdf import PdfReader

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'tools'))
from browser_runtime import launch_browser, login_to  # noqa: E402

out = root / 'designer/target/evidence'
server = json.loads((root / 'target/wordpress/server.json').read_bytes())
assert server['packages'] and not server['pro']
base = 'http://127.0.0.1:' + str(int(server['port']))
with urlopen(base + '/fullbleed-fixture.json', timeout=90) as response:
    fixture = json.load(response)
order = str(fixture['orders'][0])
destination = base + '/wp-admin/admin.php?page=fullbleed-commerce'
checks = {}

with sync_playwright() as pw:
    browser = launch_browser(pw)
    page = browser.new_page(viewport={'width': 1440, 'height': 1040}, accept_downloads=True)
    page.set_default_timeout(90000)
    page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base + '/') else route.abort())
    login_to(page, base, 'admin', destination)

    def choose(kind):
        page.locator('#fb-orders').fill(order)
        page.select_option('#fb-kind', kind)

    try:
        for kind, note in [('order-summary', 'Pack & post with care'), ('packing-slip', 'Packed by the studio')]:
            choose(kind)
            page.click('[data-edit-template]')
            page.locator('[data-import]').wait_for(state='attached')
            page.wait_for_function("document.querySelector('[data-message]').textContent.startsWith('Start with')")
            page.set_input_files('[data-import]', out / (kind + '.json'))
            page.wait_for_function("document.querySelector('[data-message]').textContent.startsWith('Unsaved changes')")
            page.click('[data-action=preview]')
            page.wait_for_selector('[data-pdf-link]')
            preview = bytes(page.locator('[data-pdf-link]').evaluate(
                'async link => Array.from(new Uint8Array(await (await fetch(link.href)).arrayBuffer()))'))
            page.click('[data-action=save]')
            page.wait_for_function("document.querySelector('[data-message]').textContent.startsWith('Saved.')")
            page.reload()
            choose(kind)
            page.click('[data-render]')
            page.wait_for_selector('[data-preview]')
            with page.expect_download() as download:
                page.click('[data-preview]')
            pdf = out / ('woocommerce-' + kind + '.pdf')
            download.value.save_as(pdf)
            assert pdf.read_bytes() == preview, 'Saved PDF differed from the plugin preview'
            reader = PdfReader(pdf)
            text = ' '.join(' '.join(p.extract_text().split()) for p in reader.pages)
            assert note in text and 'CF-104' not in text and 'Stoneware' in text
            if kind == 'order-summary':
                assert '$282.00' in text and 'STUDIO ORDER' in text
            else:
                assert '$' not in text and 'Item to pack' in text
            checks[kind] = {'sha256': sha256(preview).hexdigest(), 'pages': len(reader.pages),
                            'template_sha256': sha256((out / (kind + '.json')).read_bytes()).hexdigest(),
                            'savedMatchesPreview': True}
            print(kind, checks[kind], flush=True)
            page.click('[data-edit-template]')
            page.wait_for_selector('[data-action=reset]')
            page.once('dialog', lambda dialog: dialog.accept())
            page.click('[data-action=reset]')
            page.wait_for_function("document.querySelector('[data-message]').textContent.startsWith('Built-in design restored.')")
            page.reload()
        result = dict(browser=browser.version, checks=checks, runtime=json.loads((root/'target/wordpress/runtime.json').read_bytes()))
        (out/'woocommerce.json').write_text(json.dumps(result, indent=2), encoding='utf8')
    except Exception:
        print(page.locator('[data-message]').all_text_contents(), page.locator('[data-status]').all_text_contents())
        page.screenshot(path=out/'woocommerce-failure.png', full_page=True)
        raise
    finally:
        browser.close()
