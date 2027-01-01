"""Offline check build. Exercise both gates with real movement and preserve the car."""
from coast_walk import walk
ev=page.evaluate
def pos():
    return ev("[sim.state.player.x,sim.state.player.z,!!sim.state.ride]")
start=pos()
press('p')
assert pos()==start
walk(page,'s','sim.state.player.z>=75.9')
walk(page,'d','sim.state.player.x>=128')
assert not pos()[2]
snap('port-gate')
assert ev("""sim.world.vehicles.filter(v=>v.car).length===15 &&
 sim.world.vehicles.filter(v=>v.car).every(v=>v.x>=96)""")
ev("sim.move(125,76,Math.PI/2)")
before=pos()
press('e')
press('p')
assert pos()==before
ev("""window.originalCar=sim.world.vehicles.find(v=>v.kind==='sports')
sim.move(originalCar.x,originalCar.z-1.55,originalCar.a)""")
press('f')
page.wait_for_function('sim.state.ride===originalCar')
press('p')
assert ev('sim.state.ride===originalCar')
hold('w',700)
assert ev('originalCar.speed>0')
press('m')
page.locator('#reset').click()
assert pos()==start
ev("sim.move(168,87,Math.PI)")
snap('port-sea')
assert ev("sim.world.wall(173,91,.3) && !sim.world.wall(168,91,.3) && sim.world.wall(168,111,.3)")
print('PORT PASS',flush=True)
