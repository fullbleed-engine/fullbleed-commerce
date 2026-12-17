"""Synthetic local administrator controls; no outbound email or customer actions."""
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import json
from playwright.sync_api import sync_playwright, expect
from browser_runtime import browser_label, browser_metadata, launch_browser, login_to, wait_for_fixture_page

base = 'http://127.0.0.1:9478'
destination = base + '/wp-admin/admin.php?page=fullbleed-automation'
out = Path('output/browser')
out.mkdir(parents=True, exist_ok=True)
label = browser_label('wordpress-alerts')
checks, errors, error_details, console_errors, navigations = [], [], [], [], []


def check(name, condition):
    assert condition, name
    checks.append({'name': name, 'passed': True})
    print(name + ': passed', flush=True)


# Observe cross-document transitions without handling rejection promises or
# changing WordPress styles. These events belong to the top-level fixture.
transition_probe = """
if (window.top === window) {
    window.fullbleedNavigation = [];
    for (const name of ['pagereveal', 'pageshow', 'load']) {
        addEventListener(name, event => window.fullbleedNavigation.push({
            event: name, time: performance.now(), transition: Boolean(event.viewTransition),
            visibility: document.visibilityState
        }));
    }
}
"""
transitions = []


def settle_navigation(page, action):
    wait_for_fixture_page(page)
    # Network idle can precede the incoming animation. Let the page paint and
    # finish its transition before reloading, resizing or taking a screenshot.
    page.wait_for_function("document.visibilityState === 'visible' && !document.activeViewTransition")
    page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))")
    page.wait_for_function("!document.activeViewTransition")
    transitions.append({'action': action, 'url': page.url, **page.evaluate("""() => ({
        events: window.fullbleedNavigation, elapsed: performance.now(),
        navigation: performance.getEntriesByType('navigation')[0]?.type,
        supportsActiveTransition: 'activeViewTransition' in document,
        menuTransitions: Boolean(document.getElementById('wp-view-transitions-admin-inline-css')),
        visibility: document.visibilityState
    })""")})


def save_alerts(page, panel, action):
    with page.expect_navigation(url=destination + '&alerts_saved=1#fullbleed-failure-alerts', wait_until='load'):
        panel.get_by_role('button', name='Save failure alerts', exact=True).click()
    settle_navigation(page, action)


def compare_reading_settings(page):
    # Unmodified core form in the same disposable admin session. Leave the
    # existing options unchanged and repeat the POST/redirect/reload sequence.
    page.goto(base + '/wp-admin/options-reading.php')
    settle_navigation(page, 'core-form')
    count = page.locator('#posts_per_page').input_value()
    with page.expect_navigation(url=base + '/wp-admin/options-reading.php?settings-updated=true', wait_until='load'):
        page.locator('form[action="options.php"] #submit').click()
    settle_navigation(page, 'core-redirect')
    page.reload()
    settle_navigation(page, 'core-reload')
    check('core Reading settings survive a save and reload', page.locator('#posts_per_page').input_value() == count)


with sync_playwright() as pw:
    browser = launch_browser(pw)
    admin_context = browser.new_context(viewport={'width': 1440, 'height': 1050})
    staff_context = browser.new_context()
    trace_contexts = [('admin', admin_context), ('staff', staff_context)]
    for _, context in trace_contexts:
        context.add_init_script(transition_probe)
        context.tracing.start(screenshots=True, snapshots=True, sources=True)
    admin, staff = admin_context.new_page(), staff_context.new_page()
    for role, page in [('admin', admin), ('staff', staff)]:
        page.set_default_timeout(45000)
        def capture_error(error, source=page, source_role=role):
            errors.append(str(error))
            error_details.append({'error': str(error), 'stack': error.stack, 'url': source.url,
                                  'role': source_role, 'completedChecks': len(checks),
                                  'at': datetime.now(timezone.utc).isoformat()})
        def capture_navigation(frame, source=page, source_role=role):
            if frame == source.main_frame:
                navigations.append({'role': source_role, 'url': frame.url,
                                    'completedChecks': len(checks),
                                    'at': datetime.now(timezone.utc).isoformat()})
        page.on('pageerror', capture_error)
        page.on('framenavigated', capture_navigation)
        page.on('console', lambda message, source=page: console_errors.append({'text': message.text, 'location': message.location, 'url': source.url}) if message.type == 'error' else None)
    try:
        admin.bring_to_front()
        login_to(admin, base, 'admin', destination)
        settle_navigation(admin, 'alerts-form')
        panel = admin.locator('#fullbleed-failure-alerts')
        enabled = panel.get_by_role('checkbox', name='Email the site administrator about unresolved PDF failures.')
        if enabled.is_checked():
            enabled.uncheck()
            save_alerts(admin, panel, 'alerts-reset')
        expect(enabled).not_to_be_checked()
        check('administrator finds opt-in alerts with the scheduling and mail limits', panel.is_visible() and 'at most one email' in panel.inner_text().lower() and 'working site mail service' in panel.inner_text())
        enabled.check()
        save_alerts(admin, panel, 'alerts-enable')
        expect(enabled).to_be_checked()
        check('administrator enables failure alerts through the real settings form', admin.get_by_text('Failure alert settings saved.', exact=True).is_visible())
        admin.reload()
        settle_navigation(admin, 'alerts-reload')
        expect(enabled).to_be_checked()
        check('saved opt-in survives a new WordPress request', enabled.is_checked())
        check('alert controls do not expose renderer credentials or customer details', all(value not in panel.inner_text() for value in ['synthetic-renderer-token', 'Alex Morgan', '42 Example Street']))
        panel.screenshot(path=str(out / f'{label}-desktop.png'), animations='disabled')
        bad_nonce = admin_context.request.post(base + '/wp-admin/admin-post.php', form={'action': 'fullbleed_failure_alerts_save', 'failure_alerts': '1', '_wpnonce': 'invalid'})
        check('alert settings reject an invalid administrator nonce', bad_nonce.status == 403)
        staff.bring_to_front()
        login_to(staff, base, 'fb-shop_manager', destination)
        check('shop manager can use automation but cannot configure administrator alerts', staff.locator('#fullbleed-failure-alerts').count() == 0)
        denied = staff_context.request.post(base + '/wp-admin/admin-post.php', form={'action': 'fullbleed_failure_alerts_save', 'failure_alerts': '1'})
        check('shop manager cannot bypass the settings permission through POST', denied.status == 403)
        admin.bring_to_front()
        admin.set_viewport_size({'width': 390, 'height': 844})
        panel.scroll_into_view_if_needed()
        check('mobile alert controls fit the viewport', panel.is_visible() and admin.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        panel.screenshot(path=str(out / f'{label}-mobile.png'), animations='disabled')
        enabled.uncheck()
        save_alerts(admin, panel, 'alerts-disable')
        expect(enabled).not_to_be_checked()
        check('administrator can disable alerts without editing renderer settings', admin.get_by_text('Failure alert settings saved.', exact=True).is_visible() and admin.locator('#fb-renderer-url').input_value() == 'https://renderer.example.test')
        compare_reading_settings(admin)
        automation = [row for row in transitions if row['action'].startswith('alerts-')]
        core = [row for row in transitions if row['action'].startswith('core-')]
        check('automation saves use ordinary navigation', len(automation) >= 4 and all(
            not row['menuTransitions'] and not any(event['transition'] for event in row['events'])
            for row in automation))
        check('WordPress Reading settings keep their menu transition styles',
              len(core) == 3 and all(row['menuTransitions'] for row in core))
        check('alert settings have no JavaScript errors', not errors)
        evidence = [{'file': path.as_posix(), 'sha256': sha256(path.read_bytes()).hexdigest()} for path in [out / f'{label}-desktop.png', out / f'{label}-mobile.png']]
        (out / f'{label}-verification.json').write_text(json.dumps({'checkedAt': datetime.now(timezone.utc).isoformat(), **browser_metadata(browser), 'store': base, 'checks': checks, 'pageErrors': errors, 'transitions': transitions, 'navigations': navigations, 'evidence': evidence, 'scope': 'Synthetic administrator settings only. WP-Cron is disabled in this fixture; no email is sent by browser actions.'}, indent=2), encoding='utf-8')
        for _, context in trace_contexts:
            context.tracing.stop()
    except Exception as error:
        failure = {**browser_metadata(browser), 'error': str(error), 'checks': checks, 'errors': errors,
                   'errorDetails': error_details, 'transitions': transitions, 'consoleErrors': console_errors, 'navigations': navigations,
                   'url': admin.url, 'staffUrl': staff.url, 'traces': [], 'traceErrors': []}
        failure_file = out / f'{label}-failure.json'
        failure_file.write_text(json.dumps(failure, indent=2), encoding='utf-8')
        # Preserve the assertion and the other context even if one trace cannot
        # be exported, for example after a browser or page process failure.
        for role, context in trace_contexts:
            trace_file = out / f'{label}-{role}-failure-trace.zip'
            try:
                context.tracing.stop(path=str(trace_file))
                failure['traces'].append({'role': role, 'file': trace_file.as_posix(),
                                          'sha256': sha256(trace_file.read_bytes()).hexdigest()})
            except Exception as trace_error:
                failure['traceErrors'].append({'role': role, 'error': str(trace_error)})
        failure_file.write_text(json.dumps(failure, indent=2), encoding='utf-8')
        try:
            admin.screenshot(path=str(out / f'{label}-failure.png'), full_page=True, timeout=5000)
        except Exception as inspection_error:
            failure['inspectionError'] = str(inspection_error)
            failure_file.write_text(json.dumps(failure, indent=2), encoding='utf-8')
        raise
    finally:
        admin_context.close()
        staff_context.close()
        browser.close()
