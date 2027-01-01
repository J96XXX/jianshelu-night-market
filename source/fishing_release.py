"""Offline black-box acceptance on the exact release HTML."""
assert page.evaluate("typeof window.sim==='undefined'")
def wait_phase(name):
    page.wait_for_selector('.ahud-root[data-phase="'+name+'"]:not(.ahud-hidden)',timeout=20000)
def number(sel):
    return int(''.join(x for x in page.locator(sel).inner_text() if x.isdigit()))
errors=[]
page.on('pageerror',lambda error:errors.append(str(error)))
page.on('request',lambda req:errors.append(req.url) if req.url.startswith('http') else None)
start=number('#money')
from coast_walk import beach,return_street
beach(page)
press('y')
wait_phase('wait')
snap('fishing-start',120)
wait_phase('bite')
snap('fishing-bite',80)
page.keyboard.down('e')
wait_phase('reel')
for i in range(12):
    page.wait_for_function("""()=>document.querySelector('.ahud-root').dataset.phase!=='reel'||parseInt(document.querySelector('[data-el=tensVal]').textContent)>=69""",timeout=9000)
    page.keyboard.up('e')
    if page.locator('.ahud-root').get_attribute('data-phase')!='reel':break
    if i==0:snap('fishing-reel',80)
    page.wait_for_function("""()=>parseInt(document.querySelector('[data-el=tensVal]').textContent)<33""",timeout=3000)
    page.keyboard.down('e')
wait_phase('caught')
snap('fishing-landed',1100)
price=number('[data-el=fishPrice]')
assert number('[data-el=bagCount]')==1 and 6<=price<=58
print('Caught',page.locator('[data-el=fishName]').inner_text(),price,flush=True)
press('b')
press('b')
assert number('[data-el=bagCount]')==0
press('q')
page.wait_for_selector('#money',state='visible')
assert number('#money')==start+price
press('m')
page.locator('#fishBook').click()
assert page.locator('#species .known').count()==1
page.locator('#fishTrip').click()
wait_phase('wait')
for w,h in [(390,844),(720,500),(1024,640),(1366,768)]:
    page.set_viewport_size(dict(width=w,height=h))
    assert page.evaluate("""()=>{
        const b=document.querySelector('.ahud-panel').getBoundingClientRect()
        return b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight+1&&b.top>0
    }"""),(w,h)
    if w==390:snap('fishing-mobile',80)
press('q')
return_street(page,True)
assert number('#money')==start+price
assert not errors,errors
print('FISHING RELEASE PASS input, wallet, collection, four viewports and return',flush=True)
