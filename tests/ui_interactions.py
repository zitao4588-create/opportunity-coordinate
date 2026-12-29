"""Run via ui-smoke.py against the local production build only."""
import re
import json
from pathlib import Path
from urllib.parse import parse_qs, urljoin, urlsplit

from playwright.sync_api import expect


def check_opportunity_lines(page):
    """Both lists show the full audience and source, even when the summary moves down."""
    rows = page.locator('.opportunity-line')
    rows.first.wait_for()
    broken = rows.evaluate_all("""rows => rows.flatMap(row => {
        const get = sel => row.querySelector(sel)
        const box = sel => get(sel).getBoundingClientRect()
        const title = box('.reading-title'), tags = box('.audience-tags')
        const brief = box('.reading-brief'), mark = box('.evidence-mark')
        const arrow = box('.s1-chevron, .col-caret')
        const labels = [...row.querySelectorAll('.audience-tag')]
        const visible = el => el.getBoundingClientRect().width > 1 &&
          el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1
        const fullLabels = labels.length && labels.every(el => visible(el) &&
          el.innerText === el.dataset.audience && !el.querySelector('svg') &&
          getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)')
        const sideBySide = tags.left >= title.right && tags.top < title.bottom &&
          tags.bottom > title.top && tags.right <= arrow.left + 1
        const inline = brief.left >= tags.right && mark.right <= arrow.left + 1
        const stacked = Math.min(brief.top, mark.top) >= Math.max(title.bottom, tags.bottom) - 1
        const ok = fullLabels && sideBySide && visible(get('.evidence-label')) &&
          visible(get('.reading-title')) && visible(get('.reading-brief')) &&
          brief.right <= mark.left + 1 && mark.right <= innerWidth && arrow.right <= innerWidth &&
          (inline || stacked) && row.scrollWidth <= row.clientWidth + 1
        return ok ? [] : [{name:get('.reading-title').innerText, fullLabels, sideBySide, inline,
          stacked, title, tags, brief, mark, arrow}]
    })""")
    assert not broken, (page.viewport_size, broken[:2])


def check_navigation(page, visit, width):
    # A light first paint should not transfer every AI record. Moving to
    # either archive tab should load them once for both tables.
    requests = []

    def track_archive(request):
        if urlsplit(request.url).path == '/data/agent-radar.json':
            requests.append(request.url)

    page.on('request', track_archive)
    visit('/radar?view=agent&agentView=top')
    assert not requests, requests
    # The featured list must expose the earning mechanism at phone, tablet and
    # two-column widths, even before someone opens the details.
    featured = page.locator('.ledger-row .reading-brief').first
    if featured.count():
        expect(featured).to_be_visible()
        if width == 1280:
            original_size = page.viewport_size
            try:
                for w in (640, 641, 768, 1119, 1120):
                    page.set_viewport_size({'width': w, 'height': original_size['height']})
                    expect(featured).to_be_visible()
                    assert featured.evaluate("""el => {
                        const row = el.closest('.ledger-row');
                        const a = row.querySelector('.col-main').getBoundingClientRect();
                        const b = el.getBoundingClientRect();
                        const c = row.querySelector('.col-caret').getBoundingClientRect();
                        return b.left >= 0 && b.right <= c.left + 1 && c.right <= innerWidth &&
                          (b.top >= a.bottom - 1 || b.left >= a.right - 1);
                    }"""), w
            finally:
                page.set_viewport_size(original_size)
    page.locator('.subview-tabs [role="tab"]').first.click()
    rows = page.locator('.ledger-row')
    rows.first.wait_for()
    page.locator('.subview-tabs [role="tab"]').nth(2).click()
    rows.first.wait_for()
    page.remove_listener('request', track_archive)
    assert len(requests) == 1, requests
    print('PASS', width, 'on-demand archive, single transfer and reuse', flush=True)

    visit('/radar?view=agent&agentView=watch')
    rows.first.wait_for()
    original = rows.count()
    filters = page.locator('.subbar-controls [aria-haspopup="dialog"]')
    chip = page.get_by_role('button', name='国内个人可收款', exact=True)

    # Mentioning a payment method in a listing or a closed contest must
    # never give it a domestic-income checkmark. The empty state is useful.
    filters.click()
    chip.click()
    page.get_by_role('button', name=re.compile(r'查看\s*0\s*条结果')).click()
    page.locator('dialog[open]').wait_for(state='detached')
    page.wait_for_function("new URLSearchParams(location.search).get('cnPay')==='1'")
    expect(rows).to_have_count(0)
    visit('/radar?view=agent&agentView=watch&cnPay=1')
    expect(rows).to_have_count(0)
    page.get_by_role('button', name='查看国内收款渠道').click()
    expect(rows.filter(has_text='SkillPay').first).to_be_visible()
    domestic = {r['id'] for r in json.loads(Path('public/data/agent-radar.json').read_text())
                if r['lifecycle_stage'] == 'S1' and r['recommendation'] == 'priority' and r['money_direction'] == 'income'}
    assert set(rows.evaluate_all('els => els.map(el => el.dataset.rowId)')) <= domestic
    assert 'cnPay=1' in page.url

    visit('/radar?view=agent&agentView=watch')
    rows.first.wait_for()
    chip = page.locator('dialog[open]').get_by_role('button', name='已核规则', exact=True)
    filters.click()
    chip.click()
    page.get_by_role('button', name=re.compile(r'查看\s*\d+\s*条结果')).click()
    page.locator('dialog[open]').wait_for(state='detached')
    page.wait_for_function("new URLSearchParams(location.search).get('evidenceA')==='1'")
    filtered = rows.count()
    assert 0 < filtered == original, (filtered, original)
    page.reload(wait_until='networkidle')
    expect(rows).to_have_count(filtered)
    filters.click()
    expect(chip).to_have_attribute('aria-pressed', 'true')
    chip.click()
    page.keyboard.press('Escape')
    page.locator('dialog[open]').wait_for(state='detached')
    expect(rows).to_have_count(filtered)
    assert 'evidenceA=1' in page.url

    # In-page return keeps the list and selection. Browser Back also restores the sheet.
    for mode in ('link', 'browser'):
        selected = rows.first.get_attribute('data-row-id')
        rows.first.click()
        page.locator('.dossier-actions a[href^="/opportunities/"]:visible').first.click()
        page.wait_for_url(re.compile(r'/opportunities/'))
        if mode == 'link':
            page.locator('.archive-back-link').click()
        else:
            page.go_back(wait_until='domcontentloaded')
        page.wait_for_url(re.compile('/radar'))
        expect(rows).to_have_count(filtered)
        params = parse_qs(urlsplit(page.url).query)
        assert params.get('evidenceA') == ['1'] and params.get('selected') == [selected], params
        if mode == 'browser' and width < 1120:
            page.locator('dialog[open] .dossier-actions').wait_for()
            page.keyboard.press('Escape')
        page.locator('dialog[open]').wait_for(state='detached')
        expect(rows.first).to_have_attribute('aria-current', 'true')
        assert parse_qs(urlsplit(page.url).query).get('selected') == [selected]

    visit('/radar?view=human&category=human-cn')
    search = page.get_by_role('searchbox')
    assert search.bounding_box()['height'] >= 44
    for selector in ('.masthead-search .icon-box', '.search-kbd-hint'):
        hint = page.locator(selector)
        if hint.is_visible():
            rect = hint.bounding_box()
            page.mouse.click(rect['x'] + rect['width'] / 2, rect['y'] + rect['height'] / 2)
            expect(search).to_be_focused()
            search.blur()
    page.keyboard.press('Control+k')
    expect(search).to_be_focused()
    search.fill('Adobe')
    page.locator('.cross-tab-jumps button', has_text='海外机会').first.click()
    expect(search).to_have_value('Adobe')
    rows.filter(has_text='Adobe').first.wait_for()
    clear = page.get_by_role('button', name='清空搜索')
    box = clear.bounding_box()
    assert min(box['width'], box['height']) >= 44
    clear.click()
    expect(search).to_have_value('')
    assert page.locator('.dissolve-origin').count() == 0
    visit('/radar')
    page.locator('.page-btn').last.click()
    page.wait_for_function("new URLSearchParams(location.search).get('page')==='2'")
    assert page.locator('.ledger-row').first.get_attribute('aria-current') == 'true'

    # Simulate an interrupted region download. A retry must show the new region.
    def offline(route):
        route.fulfill(status=503, body='offline')

    visit('/radar?view=agent&agentView=top')
    route_pattern = '**/data/library/human-cn.json*'
    page.route(route_pattern, offline)
    page.locator('.primary-tabs button',has_text='个人机会').click()
    page.get_by_role('alert').wait_for()
    assert rows.count() == 0
    page.unroute(route_pattern, offline)
    page.get_by_role('button', name='重新加载').click()
    rows.filter(has_text='Xpert').first.wait_for()
    other_region = '**/data/library/human-global.json*'
    page.route(other_region, offline)
    search.fill('Pamela')
    retry_all = page.get_by_role('button', name='重试全库搜索')
    retry_all.wait_for()
    rows.filter(has_text='Xpert').first.wait_for()
    page.unroute(other_region, offline)
    retry_all.click()
    page.locator('.catalog-status').wait_for(state='detached')
    rows.filter(has_text='Xpert').first.wait_for()
    page.locator('.radar-directory-group summary').first.click()
    expect(page.locator('.radar-directory-group[open] .radar-directory-link').first).to_be_visible()

    # Recovery from a broken link keeps the typed term on the library page.
    missing = page.goto(urljoin(page.url, '/missing-archive'), wait_until='networkidle')
    assert missing.status == 404
    search.fill('Adobe')
    search.press('Enter')
    page.wait_for_url(re.compile(r'/radar\?.*q=Adobe'))
    expect(search).to_have_value('Adobe')
    rows.filter(has_text='Adobe').first.wait_for()
    check_fast_selection(page, visit, width)
    if width < 1120:
        check_saved_sheets(page, visit)
        visit('/radar?view=agent&agentView=watch')
        check_opportunity_lines(page)
    check_excerpts(page, visit)
    print('PASS', width, 'filters, history, cross-tab search, retry, pagination, index, 404 recovery', flush=True)


def check_excerpts(page, visit):
    visit('/radar?view=watchlist&category=human-global&selected=OBS-108')
    page.get_by_text('原链接的项目未入选本期，或不在当前筛选范围。',exact=True).wait_for()
    assert page.locator('[data-row-id="OBS-108"]').count() == 0
    visit('/radar?view=watchlist&category=human-global&q=Canonical')
    page.locator('[data-row-id="OBS-041"]').first.click()
    excerpt = page.locator('.dossier-sheet:visible .dossier-facts').first
    expect(excerpt).to_contain_text('Linux')
    assert r'\u003c' not in excerpt.inner_text()
    for key in ['AUD-HG-001', 'HG-041', 'OBS-041']:
        visit('/opportunities/' + key)
        body = page.locator('main').inner_text()
        for token in ['not_found', 'webpackJsonp', 'PrimaryNav-', '&rsquo;', '&mdash;', '--jobs-page-']:
            assert token not in body, (key, token)
    visit('/opportunities/HC-033')
    more = page.locator('.archive-audit-strip .archive-score-breakdown')
    more.locator('summary').press('Enter')
    expect(more).to_have_attribute('open', '')
    expect(more).to_contain_text('到账凭证')
    more.locator('summary').press('Space')
    expect(more).not_to_have_attribute('open', '')
    print('PASS clean excerpts and keyboard disclosure', flush=True)


def check_fast_selection(page, visit, width):
    visit('/radar?view=human&category=human-global')
    first_match = page.locator('.ledger-row', has_text='Adobe Stock').first
    expected = first_match.get_attribute('data-row-id')
    # Trigger both events in the same task so the test cannot accidentally
    # pass just because the test driver was slower than the debounce.
    first_match.evaluate("""row => {
      const field = document.querySelector('.masthead-search input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'Adobe Stock');
      field.dispatchEvent(new Event('input', {bubbles:true}));
      row.click();
    }""")
    page.wait_for_timeout(260)
    expect(first_match).to_have_attribute('aria-current', 'true')
    expect(page.get_by_role('button', name='加入收藏', exact=True)).to_be_visible()
    if width < 1120:
        expect(page.locator('dialog[open] h2')).to_contain_text('Adobe Stock')
        page.keyboard.press('Escape')
        page.locator('dialog[open]').wait_for(state='detached')
    expect(page.get_by_role('searchbox')).to_have_value('Adobe Stock')
    query = parse_qs(urlsplit(page.url).query)
    assert query.get('q') == ['Adobe Stock'] and query.get('selected') == [expected], query
    print('PASS', width, 'fast selection during a pending search and return', flush=True)


def check_saved_sheets(page, visit):
    visit('/radar?view=human&category=human-global')
    rows = page.locator('.ledger-row')
    sheet = page.locator('dialog[open]')
    for index in [0, 1]:
        row = rows.nth(index)
        row.click()
        sheet.get_by_role('button', name='加入收藏', exact=True).click()
        page.keyboard.press('Escape')
        sheet.wait_for(state='detached')
        expect(row).to_have_attribute('aria-current', 'true')
        expect(page.locator('.ledger-column')).to_have_attribute('data-picked', 'true')
        assert parse_qs(urlsplit(page.url).query).get('selected') == [row.get_attribute('data-row-id')]
    page.get_by_role('button', name='我的收藏', exact=True).click()
    expect(rows).to_have_count(2)
    for left in [1, 0]:
        rows.first.click()
        sheet.get_by_role('button', name='取消收藏', exact=True).click()
        sheet.wait_for(state='detached')
        expect(rows).to_have_count(left)
        page.wait_for_function("!new URLSearchParams(location.search).has('selected') && !history.state?.coordinateSheet")
        if left:
            page.go_forward(wait_until='domcontentloaded')
            page.wait_for_function("!history.state?.coordinateSheet && !new URLSearchParams(location.search).has('selected')")
            expect(sheet).to_have_count(0)
            expect(rows).to_have_count(1)
    expect(page.get_by_text('还没有收藏', exact=True)).to_be_visible()
    print('PASS phone bookmark, dismiss, selected row, removal and empty state', flush=True)


def check_motion(browser, base):
    page = browser.new_page(viewport={'width': 1280, 'height': 860}, reduced_motion='no-preference')
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base + '/') else route.abort())
    page.add_init_script("""
      window.umami = {track() {}};
      window.effects = [];
      document.addEventListener('animationstart', event => effects.push(event.animationName), true);
      document.addEventListener('transitionstart', event => {
        if (event.target.matches('.hero-horizon-fade') && event.propertyName === 'opacity') effects.push('sky');
        if (event.target.matches('.liquid-tail, .segmented-thumb')) {
          effects.push(event.target.className + ':' + event.propertyName);
        }
      }, true);
      new MutationObserver(records => {
        for(const change of records) for(const node of change.addedNodes) {
          if (node.classList?.contains('dissolve-origin')) effects.push('dissolve');
        }
      }).observe(document, {subtree: true, childList: true});
    """)
    page.goto(base + '/', wait_until='networkidle')
    page.evaluate('document.fonts.ready')
    # The landing page needs only the common heading and Latin glyphs.
    assert page.evaluate("""() => {
      const faces = [...document.fonts].filter(f => f.family.includes('Jihui Display'));
      const paths = performance.getEntriesByType('resource').map(r => new URL(r.name).pathname);
      return faces.filter(f => f.status === 'loaded').length === 2 &&
        ['sc', 'latin'].every(s => paths.some(p => p.includes('/display-' + s + '.'))) &&
        !paths.some(p => p.includes('/display-records.'));
    }""")
    page.mouse.move(930, 300)
    assert not page.locator('.river-optics, .river-droplet').count()
    page.evaluate('effects.length = 0')
    page.locator('.landing-primary-cta').first.hover()
    if page.evaluate("CSS.supports('offset-path: inset(0 round 12px)') && matchMedia('(hover:hover) and (pointer:fine)').matches"):
        page.wait_for_function("effects.includes('run-edge')")
    rail = page.locator('.landing-s1-band .segmented-rail')
    rail.locator('button').first.press('ArrowRight')
    expect(rail.locator('button').nth(1)).to_have_attribute('aria-pressed', 'true')
    page.wait_for_function("effects.includes('segmented-thumb:transform')")
    rail.locator('button').nth(1).press('Home')
    expect(rail.locator('button').first).to_be_focused()
    for theme in ('dark', 'light'):
        page.evaluate('effects.length = 0')
        page.locator('.theme-toggle').click()
        expect(page.locator('html')).to_have_attribute('data-theme', theme)
        assert page.locator('html').get_attribute('data-mirror') is None
        page.wait_for_function("effects.includes('sky')")
        page.wait_for_function("() => !document.querySelector('.hero-horizon-fade').getAnimations({subtree:true}).length")
    # A second physical click must reach the button during the first change.
    pos = page.locator('.theme-toggle').bounding_box()
    for theme in ('dark', 'light', 'dark', 'light'):
        page.mouse.click(pos['x'] + pos['width']/2, pos['y'] + pos['height']/2)
        assert page.locator('html').get_attribute('data-theme') == theme
    expect(page.locator('.theme-toggle')).to_have_attribute('aria-pressed', 'false')
    page.goto(base + '/radar', wait_until='networkidle')
    stack = page.locator('.stack-cover')
    if stack.count():
        expect(stack.first.locator('.stack-map .stack-point')).to_have_count(3)
        assert stack.first.locator('.stack-map .stack-current').evaluate(
            "line => line.getBBox().width > 0 && !performance.getEntriesByType('resource').some(r => r.name.includes('glacial-river'))")
        stack.click()
        expect(page.locator('.step-stack ol li').first).to_be_visible()
        page.wait_for_function("effects.includes('unfold-paper') && effects.includes('trace-course') && effects.includes('mark-point')")
        stack.click()
    page.locator('[aria-label="加入收藏"]:visible').first.click()
    page.wait_for_function("effects.includes('island-in') && effects.includes('jelly')")
    page.locator('[aria-label="取消收藏"]:visible').first.click()
    page.wait_for_function("effects.includes('dissolve') && effects.includes('island-out')")
    page.wait_for_function("!document.querySelector('.dissolve-origin, .feedback-pill, .feedback-island:popover-open')")
    assert not errors, errors
    print('PASS photo fade, rapid theme changes, sliding underline, no lens, edge, keyboard, stack, island, bookmark, particle cleanup', flush=True)
    page.close()
