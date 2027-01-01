"""Run through play.py --check. Only initial positioning uses the debug bridge."""
ev=page.evaluate
errors=[]
page.on('pageerror',lambda e:errors.append(str(e)))
page.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
def wait(expr):
    page.wait_for_function(expr,timeout=24000)
def phase(s):
    wait("sim.state.fishing?.phase==='"+s+"'")
def land(mouse=False):
    phase('bite')
    if mouse:page.mouse.down()
    else:page.keyboard.down('e')
    phase('reel')
    # Let line tension fall before the next pull. Never edit session state.
    held=True
    for _ in range(14):
        wait("sim.state.fishing.phase!=='reel'||sim.state.fishing.tension"+('>.69' if held else '<.34'))
        if held:
            if mouse:page.mouse.up()
            else:page.keyboard.up('e')
        if ev("sim.state.fishing.phase")!='reel':break
        if not held:
            if mouse:page.mouse.down()
            else:page.keyboard.down('e')
        held=not held
    phase('caught')
    wait("sim.state.fishing.elapsed>.88")
    assert ev("sim.hero.root.parent.children.some(c=>c.visible&&c.name.startsWith('Quaternius_Fish_')&&c.morphTargetInfluences.length===9)")
    return ev("sim.state.fishing.fish")
def pos(x,z):
    ev("sim.move("+str(x)+","+str(z)+",Math.PI)")
    page.wait_for_timeout(130)
original=ev("sim.state.money")
for i,(x,spot) in enumerate([(-22,'西栈桥'),(2,'中央栈桥'),(28,'东栈桥')]):
    pos(166+x,83+21)
    assert '海钓' in page.locator('#prompt').inner_text()
    press('e')
    phase('wait')
    assert ev("sim.state.fishing.spot")==spot
    if i==0:
        press('e')
        phase('miss')
        assert ev("sim.fishing.bag.count===0 && sim.state.money")==original
        press('e')
        phase('bite')
        page.keyboard.down('Space')
        phase('miss')
        page.keyboard.up('Space')
        assert '断' in ev("sim.state.fishing.reason")
        press('e')
    if i==2:
        press('q')
        assert ev("sim.fishing.bag.count")==2
        continue
    fish=land(i==1)
    print(spot,fish,flush=True)
    assert ev("sim.fishing.bag.count")==i+1
    assert ev("sim.state.money")==original
    snap('fish-real-'+str(i),140)
    press('q')
    assert ev("!sim.state.fishing&&!sim.fishing.rig.root.visible")
    press('n')
price=ev('sim.fishing.bag.value')
press('m')
page.locator('#fishBook').click()
assert len(page.locator('#species .known').all())>=1
page.locator('#fishSale').click()
assert page.locator('#fishSale').is_disabled()
press('m')
assert ev("sim.state.money")==original+price and ev("sim.fishing.bag.count")==0
print('Sold once',price,flush=True)
for name in ['pickup','harborVan']:
    ev("window.harborCar=sim.world.vehicles.find(v=>v.portModel==='"+name+"');void 0")
    wait("harborCar.model.root.children.length>1")
    assert ev("sim.world.fits(harborCar,harborCar.x,harborCar.z,harborCar.a)")
    ev("sim.move(harborCar.x,harborCar.z-1.42,harborCar.a)")
    press('f')
    wait("sim.state.ride===harborCar")
    hold('w',510)
    assert ev("sim.state.ride.speed>0")
    press('f')
    wait("!sim.state.ride")
    print('Drove',name,flush=True)
press('m')
page.locator('#reset').click()
wait("sim.state.player.z>0")
assert ev("sim.world.vehicles.filter(v=>v.kind).length===3 && sim.world.vehicles.filter(v=>v.special).length===5 && sim.world.vehicles.filter(v=>v.car).every(v=>v.x>=96) && sim.world.vehicles.filter(v=>v.portModel&&v.x>=96).length===2")
assert not errors,errors
print('FISHING AND FLEET PASS, no network calls or page errors',flush=True)
