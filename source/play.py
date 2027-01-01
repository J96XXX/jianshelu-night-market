from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,time
p=sync_playwright().start()
import os
browser={'executable_path':os.environ['CHROME']} if os.getenv('CHROME') else {'channel':'chrome'}
b=p.chromium.launch(**browser,headless=True,args=['--mute-audio','--enable-unsafe-swiftshader'])
page=b.new_page(viewport=dict(width=1366,height=768),offline=True)
page.on('pageerror',lambda e: print('ERROR',e,flush=True))
page.on('console',lambda m: print(m.type,m.text[:2000],flush=True) if m.type in ('warning','error') else None)
page.on('request',lambda r: print('NETWORK',r.url[:120]) if r.url.startswith('http') else None)
t=time.time()
page.goto(Path('../hero-v2-check.html' if '--check' in sys.argv else '../../outputs/丰城建设路夜市-GTA全面优化版.html').resolve().as_uri(),wait_until='domcontentloaded')
page.wait_for_selector('#load',state='hidden',timeout=30000)
print('loaded',time.time()-t,flush=True)
def snap(name,wait=360):
 page.wait_for_timeout(wait)
 page.screenshot(path='../'+name+'.jpg',quality=92,timeout=15000)
 print(name,page.locator('#hud').inner_text().replace('\n',' ')[:180],flush=True)
def press(key):page.keyboard.press(key)
def hold(key,tm):
 page.keyboard.down(key)
 page.wait_for_timeout(tm)
 page.keyboard.up(key)
def fps():
 print('fps',page.evaluate("""async()=>{let t=performance.now();for(let i=0;i<45;i++)await new Promise(requestAnimationFrame);return 45000/(performance.now()-t)}"""),flush=True)
try:
 exec(Path(sys.argv[1]).read_text(encoding='utf-8'))
finally:
 b.close()
 p.stop()

