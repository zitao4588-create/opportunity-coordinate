"""Exercise migrated bookmarks and filters on a local build with Chrome."""
import os
import json
from pathlib import Path
from urllib.parse import quote
from playwright.sync_api import sync_playwright, expect
from ui_interactions import check_opportunity_lines


def check_audiences(page, base):
    manifest = json.loads(Path('public/data/manifest.json').read_text())
    count = manifest['totals']['opportunities']
    per_page = manifest['page_size']
    widths = (320, 360, 375, 390, 430, 560, 640, 768, 781, 830, 871, 920, 1024, 1119, 1120, 1160, 1280, 1440)
    all_rows = {}
    palettes = {}
    for index in range(1 + (count + per_page - 1) // per_page):
        url = '/#picks' if not index else '/radar?view=all&page=' + str(index)
        page.goto(base + url, wait_until='networkidle')
        rows = page.locator('.opportunity-line')
        expected = min(per_page, count - (index - 1) * per_page) if index else manifest['totals']['featured']
        expect(rows).to_have_count(expected)
        tags = dict(rows.evaluate_all("""rows => rows.map(row =>
          [row.dataset.rowId || row.parentElement.dataset.pick,
           [...row.querySelectorAll('.audience-tag, .evidence-label')].map(el => el.innerText)])"""))
        if index:
            assert not all_rows.keys() & tags.keys()
            all_rows.update(tags)
        else:
            home = tags
        for theme in ('light', 'dark'):
            if page.locator('html').get_attribute('data-theme') != theme:
                page.locator('.theme-toggle').click()
            expect(page.locator('html')).to_have_attribute('data-theme',theme)
            inks = page.locator('.audience-tag').evaluate_all("""labels =>
              [...new Set(labels.map(el => {
                const style = getComputedStyle(el)
                return [style.color, style.backgroundColor].join('/')
              }))]""")
            assert len(inks) == 1 and inks[0] == palettes.setdefault(theme, inks[0]), inks
            for width in widths:
                page.set_viewport_size({'width': width, 'height': 844})
                check_opportunity_lines(page)
        print('PASS', url, expected, 'rows at', len(widths), 'widths, both themes', flush=True)
    assert palettes['light'] != palettes['dark']
    assert len(all_rows) == count
    assert all(all_rows.get(code) == labels for code, labels in home.items())
    print('PASS', len(home), 'home entries match the audience and feedback in the library', flush=True)

def check_personal(page, base):
    page.goto(base + '/#picks', wait_until='networkidle')
    ids = ('HG-049', 'HG-057')
    def ordinary_rows(expected):
        for code in ids:
            expect(page.locator(f'[data-pick="{code}"] .s1-row-trigger')).to_have_count(expected)
    featured = json.loads(Path('public/data/manifest.json').read_text())['totals']['featured']
    expect(page.locator('.s1-row-trigger')).to_have_count(featured)
    expect(page.locator('.s1-header-row nav, .creator-guides')).to_have_count(0)
    for code in ids:
        ordinary_rows(1)
        path = '/opportunities/' + code
        row = page.locator(f'[data-pick="{code}"]')
        expect(row.locator('.evidence-mark')).to_have_attribute('data-voice','规则')
        row.locator('.s1-row-trigger').click()
        expect(row.locator('.pick-facts')).to_contain_text('中国大陆未列入')
        row.locator(f'.s1-detail-link[href="{path}"]').click()
        page.wait_for_url(base + path)
        expect(page.locator('.archive-spec-grid').first).to_contain_text('大陆')
        page.go_back(wait_until='networkidle')
        expect(row).to_be_visible()
    controls = page.locator('.pick-controls')
    for label in ('国内机会', '国内 AI', '海外 AI', '海外机会'):
        controls.locator('button', has_text=label).click()
        ordinary_rows(int(label == '海外机会'))
    controls.locator('select').select_option(label='内容创作者')
    ordinary_rows(1)
    controls.locator('.pick-voices').click()
    ordinary_rows(0)
    controls.locator('.pick-voices').click()
    ordinary_rows(1)
    # Inspect the actual first four anchors. Do not open merchant URLs or
    # follow redirects; a tracking click would contaminate attribution.
    targets = json.loads(Path('app/data/outbound-tools.json').read_text())
    for tool in targets[:4]:
        slug = tool['slug']
        target = page.locator(f'#tools a[data-tool="{slug}"]')
        expect(target).to_have_attribute('href', tool['affiliate_url'])
        assert 'sponsored' in target.get_attribute('rel').split()
        res = page.request.get(base + '/go/' + slug, max_redirects=0)
        assert res.status == 302 and res.headers['location'] == tool['affiliate_url'], slug
    assert page.request.get(base + '/go/bad-slug',max_redirects=0).status == 404
    print('PASS',page.viewport_size['width'],'regular picks, creator and feedback filters, details, tools, 302 and 404',flush=True)
    def visit(query):
        page.goto(base + '/radar?' + query, wait_until='networkidle')
    visit('view=all')
    library = page.locator('.reading-controls')
    library.get_by_label('适合谁').select_option(label='内容创作者')
    creator_rows = page.locator('.ledger-row.opportunity-line')
    expect(creator_rows.locator('[data-voice="规则"]').first).to_be_visible()
    feedback = library.get_by_role('button', name='只看真人反馈')
    feedback.click()
    expect(feedback).to_have_attribute('aria-pressed','true')
    expect(creator_rows.locator('[data-voice="规则"]')).to_have_count(0)
    expect(creator_rows.first).to_be_visible()
    expect(creator_rows.locator('[data-audience="内容创作者"]')).to_have_count(creator_rows.count())
    feedback.click()
    expect(creator_rows.locator('[data-voice="规则"]').first).to_be_visible()
    for code in ['HG-049', 'HG-057']:
        visit('view=risk&selected=' + code)
        expect(page.locator(f'[data-row-id="{code}"]')).to_have_attribute('aria-current', 'true')
        if page.viewport_size["width"] < 1120:
            page.locator(f'[data-row-id="{code}"]').click()
        expect(page.locator('.dossier-facts:visible').first).to_contain_text('大陆')
    visit('view=all&audience=' + quote('内容创作者') + '&q=' + quote('押金'))
    jump = page.locator('.cross-tab-jumps button',has_text='避坑记录').first
    expect(jump.locator('strong')).to_have_text('2')
    jump.click()
    expect(page.locator('.ledger-row')).to_have_count(2)
    assert 'audience=' not in page.url
    for query, code in [('推特','HG-049'), ('油管','HG-057')]:
        visit('view=all&q=' + quote(query))
        expect(page.locator('.ledger-row').first).to_have_attribute('data-row-id',code)
    print('PASS',page.viewport_size['width'],'old risk links, eligibility, cross-tab counts and aliases',flush=True)

if __name__ == '__main__':
    base = 'http://127.0.0.1:3728'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width':1280,'height':844},reduced_motion='reduce')
        page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base + '/') else route.abort())
        check_audiences(page,base)
        page.close()
        for width in (390,1280):
            page = browser.new_page(viewport={'width':width,'height':844},reduced_motion='reduce')
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base + '/') else route.abort())
            check_personal(page,base)
            page.close()
        browser.close()
