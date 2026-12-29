"""Opens the built page at phone and laptop sizes and looks for layout breaks.
Run: npm run build:single && python3 scripts/check_layout.py  (needs: pip install playwright)
"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
page_url = (root / 'dist-single' / 'index.html').as_uri()
shots = root / 'dist-single' / 'shots'
shots.mkdir(exist_ok=True)

long_name = 'Shri Venkateshwara Sampoorna ' * 8 + 'Private Limited'
no_spaces = 'Averyveryverylongnamewithoutanyspaces' * 6
def acc(i, y, r, p, unit='lakhs'):
    return dict(id=f'LONG-FILING-ID-{i:05}', form='Accounts', filed=f'{y+1}-10-30', financial_year=f'{y}-{(y+1)%100:02}', unit=unit, revenue=r, profit=p)
big = [acc(i, 1990 + i, 1000 * 1.2 ** i, (-1) ** i * 80 * 1.2 ** i, 'crores') for i in range(35) if i != 9]
big += [dict(id=f'LONG-FILING-ID-{100+i:05}', form='Director joined', filed=f'{1995 + i % 25}-06-15', name=no_spaces if i % 9 == 0 else f'Person {i}') for i in range(150)]
big += [dict(id=f'LONG-FILING-ID-{900+i:05}', form='Loan repaid', filed='2015-06-15', lender=no_spaces, amount_inr=10**9 + i) for i in range(14)]
stress = {
    'sample': None,
    'long-spaced-name': dict(company=long_name, filings=big),
    'long-unbroken-name': dict(company=no_spaces, filings=big),
}
failed = 0
with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, data in stress.items():
        for width, height in [(320, 640), (360, 740), (390, 844), (768, 1024), (1366, 768), (1920, 1080)]:
            page = browser.new_page(viewport=dict(width=width, height=height))
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(page_url)
            if data:
                page.get_by_role('button', name='Open another file').click()
                page.get_by_label('Or paste the JSON').fill(json.dumps(data))
                page.get_by_role('button', name='Show the story').click()
            page.evaluate("document.fonts.ready.then(() => 1)")
            page.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
            wide = page.evaluate("document.documentElement.scrollWidth - innerWidth")
            # Text cut off or sticking out, ignoring the chart, which may scroll sideways on purpose.
            out = page.evaluate("""[...document.querySelectorAll('main *, header *, footer *')].filter(e => !e.closest('.chart-scroll, thead, svg')
                && e.getBoundingClientRect().right > innerWidth + 1).length""")
            clash = page.evaluate("""(() => { let n = 0; for (const c of document.querySelectorAll('.columns')) {
                const v = [...c.querySelectorAll('.value')].map(e => e.getBoundingClientRect())
                for (let i = 1; i < v.length; i++) if (v[i-1].right > v[i].left + .5 && Math.abs(v[i-1].top - v[i].top) < 14) n++ } return n })()""")
            clash += page.evaluate("[...document.querySelectorAll('.year')].filter(e => e.scrollWidth > e.clientWidth).length")
            chart_top = page.evaluate("document.querySelector('.columns').getBoundingClientRect().top + scrollY")
            chart_fits = page.evaluate("(e => e.scrollWidth <= e.clientWidth)(document.querySelector('.chart-scroll'))")
            ok = wide <= 0 and out == 0 and clash == 0 and not errors
            if name == 'sample': ok = ok and chart_fits
            failed += not ok
            print('PASS' if ok else 'FAIL', f'{name} {width}x{height}: page overflow {max(wide,0)}px, elements outside {out}, touching labels {clash}, errors {len(errors)}, chart starts at {chart_top:.0f}px')
            page.screenshot(path=shots / f'{name}-{width}-full.png', full_page=True)
            page.evaluate("document.querySelectorAll('details').forEach(d => d.open = false); scrollTo(0,0)")
            page.screenshot(path=shots / f'{name}-{width}.png')
            page.close()
    browser.close()
print(f'{failed} failed')
sys.exit(1 if failed else 0)
