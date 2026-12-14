"""Run after npm run build with Python Playwright and local Chromium."""
import json, os, signal, subprocess, shutil, time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

base = 'http://127.0.0.1:3719'
server = subprocess.Popen(['node_modules/.bin/vinext', 'start',
    '--hostname', '127.0.0.1', '--port', '3719'],
    start_new_session=True, env={**os.environ, 'WRANGLER_SEND_METRICS':'false'})
try:
    for _ in range(80):
        if server.poll() is not None:
            raise RuntimeError('server unavailable')
        try:
            with urlopen(base + '/data/manifest.json', timeout=1) as response:
                assert response.status == 200
            break
        except OSError:
            time.sleep(.25)
    else:
        raise RuntimeError('failed to start preview')
    with urlopen(base + '/data/top10.json') as response:
        has_top = bool(json.load(response))
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'))
        for width in [375, 390, 1280, 320]:
            page = browser.new_page(viewport={'width':width, 'height':844}, reduced_motion='reduce')
            page.set_default_timeout(6000)
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base + '/') else route.abort())
            errors = []
            page.on('pageerror', lambda err: errors.append(str(err)))
            page.add_init_script("""
              window.calls = [];
              window.umami = {track:(name,data) => calls.push([name,data])};
              document.addEventListener('click',ev=>{
                if(ev.target.closest('a[data-event]')) ev.preventDefault()
              },true)
            """)
            def visit(path):
                result = page.goto(base+path,wait_until='networkidle')
                assert result.status == 200, (path,result.status)
                overflow = page.evaluate('document.documentElement.scrollWidth - innerWidth')
                assert overflow <= 1, (width,path,overflow)
                assert not errors, errors
            def emitted(name):
                return page.evaluate('(name)=>calls.some(c=>c[0]===name)',name)
            visit('/')
            assert page.locator('.intent-links a').count() == 3
            for kind in ['tool_click','correction_click']:
                page.locator('a[data-event="'+kind+'"]').first.click()
                assert emitted(kind), kind
            for index, path in enumerate(['/radar?view=agent&agentView=top', '/radar?view=human&category=human-cn', '/opportunities/AUD-HG-001']):
                page.locator('.intent-links a').nth(index).click()
                page.wait_for_url(base + path)
                if index == 0 and not has_top:
                    page.get_by_text('当前分类下没有匹配条目').wait_for()
                elif index == 2:
                    page.locator('h1', has_text='n8n').first.wait_for()
                else:
                    page.locator('.ledger-row').first.wait_for()
                visit('/')
            for tab_label in ['真人 · 国内', '真人 · 海外']:
                page.get_by_role('radio', name=tab_label).click() if page.get_by_role('radio', name=tab_label).count() else page.locator('button', has_text=tab_label).first.click()
                assert page.locator('.s1-row-item').count() >= 1, (width, tab_label)
            page.locator('button', has_text='AI 自动赚钱').first.click()
            page.get_by_text('入驻、成交与到账记录',exact=True).first.click()
            page.wait_for_url(base + '/cases')
            page.get_by_text('返回机会库',exact=True).click()
            page.wait_for_url(base + '/radar')
            visit('/opportunities/AG-NEW-001')
            for source in ['official','evidence']:
                page.locator('a[data-source="'+source+'"]').first.click()
                assert page.evaluate('(s)=>calls.some(([n,d])=>n==="source_click" && d.source_type===s)',source)
            page.get_by_text('查看证据等级和案例记录', exact=True).click()
            page.wait_for_url(base + '/cases')
            page.get_by_text('如何读懂证据等级').wait_for()
            visit('/cases')
            with urlopen(base + '/data/verified-cases.json') as response:
                cases = json.load(response)
            assert page.locator('.casebook article').count() == len(cases)
            if not cases:
                assert '暂无通过复核的案例' in page.locator('body').inner_text()
            visit('/radar')
            if has_top:
                page.locator('.ledger-row').first.wait_for()
            else:
                page.get_by_text('当前分类下没有匹配条目').wait_for()
            if width >= 1120:
                chip = page.get_by_text('国内可收款',exact=True).first
                chip.click()
                assert emitted('filter_apply')
                chip.click()
            page.locator('button',has_text='真人远程接单').first.click()
            assert emitted('tab_switch')
            page.get_by_placeholder('搜全库平台 / 关键词').fill('Upwork')
            page.locator('.ledger-row',has_text='Upwork').first.click()
            page.locator('[aria-label="加入收藏"]:visible').first.click()
            page.locator('[aria-label="取消收藏"]:visible').first.wait_for()
            assert emitted('save_toggle') and emitted('opportunity_open')
            page.wait_for_function('calls.some(c=>c[0]==="search_used")')
            assert 'Upwork' not in page.evaluate('JSON.stringify(calls)')
            for token in ['not_found','eligible_in_principle']:
                assert token not in page.locator('body').inner_text()
            assert not errors, errors
            print('PASS',width,'home, tools, correction, detail, sources, radar, Upwork, favorite, local analytics, cases',flush=True)
            page.close()
        edge = browser.new_page(viewport={'width':1280, 'height':840}, reduced_motion='reduce')
        edge.set_default_timeout(7000)
        edge.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base+'/') else route.abort())
        edge.add_init_script("""document.addEventListener('click',event=>{
          if(event.target.closest('a[data-event]')) event.preventDefault()
        },true)""")
        counts = []
        def capture(res):
            if res.url.startswith(base+'/metrics/'):
                counts.append((res.url.split('/')[-1], res.status, res.request.post_data,
                               res.request.headers.get('referer'),res.request.headers.get('cookie')))
        edge.on('response',capture)
        edge.goto(base+'/#verify-events', wait_until='networkidle')
        for kind in ['tool_click','correction_click']:
            edge.locator('a[data-event="'+kind+'"]').first.click()
        edge.wait_for_load_state('networkidle')
        edge.goto(base+'/opportunities/AG-NEW-001#verify-events', wait_until='networkidle')
        edge.locator('a[data-source="evidence"]').first.click()
        edge.goto(base+'/radar#verify-events', wait_until='networkidle')
        edge.get_by_text('国内可收款',exact=True).first.click()
        edge.locator('button',has_text='真人远程接单').first.click()
        edge.get_by_placeholder('搜全库平台 / 关键词').fill('Upwork')
        edge.locator('.ledger-row',has_text='Upwork').first.click()
        edge.locator('[aria-label="加入收藏"]:visible').first.click()
        edge.wait_for_load_state('networkidle')
        edge.wait_for_timeout(500)
        print('Edge checks',counts,flush=True)
        expected = {'qa-'+k for k in ['filter_apply','tab_switch','search_used','opportunity_open','save_toggle','tool_click','source_click','correction_click']}
        assert {record[0] for record in counts} == expected
        assert all(status==204 and not body and not cookie and ref in (None,base+'/')
                   for _,status,body,ref,cookie in counts)
        print('PASS 8 isolated same-origin event counts', flush=True)
        edge.close()
        browser.close()
finally:
    if server.poll() is None:
        os.killpg(server.pid,signal.SIGTERM)
        server.wait(timeout=10)
