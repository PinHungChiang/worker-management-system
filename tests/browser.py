import os
# Team WMS, 6 December 2026. Run against a build using localhost:3001 as the Auth URL.
# Synthetic sessions and API fixtures isolate the UI. Each viewport tests all roles.
# Assertions check the controls, record visibility and horizontal overflow.
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
    for width in [390, 1280]:
        for role in ['hr','manager','pending']:
            p = browser.new_page(viewport={'width':width,'height':850})
            p.set_default_timeout(3000)
            u = dict(id='abc',role=role,team='Sales',email='test@example.org')
            worker = dict(id='1',full_name='Alex Doe',job_title='Analyst',team='Sales',active=True,work_email='alex@example.org')
            p.route('**/auth/v1/token*',lambda r:r.fulfill(json=dict(access_token='mock',refresh_token='mock',expires_in=3600,token_type='bearer',user=u)))
            p.route('**/api/me',lambda r:r.fulfill(json=u))
            p.route('**/api/workers?*',lambda r:r.fulfill(json=dict(workers=[worker],hasMore=False)))
            p.goto('http://localhost:3001')
            p.locator('[type=email]').fill(u['email'])
            p.locator('[type=password]').fill('TestPassword123')
            p.get_by_role('button',name='Sign in',exact=True).click()
            if role=='pending':
                p.get_by_text('Access is pending',exact=False).wait_for()
                assert p.get_by_text('Alex Doe').count()==0
            else:
                p.locator('text=Alex Doe').nth(0 if width<768 else 1).wait_for()
                assert p.get_by_role('button',name='Add worker').is_visible()==(role=='hr')
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
            print(width,role,'PASS')
            p.close()
