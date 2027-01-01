"""Check the offline release with Chromium touch events, then reload the logbook."""
from pathlib import Path
from playwright.sync_api import sync_playwright

def test():
    with sync_playwright() as runner:
        browser=runner.chromium.launch(channel='chrome',headless=True,args=['--mute-audio'])
        phone=browser.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True,offline=True)
        errors=[]
        phone.on('pageerror',lambda e:errors.append(str(e)))
        phone.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
        phone.goto(Path('../../outputs/丰城建设路夜市-第2阶段世界地理版.html').resolve().as_uri(),wait_until='domcontentloaded')
        phone.wait_for_selector('#load',state='hidden',timeout=40000)
        assert phone.evaluate('typeof window.sim==="undefined"')
        from coast_walk import beach
        beach(phone)
        phone.locator('#touch [data-key=KeyM]').tap()
        phone.locator('#fishTrip').tap()
        panel=phone.locator('.ahud-root')
        phone.locator('.ahud-root[data-phase=bite]').wait_for(timeout=15000)
        # A finger press is held between touchStart and touchEnd.
        client=phone.context.new_cdp_session(phone)
        box=phone.locator('#reelTouch').bounding_box()
        point=dict(x=box['x']+box['width']/2,y=box['y']+box['height']/2)
        for _ in range(12):
            client.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[point]))
            phone.wait_for_function("""()=>document.querySelector('.ahud-root').dataset.phase==='caught'||
                (document.querySelector('.ahud-root').dataset.phase==='reel'&&parseInt(document.querySelector('[data-el=tensVal]').textContent)>=68)""",timeout=6600)
            client.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
            if panel.get_attribute('data-phase')=='caught':break
            phone.wait_for_function("parseInt(document.querySelector('[data-el=tensVal]').textContent)<33",timeout=3200)
        assert panel.get_attribute('data-phase')=='caught'
        name=phone.locator('[data-el=fishName]').inner_text()
        phone.wait_for_timeout(950)
        phone.screenshot(path='../fishing-touch-catch.jpg',quality=92)
        phone.locator('#sellTouch').tap()
        assert phone.locator('[data-el=bagCount]').inner_text()=='0尾'
        phone.locator('#fishControls [data-key=KeyQ]').tap()
        phone.wait_for_selector('body:not(.fishing)',state='attached')
        phone.wait_for_selector('#money',state='visible')
        phone.reload(wait_until='domcontentloaded')
        phone.wait_for_selector('#load',state='hidden',timeout=40000)
        phone.locator('#touch [data-key=KeyM]').tap()
        phone.locator('#fishBook').tap()
        assert name in phone.locator('#species .known').inner_text()
        assert phone.locator('#fishSale').is_disabled()
        assert not errors, errors
        print('TOUCH PASS',name,'tap, hold, release, sale, record across reload, no HTTP',flush=True)
        browser.close()

if __name__=='__main__':test()
