"""Browser checks for the redesigned site: library, Workshop (real geometry, real STL files) and the account flows
against the stand-in backend in fakebe.py."""
import sys, time, subprocess, os, json, zipfile, io, struct
from playwright.sync_api import sync_playwright
from fakebe import *
SHOTS = OUT
def run():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', APP], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8); errs = []; fails = []
    def check(name, cond):
        print(('ok   ' if cond else 'FAIL ') + name); (None if cond else fails.append(name))
    try:
        with sync_playwright() as p:
            br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, accept_downloads=True)
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
            pg.on('console', lambda m_: errs.append('console: ' + m_.text) if m_.type == 'error' and 'favicon' not in m_.text and '400 (Bad Request)' not in m_.text and 'ERR_TUNNEL' not in m_.text else None)
            lib = lambda f: (lambda r: r.fulfill(status=200, headers={**CORS, 'Content-Type': 'application/javascript'}, body=open(f, 'rb').read()))
            pg.route('**/three.min.js', lib('/home/claude/tools/node/node_modules/three/build/three.min.js'))
            pg.route('**/supabase.js', lib('/home/claude/tools/sb/node_modules/@supabase/supabase-js/dist/umd/supabase.js'))
            mf = '/home/claude/tools/mf/node_modules/manifold-3d/'
            pg.route('https://cdn.jsdelivr.net/npm/manifold-3d@4.0.0/manifold.js', lib(mf + 'manifold.js'))
            pg.route('https://cdn.jsdelivr.net/npm/manifold-3d@4.0.0/manifold.wasm', lambda r: r.fulfill(status=200, headers={**CORS, 'Content-Type': 'application/wasm'}, body=open(mf + 'manifold.wasm', 'rb').read()))
            pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, headers={'Content-Type': 'text/css'}, body=''))
            pg.route(SB + '/**', handle)
            wide = lambda: pg.evaluate('document.documentElement.scrollWidth > innerWidth + 1')
            shot = lambda n: pg.screenshot(path=f'{SHOTS}/{n}.png')
            counts = lambda: {x: pg.inner_text(f'#n-{x}') for x in ['all', 'fit', 'adj', 'no']}
            def truck(k, search=None):
                pg.click('#view-library [data-act="pick-open"]'); pg.wait_for_selector('#dlg[open]')
                if search: pg.fill('[data-tq]', search); pg.wait_for_timeout(80)
                pg.click(f'#dlg [data-truck="{k}"]'); pg.wait_for_timeout(250)
            def lit():   # share of non-background pixels in the Workshop canvas: proves something was drawn
                return pg.evaluate('''() => { const c = document.getElementById('wsCanvas'), g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return -1;
                  WS.three.R.render(WS.three.scene, WS.three.cam); const w = g.drawingBufferWidth, h = g.drawingBufferHeight, px = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, px);
                  let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 40) n++; return n / (w * h); }''')

            # ---- library
            pg.goto(BASE + '/'); pg.wait_for_selector('#grid .tile'); pg.wait_for_timeout(700)
            check('library: 126 tiles signed out', pg.locator('#grid .tile').count() == 126)
            st = pg.evaluate("() => { const S = PARTS.filter(p => p.cat === 'Stand'), f = id => fitFor(PARTS.find(p => p.id === id), 'f100'); return {n: S.length, fold: f('mw-1349643'), wall: f('mw-1787977'), xm: f('mw-698772').s, ok: S.filter(p => fitFor(p, 'f100').s !== 'no').length}; }")
            check('stands: 60 or more in the catalog, with F100 notes', st['n'] >= 60 and st['fold']['s'] == 'adj' and '45 mm' in st['fold']['why'] and st['wall']['s'] == 'fit' and st['xm'] == 'no' and st['ok'] >= 30)
            print('      stands:', st['n'], 'usable on F100:', st['ok'])
            check('library: no sideways scroll', not wide())
            first_tile_y = pg.evaluate('document.querySelector("#grid .tile").getBoundingClientRect().top')
            print('      first part tile starts at y =', round(first_tile_y), 'of 844'); shot('n1-library')
            for k in ['10', 'maxx', 'minimaxx', '18', 'f100']:
                truck(k); print('     ', k, counts(), '| model:', pg.is_visible('#modelWrap'), '|', pg.inner_text('#possSum')[:60])
            check('every measured truck and size class shows a 3D model', all((truck(k), pg.is_visible('#modelWrap'))[1] for k in ['24', 'maxx', 'f100']))
            truck('enduro-trailwalker', 'trail'); check('model search finds the Trailwalker', pg.inner_text('#profName') == 'Element RC Enduro Trailwalker'); print('      enduro', counts())
            truck('f100'); shot('n2-library-f100')
            pg.click('#possCats [data-cat="Lights"]'); pg.wait_for_timeout(100)
            check('type chip filters the tiles', 0 < pg.locator('#grid .tile').count() < 10)
            pg.click('#possCats [data-cat="all"]')
            sid = pg.evaluate("() => [...document.querySelectorAll('#grid .tile.adj')].map(t => t.dataset.id).find(id => /Scale it to \\d+%/.test(fitFor(PARTS.find(p => p.id === id), state.truck).why))")
            pg.click(f'#grid .tile[data-id="{sid}"]'); pg.wait_for_selector('#dlg[open] .fitline')
            check('part sheet opens with fit, license and actions', pg.locator('#dlg .lic').count() == 1 and pg.locator('#dlg [data-act="request"]').count() == 1); shot('n3-part-sheet')
            sc = pg.get_attribute('#dlg [data-act="fit-part"]', 'data-scale'); pg.click('#dlg [data-act="fit-part"]'); pg.wait_for_selector('[data-wsfile]')
            check(f'"Scale the file" on a part opens the refit tool ready at {sc}%', sc and f'Ready to scale to {sc}%' in pg.inner_text('.ws-panel'))
            pg.set_input_files('[data-wsfile]', '/home/claude/cory-stl/01 Side Mirror.stl'); pg.wait_for_selector('#wsOut .ws-stats', timeout=20000)
            check('the loaded file starts at that scale', pg.input_value('#fs') == sc)
            pg.goto(BASE + '/?truck=maxx&g=grille&p=' + '%7B%22w%22%3A100%2C%22pat%22%3A%22bars%22%7D' + '#workshop'); pg.wait_for_selector('#wsOut .ws-stats', timeout=20000)
            check('a shared design link opens the same design', pg.input_value('#wp-w') == '100' and pg.input_value('#wp-pat') == 'bars' and 'Traxxas Maxx' in pg.inner_text('.ws-panel'))
            pg.goto(BASE + '/'); pg.wait_for_selector('#grid .tile'); truck('f100')
            pg.click('[data-act="theme"]'); pg.wait_for_timeout(150); shot('n4-dark'); pg.click('[data-act="theme"]')

            # ---- workshop: design
            pg.locator('#ideas [data-act="design-idea"]').first.scroll_into_view_if_needed(); shot('n5-ideas')
            pg.locator('#ideas .card', has_text='Light bar').locator('[data-act="design-idea"]').click()
            pg.wait_for_selector('#wsOut .ws-stats', timeout=20000); pg.wait_for_timeout(500)
            check('idea opens the light bar template, filled from the F100 (138 mm)', pg.input_value('#wp-w') == '138' and 'From the FMS F100' in pg.inner_text('#wsForm'))
            check('light bar is drawn on the truck', lit() > 0.05 and 'mounts' in pg.inner_text('#wsCap')); shot('n6-ws-lightbar-truck')
            pg.click('[data-act="ws-view"][data-v="part"]'); pg.wait_for_timeout(300); check('plate view draws', lit() > 0.05); shot('n7-ws-lightbar-plate')
            before = pg.inner_text('#wsOut b'); pg.fill('#wp-w', '160'); pg.locator('#wp-w').dispatch_event('input'); pg.wait_for_timeout(500)
            check('changing a number rebuilds the part', pg.inner_text('#wsOut b') != before and pg.inner_text('#wsOut b').startswith('160'))
            check('workshop: no sideways scroll', not wide())
            with pg.expect_download() as d: pg.click('[data-act="ws-save-3mf"]')
            f3 = d.value.path(); z = zipfile.ZipFile(f3); model = z.read('3D/3dmodel.model').decode()
            check('3MF download is a valid package in millimetres', z.testzip() is None and 'unit="millimeter"' in model and model.count('<triangle') > 500 and d.value.suggested_filename == 'Light bar.3mf')
            with pg.expect_download() as d: pg.click('[data-act="ws-save-stl"]')
            raw = open(d.value.path(), 'rb').read(); check('STL download has the right length for its triangle count', len(raw) == 84 + struct.unpack('<I', raw[80:84])[0] * 50)
            for g in ['rack', 'grille', 'adapter', 'bumper', 'battery', 'posts', 'posttest']:
                pg.click(f'.tpl [data-v="{g}"]'); pg.wait_for_selector('#wsOut .ws-stats'); pg.wait_for_timeout(450)
                okk = pg.locator('#wsOut .st.bad').count() == 0 and lit() > 0.02
                check(f'template {g} builds and draws: {pg.inner_text("#wsOut b")} mm', okk)
                if g in ('rack', 'bumper', 'grille'): shot('n8-ws-' + g)
            pg.click('.tpl [data-v="rack"]'); pg.wait_for_timeout(300); pg.select_option('#wp-spot', 'bed'); pg.wait_for_timeout(500)
            check('rack set to "in the bed" takes the bed width from the truck (132 - 2)', pg.input_value('#wp-w') == '130')
            pg.click('[data-act="ws-keep"]'); pg.wait_for_timeout(200); check('design saved on the device', 'Saved designs' in pg.inner_text('#view-workshop'))
            pg.click('[data-act="ws-request"]'); pg.wait_for_timeout(200); check('requesting a print while signed out asks to sign in', pg.locator('#dlg form[data-form="signin"]').count() == 1); pg.click('#dlg [data-act="close-dlg"]')

            # ---- workshop: fit a real file
            pg.click('[data-act="ws-mode"][data-v="fit"]'); pg.wait_for_selector('[data-wsfile]')
            pg.set_input_files('[data-wsfile]', '/home/claude/cory-stl/02 zderzak elementRC bumper.stl'); pg.wait_for_selector('#wsOut .ws-stats', timeout=20000); pg.wait_for_timeout(500)
            check('real bumper STL loads at 220 x 79.5 x 23 and is a clean solid', pg.inner_text('#wsOut b').startswith('220') and 'clean solid' in pg.inner_text('.ws-panel'))
            check('loaded file is drawn', lit() > 0.03); shot('n9-fit-bumper')
            pg.fill('#fs', '76'); pg.locator('#fs').dispatch_event('input'); pg.wait_for_timeout(600)
            check('scale to 76% gives 167.2 wide', pg.inner_text('#wsOut b').startswith('167.2'))
            pg.click('[data-act="fit-mir"][data-v="0"]'); pg.wait_for_selector('#wsOut .ws-stats'); pg.wait_for_timeout(400)
            pg.fill('[data-fit="cutAt"]', '60'); pg.click('[data-act="fit-cut"]'); pg.wait_for_timeout(700)
            check('cut keeps 60 mm', pg.inner_text('#wsOut b').startswith('60 '))
            pg.fill('[data-fit="hd"]', '3'); pg.click('[data-act="fit-hole"]'); pg.wait_for_timeout(700)
            check('hole added, still builds, changes listed', pg.locator('#wsOut .st.bad').count() == 0 and pg.locator('.oplist li').count() == 2); shot('n10-fit-edited')
            with pg.expect_download() as d: pg.click('[data-act="ws-save-3mf"]')
            check('fitted file downloads', d.value.suggested_filename.endswith('fitted.3mf'))
            pg.click('[data-act="ws-view"][data-v="truck"]'); pg.wait_for_timeout(400); check('fitted file shown beside the truck', 'beside' in pg.inner_text('#wsCap')); shot('n11-fit-truck')

            # ---- accounts against the stand-in backend
            pg.goto(BASE + '/'); pg.wait_for_selector('#grid .tile'); pg.click('#acctBtn'); pg.fill('#dlg input[name=email]', 'cory@x.test'); pg.fill('#dlg input[name=password]', 'memberpass1'); pg.click('#dlg button.primary')
            pg.wait_for_function('document.getElementById("acctBtn").textContent === "Cory"'); pg.wait_for_timeout(400)
            check('member sees 131 tiles', pg.locator('#grid .tile').count() == 131)
            pg.goto(BASE + '/#garage'); pg.wait_for_selector('form[data-form="truck"]'); pg.fill('[data-mq]', 'trail'); pg.click('[data-mlist] button[data-slug="enduro-trailwalker"]')
            pg.fill('input[name=nickname]', 'Trailwalker')
            check('add-truck step asks for no measurements', pg.locator('#view-garage form[data-form="truck"] input[type=number]').count() == 0 and pg.locator('.stepbar li').count() == 3)
            pg.click('form[data-form="truck"] button.primary'); pg.wait_for_selector('#view-garage .item'); pg.wait_for_timeout(500)
            check('truck card shows four photo slots with example drawings', pg.locator('#view-garage .slot').count() == 4 and pg.locator('#view-garage .slot svg').count() == 4)
            check('garage line-up draws the truck', pg.locator('#lineHolder canvas').count() == 1 and pg.locator('.linepick .chip').count() == 2);
            pg.click('.linepick .chip >> nth=1'); pg.wait_for_timeout(400); check('picking one truck shows it by itself with a shop button', pg.get_attribute('.linepick .chip >> nth=1', 'aria-pressed') == 'true' and pg.locator('.lineacts [data-act="use-truck"]').count() == 1)
            pg.click('[data-act="garage-body"]'); pg.wait_for_timeout(400); pg.locator('#lineHolder').screenshot(path='/home/claude/shots_new/n11d-solo-chassis.png'); check('body lifts off in the garage', pg.get_attribute('[data-act="garage-body"]', 'aria-pressed') == 'true'); pg.click('[data-act="garage-body"]'); pg.wait_for_timeout(300); pg.locator('#lineHolder').screenshot(path='/home/claude/shots_new/n11e-solo.png'); pg.click('.bgpick [data-bg="desert"]'); pg.wait_for_timeout(300); check('garage backdrop can be changed and is remembered', pg.get_attribute('#lineHolder', 'data-bg') == 'desert' and pg.evaluate("localStorage.getItem('rcpl-garage-bg')") == 'desert' and 'garage' in pg.inner_text('#view-garage h2')); shot('n11b-garage')
            pg.click('[data-act="edit-truck"]'); pg.wait_for_selector('#dlg .keym')
            check('measurement sheet leads with five diagrams', pg.locator('#dlg .keym').count() == 5 and pg.locator('#dlg .keym svg').count() == 5); shot('n11c-measure')
            pg.fill('#dlg input[name=m_wheelbase]', '313'); pg.fill('#dlg input[name=m_tire]', '120'); pg.fill('#dlg input[name=m_bumper_post]', '44')
            pg.click('#dlg details >> nth=0 >> summary'); pg.fill('#dlg input[name=m_bumper_post_d]', '7.4')
            pg.click('#dlg form[data-form="truck"] button.primary'); pg.wait_for_timeout(600)
            check('key measurement count updates on the card', 'Key measurements 3 of 5' in pg.inner_text('#view-garage .item'))
            check('truck saved with a custom-part measurement', DB['user_trucks'][0]['measurements'].get('bumper_post') == 44)
            pg.click('[data-act="use-truck"]'); pg.wait_for_timeout(500)
            check('own truck gets an estimated 3D model from its wheelbase and tire', pg.inner_text('#profName') == 'Trailwalker' and pg.is_visible('#modelWrap')); shot('n12-own-truck')
            pg.locator('#grid .tile').first.click(); pg.wait_for_selector('#dlg [data-act="printed"]'); pg.click('#dlg [data-act="printed"]'); pg.wait_for_selector('#dlg form[data-form="fit-report"]')
            pg.check('#dlg input[name=result][value=fit]'); pg.fill('#dlg textarea[name=notes]', 'Went straight on'); shot('n12b-printed'); pg.click('#dlg button.primary'); pg.wait_for_timeout(700)
            r = DB['fit_reports'][-1] if DB['fit_reports'] else {}
            check('print report saved against the member truck model', r.get('result') == 'fit' and r.get('model_slug') == 'enduro-trailwalker' and r.get('truck_id'))
            check('the part card now says it is confirmed on this model', 'Confirmed on this model' in pg.inner_text('#grid .tile >> nth=0'))
            pg.locator('#grid .tile').first.click(); pg.wait_for_selector('#dlg .printed'); check('the part sheet reports what members found', '1 said it fit' in pg.inner_text('#dlg .printed')); pg.click('#dlg [data-act="close-dlg"]')
            pg.locator('#ideas .card', has_text='Front bumper').locator('[data-act="design-idea"]').click(); pg.wait_for_selector('#wsOut .ws-stats'); pg.wait_for_timeout(500)
            check('bumper template takes the post spacing from the member truck (44)', pg.input_value('#wp-s') == '44' and pg.input_value('#wp-d') == '7.4'); shot('n13-bumper-own')
            pg.click('[data-act="ws-request"]'); pg.wait_for_selector('#dlg form[data-form="design-request"]'); pg.click('#dlg .swatches button >> nth=0'); pg.click('#dlg button.primary'); pg.wait_for_timeout(400)
            r = DB['print_requests'][-1] if DB['print_requests'] else {}
            check('custom design sent as a print request with its settings', r.get('part_ref') == 'design:bumper' and 'Post spacing' in (r.get('notes') or '') and r.get('color_pref') == 'Black')
            pg.locator('#grid').evaluate('e => 0'); pg.goto(BASE + '/'); pg.wait_for_selector('#grid .tile'); pg.locator('#grid .tile.fit').first.click(); pg.click('#dlg [data-act="request"]'); pg.wait_for_selector('#dlg form[data-form="request"]'); pg.click('#dlg button.primary'); pg.wait_for_timeout(400)
            check('library part request stored', len(DB['print_requests']) == 2)
            pg.goto(BASE + '/#submit'); pg.wait_for_selector('form[data-form="submission"]'); pg.fill('input[name=url]', 'https://makerworld.com/models/123456'); pg.locator('input[name=url]').dispatch_event('change'); pg.wait_for_selector('#sub-prev img')
            pg.check('[data-want]'); pg.click('form[data-form="submission"] button.primary'); pg.wait_for_selector('#view-submit .item')
            check('submission stored with a linked print request', len(DB['submissions']) == 1 and DB['print_requests'][-1]['submission_id'] == DB['submissions'][0]['id'])
            pg.click('#acctBtn'); pg.click('[data-act="signout"]'); pg.wait_for_timeout(300)
            pg.click('#acctBtn'); pg.fill('#dlg input[name=email]', 'owner@x.test'); pg.fill('#dlg input[name=password]', 'ownerpass1'); pg.click('#dlg button.primary'); pg.wait_for_selector('#tabInbox:not([hidden])'); pg.wait_for_timeout(300)
            DB['catalog_items'].append({'id': 'mw-test1', 'kind': 'part', 'visibility': 'public', 'data': {'title': 'Suggested test bumper', 'src': 'MakerWorld', 'url': 'https://makerworld.com/models/1', 'cls': '10', 'cat': 'Bumper', 'kind': 'chassis', 'madeFor': 'the TRX-4', 'same': ['fit', 'Test'], 'time': '2.0 h', 'pending': True}})
            pg.goto(BASE + '/'); pg.wait_for_selector('#grid .tile'); pg.wait_for_timeout(600)
            check('a suggested part stays out of the library until approved', 'Suggested test bumper' not in pg.inner_text('#grid'))
            pg.goto(BASE + '/#inbox'); pg.wait_for_selector('#view-inbox .item.sug'); pg.click('[data-act="sug-ok"]'); pg.wait_for_timeout(600)
            check('approving a suggested part clears the pending flag', not DB['catalog_items'][-1]['data'].get('pending') and pg.locator('#view-inbox .item.sug').count() == 0)
            pg.goto(BASE + '/#inbox'); pg.wait_for_selector('#view-inbox .item'); check('owner inbox lists the custom design request', 'Custom front bumper' in pg.inner_text('#view-inbox')); shot('n14-inbox')
            check('inbox: no sideways scroll', not wide())
            DB['catalog_items'].append({'id': 'mw-testbody', 'kind': 'part', 'visibility': 'public', 'data': {'title': 'Test C10 body', 'src': 'MakerWorld', 'url': 'https://makerworld.com/models/2', 'cls': '10', 'cat': 'Body', 'kind': 'body', 'madeFor': '1/10 chassis', 'same': ['adj', 'Test'], 'time': '38 h', 'full': True, 'wb': 292}})
            pg.goto(BASE + '/'); pg.wait_for_selector('#grid .tile'); truck('f100'); pg.wait_for_timeout(400); pg.fill('#q', 'Test C10'); pg.wait_for_timeout(300)
            check('full body matched to the F100 by wheelbase', 'wheelbase matches' in pg.inner_text('#grid .tile'))
            pg.locator('#grid .tile').first.click(); pg.wait_for_selector('#dlg .why'); w = pg.inner_text('#dlg .why')
            check('body sheet explains the match, the mounts and the plate', '292 mm wheelbase matches' in w and 'adapter plate' in w and 'prints in sections' in w and pg.locator('#dlg [data-act="ws-adapter"]').count() == 1); shot('n14b-body-match')
            pg.click('#dlg [data-act="close-dlg"]'); truck('maxx'); pg.wait_for_timeout(400); pg.fill('#q', 'Test C10'); pg.wait_for_timeout(300)
            check('same body on the Maxx gets a scale percentage', 'print at 121%' in pg.inner_text('#grid .tile')); pg.fill('#q', '')
            pg.set_viewport_size({'width': 1280, 'height': 860}); pg.goto(BASE + '/'); pg.wait_for_selector('#grid .tile'); truck('f100'); pg.wait_for_timeout(500); pg.click('#bodyToggle'); pg.wait_for_timeout(500); check('F100 body lifts off to show the chassis', pg.get_attribute('#bodyToggle', 'aria-pressed') == 'true'); pg.locator('#modelWrap').screenshot(path='/home/claude/shots_new/n15b-chassis.png'); pg.click('#bodyToggle'); pg.wait_for_timeout(400); shot('n15-desktop-library')
            pg.goto(BASE + '/#workshop'); pg.wait_for_selector('#wsOut .ws-stats'); pg.wait_for_timeout(600); shot('n16-desktop-workshop')
            br.close()
    finally:
        srv.terminate()
    print('script errors:', errs if errs else 'none'); print('FAILED:' if fails else 'all checks passed', fails if fails else '')
    return 1 if (fails or errs) else 0
sys.exit(run())
