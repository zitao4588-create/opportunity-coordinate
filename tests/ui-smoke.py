"""Run after npm run build with Python Playwright and local Chromium."""
import json, os, signal, subprocess, shutil, time
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
from ui_interactions import check_navigation, check_motion, check_opportunity_lines

base = 'http://127.0.0.1:3719'
tool_feedback = json.loads(Path('app/data/tool-feedback.json').read_text())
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
    with urlopen(base + '/data/manifest.json') as response:
        totals = json.load(response)['totals']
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
            if width == 320:
                visit('/opportunities/HG-036')
                amounts = page.locator('.archive-spec-cell .inline-measure')
                assert amounts.count() >= 2
                assert amounts.evaluate_all("""nodes => nodes.every(node => {
                    const rects = node.getClientRects();
                    return rects.length === 1 && rects[0].left >= 0 && rects[0].right <= innerWidth;
                })""")
                print('PASS', width, 'currency values and time units stay together', flush=True)
                visit('/radar?view=agent&agentView=pitfall')
                page.locator('[data-row-id="AG-NEW-015"]').first.click()
                deadline = page.locator('dialog[open] .inline-measure', has_text='2027 年 1 月 9 日')
                deadline.first.wait_for()
                assert deadline.count() >= 1
                assert deadline.evaluate_all("""nodes => nodes.every(node => {
                    const rects = node.getClientRects();
                    return rects.length === 1 && rects[0].left >= 0 && rects[0].right <= innerWidth;
                })""")
                print('PASS', width, 'data export deadlines stay together in the drawer', flush=True)
                visit('/radar?view=agent&agentView=pitfall')
                page.locator('[data-row-id="AG-026"]').first.click()
                actions = page.locator('dialog[open] .dossier-actions')
                actions.wait_for()
                assert actions.evaluate("""node => {
                    const buttons = [...node.children];
                    const boxes = buttons.map(el => el.getBoundingClientRect());
                    return boxes.length === 3 && buttons[0].matches('a[href^="/opportunities/"]') &&
                      buttons[1].matches('a[href^="https://"]') && buttons[2].matches('button[aria-pressed]') &&
                      boxes.every(b => b.left >= 0 && b.right <= innerWidth && b.width >= 44 && b.height >= 44) &&
                      boxes[0].bottom <= Math.min(boxes[1].top, boxes[2].top) &&
                      Math.abs(boxes[1].top - boxes[2].top) <= 3 && boxes[1].right <= boxes[2].left;
                }""")
                visit('/opportunities/AG-NEW-004')
                assert '按居住地审核' in page.locator('.archive-meta-line').inner_text()
                assert '全自动按次或订阅收款' not in ' '.join(page.locator('.archive-spec-grid').all_inner_texts())
                visit('/opportunities/HG-027#feedback')
                hours = page.locator('#feedback .inline-measure', has_text='至少十小时')
                assert hours.count() >= 1
                assert hours.first.evaluate("node => node.getClientRects().length === 1")
            visit('/')
            assert page.locator('.intent-links a').count() == 6
            assert page.locator('.intent-links a').first.inner_text() == '小白入门'
            assert page.locator('.intent-links a').last.get_attribute('href') == '#tools'
            assert page.locator('.landing-footer-summary time').evaluate('''el => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const text = range.getBoundingClientRect();
              return text.height <= parseFloat(getComputedStyle(el).fontSize) * 1.6
                && text.left >= 0 && text.right <= innerWidth;
            }''')
            assert page.locator('#tools [role=group] button').all_inner_texts() == ['全部','国内','国外']
            def inspect_directory(names, promoted):
                area = page.locator('#tools')
                assert not area.locator('.tool-commercial').count()
                for label in ['广告','佣金合作','本站可能','跨境收款','Payoneer','Wise','PingPong']:
                    assert label not in area.inner_text()
                assert area.locator('[data-tool]').evaluate_all('links => links.map(l=>l.dataset.tool)') == names
                assert area.locator('[rel~=sponsored]').evaluate_all('links => links.map(l=>l.dataset.tool)') == promoted
                assert area.locator('[data-tool]:has(.tool-disclosure)').evaluate_all('links => links.map(l=>l.dataset.tool)') == promoted
                assert area.locator('[data-tool]').evaluate_all('''links => links.every(link => {
                    const rect = s => link.querySelector(s).getBoundingClientRect();
                    const name = rect('.tools-ledger-name'), action = rect('.tools-ledger-badge'), use = rect('.tools-ledger-use');
                    return link.protocol === 'https:' && link.host !== location.host && link.target === '_blank'
                      && name.right <= action.left + 0.5 && name.bottom <= use.top + 0.5
                      && name.left >= 0 && action.right <= innerWidth && use.right <= innerWidth
                      && use.height <= parseFloat(getComputedStyle(link.querySelector('.tools-ledger-use')).lineHeight) + 1
                      && link.scrollWidth <= link.clientWidth + 1;
                })'''),(width,names)
            def check_feedback(slugs):
                before = page.evaluate('calls.filter(c => c[0] === "tool_click").length')
                for slug in slugs:
                    link = page.locator('#tools [data-tool="' + slug + '"]')
                    trigger = link.locator('..').locator('.tool-feedback-trigger')
                    entry = tool_feedback.get(slug)
                    assert trigger.count() == int(bool(entry))
                    if not entry:
                        continue
                    assert trigger.evaluate('''el => {
                        const area = el.closest('.tool-entry');
                        const box = s => area.querySelector(s).getBoundingClientRect();
                        const button = el.getBoundingClientRect();
                        return !el.closest('a') && button.left >= box('.tools-ledger-badge svg').right
                          && button.right <= innerWidth && button.height >= 40;
                    }'''), (width, slug)
                    trigger.press('Enter')
                    dialog = page.locator('#tools dialog[open]')
                    dialog.wait_for()
                    assert link.locator('strong').inner_text() in dialog.get_attribute('aria-label')
                    assert dialog.locator('.tool-feedback-note a').evaluate_all(
                        'links => links.map(a => a.href)') == [n['url'] for n in entry['notes']]
                    assert dialog.locator('.tool-feedback-limit p').inner_text() == entry['limit']
                    assert not dialog.locator('[data-event]').count()
                    page.keyboard.press('Escape')
                    dialog.wait_for(state='hidden')
                    assert trigger.evaluate('el => document.activeElement === el')
                assert before == page.evaluate('calls.filter(c => c[0] === "tool_click").length')
            domestic = ['aliyun', 'tencent-cloud', 'qoder', 'workbuddy', 'trae', 'cloudbase', 'cherry-studio', 'astrbot']
            abroad = ['fiverr', 'google-cloud', 't3-code', 'orca', 'pi', 'hermes-agent', 'supabase', 'vercel', 'cloudflare']
            featured_tools = domestic[:3] + abroad[:1]
            inspect_directory(featured_tools + domestic[3:] + abroad[1:], featured_tools)
            assert '云小站' in page.locator('#tools [data-tool="aliyun"]').inner_text()
            page.locator('#tools button', has_text='国内').click()
            inspect_directory(domestic, ['aliyun', 'tencent-cloud', 'qoder'])
            check_feedback(domestic)
            assert not page.locator('.landing-pitfall-status, .river-optics').count()
            assert page.locator('.landing-pitfall-row').evaluate_all('''rows => rows.every(row => {
              const [title, why, arrow] = row.children;
              if (row.children.length !== 3 || !title.textContent || !why.textContent) return false;
              const box = why.getBoundingClientRect(), target = arrow.getBoundingClientRect();
              return box.right <= target.left && title.getBoundingClientRect().right <= target.left
                && box.height <= parseFloat(getComputedStyle(why).lineHeight) + 1;
            })''')
            page.locator('#tools button', has_text='国外').click()
            inspect_directory(abroad, ['fiverr'])
            check_feedback(abroad)
            page.locator('#tools button', has_text='国内').click()
            inspect_directory(domestic, ['aliyun', 'tencent-cloud', 'qoder'])
            assert page.locator('.river-light').is_hidden()
            page.locator('.theme-toggle').click()
            assert page.locator('html').get_attribute('data-theme') == 'dark'
            assert page.locator('html').get_attribute('data-mirror') is None
            page.reload(wait_until='networkidle')
            assert page.locator('.theme-toggle').get_attribute('aria-pressed') == 'true'
            page.locator('.theme-toggle').click()
            for kind in ['tool_click','correction_click']:
                page.locator('a[data-event="'+kind+'"]').first.click()
                assert emitted(kind), kind
            for index, path in enumerate(['/radar?view=all&audience=' + quote('小白友好'), '/radar?view=all&audience=' + quote('内容创作者'), '/radar?view=agent&agentView=top', '/radar?view=human&category=human-cn', '/radar?view=all&type=' + quote('推荐佣金')]):
                page.locator('.intent-links a').nth(index).click()
                page.wait_for_url(base + path)
                if index == 2 and not has_top:
                    page.get_by_text('当前分类下没有匹配条目').wait_for()
                elif index == 4:
                    page.locator('.ledger-row', has_text='阿里云').first.wait_for()
                    page.locator('.ledger-row', has_text='腾讯云').first.wait_for()
                    page.locator('.ledger-row', has_text='Fiverr').first.wait_for()
                    page.locator('.ledger-row', has_text='Apify').first.wait_for()
                else:
                    page.locator('.ledger-row').first.wait_for()
                visit('/')
            for tab_label in ['国内机会', '海外机会', '国内 AI', '海外 AI']:
                page.locator('button', has_text=tab_label).first.click()
                assert page.locator('.s1-row-item').count() >= 1, (width, tab_label)
            page.locator('button', has_text='全部精选').first.click()
            assert page.locator('.s1-row-trigger').count() == totals['featured'] > 6
            for channel in ('字节 Xpert','ExpertHub','TalentsAI','晓天睿士','SkillPay'):
                assert page.locator('.s1-row-trigger', has_text=channel).count() == 1, (width, channel)
            assert page.locator('.landing-pitfall-row',has_text='押金').count() >= 1
            assert page.locator('[data-pick="HC-039"] .audience-tag').all_inner_texts() == ['内容创作者', '小白友好']
            assert page.locator('.s1-row-trigger .evidence-mark').count() == totals['featured']
            accounts = page.locator('.s1-row-trigger .evidence-mark:not([data-voice="规则"])').count()
            assert 'Pamela' in page.locator('[data-pick="HC-033"] .evidence-mark').text_content()
            audience = page.locator('.reader-select select')
            audience.select_option(label='设计师')
            matches = page.locator('.s1-row-trigger')
            assert matches.count() > 0
            assert matches.locator('.audience-tag[data-audience="设计师"]').count() == matches.count()
            audience.select_option(value='')
            assert matches.count() == totals['featured']
            check_opportunity_lines(page)
            page.locator('.pick-voices').click()
            assert 0 < page.locator('.s1-row-trigger').count() == accounts < totals['featured']
            assert not page.locator('.s1-row-trigger [data-voice="规则"]').count()
            featured = page.locator('[data-pick="HC-033"]')
            first_row = featured.locator('.s1-row-trigger')
            first_row.click()
            assert not featured.locator('.accordion-collapse').evaluate('el=>el.inert')
            assert 'Pamela' in featured.locator('.voice-preview').inner_text()
            assert '零' in featured.locator('.pick-facts').inner_text()
            assert featured.locator('.field-routes li').count() == 3
            tabs = featured.locator('.earning-routes button')
            tabs.nth(1).click()
            assert featured.locator('.field-routes li:visible').count() == 1
            assert tabs.nth(1).inner_text() in featured.locator('.field-routes li:visible').inner_text()
            assert featured.locator('.s1-quickstart-steps li').count() == 3
            compare = featured.locator('.shared-account').get_attribute('href')
            assert 'view=all' in compare and 'Pamela' in compare
            first_row.click()
            assert featured.locator('.accordion-collapse').evaluate('el=>el.inert')
            page.locator('.pick-voices').click()
            page.get_by_text('亲历反馈与到账记录',exact=True).first.click()
            page.wait_for_url(base + '/cases')
            page.get_by_text('返回机会库',exact=True).click()
            page.wait_for_url(base + '/radar')
            if width in (390, 1280):
                visit(compare)
                page.locator('.ledger-row[data-row-id="HC-037"]').wait_for()
                ids = page.locator('.ledger-row[data-row-id]').evaluate_all('nodes => nodes.map(n=>n.dataset.rowId).sort()')
                assert ids == ['HC-033','HC-034','HC-036','HC-037'], (width, ids)
                visit('/opportunities/HC-036#feedback')
                assert page.locator('.shared-account').get_attribute('href') == compare
                assert '原文中的新人活动没有计入报酬' in page.locator('.field-list').inner_text()
            visit('/opportunities/AG-NEW-001')
            for source in ['official','evidence']:
                page.locator('a[data-source="'+source+'"]').first.click()
                assert page.evaluate('(s)=>calls.some(([n,d])=>n==="source_click" && d.source_type===s)',source)
            page.locator('.archive-audit-strip .archive-score-breakdown summary').click()
            page.locator('.archive-audit-strip .archive-score-breakdown[open]').wait_for()
            assert '网址检查' in page.locator('.archive-audit-strip .archive-score-breakdown').inner_text()
            assert '到账凭证' in page.locator('.archive-audit-strip .archive-score-breakdown').inner_text()
            page.get_by_text('查看证据等级和案例记录', exact=True).click()
            page.wait_for_url(base + '/cases')
            page.get_by_text('如何读懂证据等级').wait_for()
            visit('/cases')
            with urlopen(base + '/data/verified-cases.json') as response:
                cases = json.load(response)
            assert page.locator('.casebook article').count() == len(cases)
            if not cases:
                assert '目前没有通过复核的交易凭证' in page.locator('body').inner_text()
            assert page.locator('.case-notes li').count() >= 2
            for level in range(6):
                page.locator('.casebook-level-item').nth(level).click()
                assert page.locator('#level-note strong').inner_text().startswith('L'+str(level))
            visit('/radar?view=agent&agentView=top')
            if has_top:
                page.locator('.ledger-row').first.wait_for()
            else:
                page.get_by_text('当前分类下没有匹配条目').wait_for()
            if width >= 1120:
                chip = page.get_by_text('国内可收款',exact=True).first
                chip.click()
                assert emitted('filter_apply')
                chip.click()
                page.locator('.dossier-audit-details summary').first.click()
                page.locator('.dossier-audit-details[open]').first.wait_for()
                assert '参考链接' in page.locator('.dossier-audit-details').first.inner_text()
            if width in (390, 1280):
                check_navigation(page, visit, width)
            visit('/radar?view=watchlist&selected=OBS-168')
            page.get_by_text('原链接的项目未入选本期，或不在当前筛选范围。',exact=True).wait_for()
            assert not page.locator('.ledger-row[aria-current=true]').count()
            page.get_by_text('查看全部入选机会', exact=True).first.click()
            page.locator('.ledger-row').first.wait_for()
            assert page.locator('.primary-tabs .tab-glide-indicator').get_attribute('data-ready') == 'true'
            visit('/radar?view=agent&agentView=ended')
            assert 'view=risk' in page.url
            assert page.locator('.subview-tabs .tab-glide-indicator').get_attribute('data-ready') == 'true'
            visit('/radar?view=watchlist&selected=OBS-038')
            assert 'view=risk' in page.url
            assert page.locator('[data-row-id="OBS-038"]').get_attribute('aria-current') == 'true'
            visit('/radar')
            check_opportunity_lines(page)
            page.locator('button',has_text='个人机会').first.click()
            assert emitted('tab_switch')
            page.get_by_placeholder('搜全库平台 / 关键词').fill('Adobe')
            page.locator('.cross-tab-jumps button',has_text='海外机会').first.click()
            page.locator('.ledger-row',has_text='Adobe').first.click()
            page.locator('[aria-label="加入收藏"]:visible').first.click()
            page.locator('[aria-label="取消收藏"]:visible').first.wait_for()
            assert emitted('save_toggle') and emitted('opportunity_open')
            page.wait_for_function('calls.some(c=>c[0]==="search_used")')
            assert 'Adobe' not in page.evaluate('JSON.stringify(calls)')
            for token in ['not_found','eligible_in_principle']:
                assert token not in page.locator('body').inner_text()
            visit('/opportunities/HC-033#feedback')
            assert page.locator('#feedback .field-list li').count() >= 3
            assert '未核对个人流水' in page.locator('#feedback').inner_text()
            assert page.locator('#feedback [data-kind="受阻"] a').get_attribute('href').startswith('https://x.com/')
            assert page.locator('#feedback').evaluate('el=>el.getBoundingClientRect().top >= 0')
            visit('/opportunities/HC-029')
            assert '押金' in page.locator('.archive-pitfall-banner').inner_text()
            assert page.locator('#feedback .field-list li').count() >= 2
            assert not errors, errors
            print('PASS',width,'home, tools, correction, detail, sources, radar, Adobe, favorite, local analytics, cases',flush=True)
            page.close()
        check_motion(browser, base)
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
        for tool in domestic + abroad:
            if tool == abroad[0]:
                edge.locator('#tools button', has_text='国外').click()
            with edge.expect_response(lambda res, t=tool: res.url.endswith('/metrics/qa-tool_click--' + t + '--home')):
                edge.locator('#tools [data-tool="' + tool + '"]').click()
        with edge.expect_response(lambda res: res.url.endswith('/metrics/qa-correction_click')):
            edge.locator('a[data-event="correction_click"]').first.click()
        edge.locator('[data-pick="HC-041"] .s1-row-trigger').click()
        with edge.expect_response(lambda res: res.url.endswith('/metrics/qa-tool_click--fiverr--pick')):
            edge.locator('[data-pick="HC-041"] .pick-tool').click()
        edge.goto(base+'/opportunities/AG-NEW-007#verify-events', wait_until='networkidle')
        with edge.expect_response(lambda res: res.url.endswith('/metrics/qa-tool_click--tencent-cloud--detail')):
            edge.locator('.archive-tools-list [data-tool="tencent-cloud"]').click()
        edge.goto(base+'/opportunities/AG-NEW-001#verify-events', wait_until='networkidle')
        with edge.expect_response(lambda res: res.url.endswith('/metrics/qa-source_click')):
            edge.locator('a[data-source="evidence"]').first.click()
        edge.goto(base+'/radar?view=agent&agentView=top#verify-events', wait_until='networkidle')
        edge.get_by_text('国内可收款',exact=True).first.click()
        edge.locator('button',has_text='个人机会').first.click()
        edge.get_by_placeholder('搜全库平台 / 关键词').fill('Adobe')
        edge.locator('.cross-tab-jumps button',has_text='海外机会').first.click()
        edge.locator('.ledger-row',has_text='Adobe').first.click()
        edge.locator('[aria-label="加入收藏"]:visible').first.click()
        edge.wait_for_load_state('networkidle')
        edge.wait_for_timeout(500)
        print('Edge checks',counts,flush=True)
        expected = {'qa-'+k for k in ['filter_apply','tab_switch','search_used','opportunity_open','save_toggle','tool_click','source_click','correction_click']}
        assert {record[0].split('--')[0] for record in counts} == expected
        assert sum(record[0].startswith('qa-tool_click--') for record in counts) == len(domestic) + len(abroad) + 2
        assert all(status==204 and not body and not cookie and ref in (None,base+'/')
                   for _,status,body,ref,cookie in counts)
        print('PASS 8 isolated same-origin event counts', flush=True)
        edge.close()
        browser.close()
finally:
    if server.poll() is None:
        os.killpg(server.pid,signal.SIGTERM)
        server.wait(timeout=10)
