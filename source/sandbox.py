# Run with: python -X utf8 play.py sandbox.py --check
import json

errors = []
net = []
page.on('pageerror', lambda e: errors.append(str(e) + '\n' + (getattr(e, 'stack', '') or '')))
page.on('request', lambda r: net.append(r.url) if r.url.startswith('http') else None)

ev = page.evaluate
def check(code, msg=''):
    res = ev(code)
    assert res, f'FAIL: {msg or code} (got {res})'

def wait(code, ms=9000):
    page.wait_for_function(code, timeout=ms)

def pic(name, wait_ms=260):
    page.wait_for_timeout(wait_ms)
    page.screenshot(path=f'../eco_{name}.jpg', quality=92, timeout=15000)

# Wait for async Kenney GLBs (3 kind cars + 5 emergency vehicles + 3 weapons)
wait("sim.world.vehicles.filter(v => v.kind).length === 3 && sim.world.vehicles.filter(v => v.special).length === 5")
wait("sim.world.vehicles.filter(v => v.kind || v.special).every(v => v.model.root.children.length > 1)")
wait("sim.hero.root.getObjectByName('hm08_face').material.map.image?.complete")
print('1. All Kenney GLBs (incl. police/ambulance) & gzipped MakeHuman hero ready', flush=True)

# 2. NPC MakeHuman sculpted 3D heads & hair variety close-up
npc_heads = ev("""sim.world.people.filter(p => p.actor.root.getObjectByName('npc_hm08_head')).length""")
assert npc_heads >= 40, f'Expected >=40 NPCs with MakeHuman sculpted heads, got {npc_heads}'
# Photograph story NPC 老陈 (watchmaker with glasses + mature morph)
chen = ev("(() => { const p = sim.world.people.find(q => q.storyId === 'chen'); return {x:p.x, z:p.z}; })()")
ev(f"sim.move({chen['x'] + 1.25}, {chen['z'] - 0.1}, -Math.PI/2); sim.state.view = 1; sim.state.pitch = 0.02")
pic('npc_faces', 320)
ev("sim.state.view = 0")
print('2. NPC MakeHuman sculpted heads OK:', npc_heads, flush=True)

# 3. Yuka Autonomous Night-Market Ecology (seated chatting diners at tables 1 & 3!)
eco_counts = ev("sim.ecology.countByState()")
print('3a. Yuka ecology states:', eco_counts, flush=True)
assert eco_counts.get('dine', 0) >= 2, f'Expected >=2 citizens dining at startup: {eco_counts}'
# Table 0 must stay free for player & plus.py!
t0_taken = ev("""sim.ecology.agents.some(a => a.stoolRef && a.stoolRef.tb.id === 0)""")
assert not t0_taken, 'Table 0 must remain free for plus.py!'
# Photograph dining pair at table 1 (3.251, 21.86)
ev("sim.move(1.05, 22.85, Math.PI*0.68); sim.state.pitch = 0.14; sim.state.view = 0")
pic('yuka_dining', 380)
print('3b. Yuka dining pair at table 1 OK', flush=True)

# 4. Cycle through overcast and drizzle presets to heavy rain + Umbrellas + Arcade Sheltering
ev("sim.move(-0.25, 36.0, 0); sim.state.pitch = 0.04; sim.state.view = 0")
ev("sim.setWeather('clear')")
press('n'); press('n')
wait("sim.state.weather === 'drizzle'")
press('n')
wait("sim.state.weather === 'rain' && sim.uniforms.rain.value > 0.72", 6000)
page.wait_for_timeout(1200) # Give citizens time to open umbrellas & jog under awnings
umb_open = ev("sim.world.people.filter(p => p.umbrella && p.umbrella.visible).length")
eco_rain = ev("sim.ecology.countByState()")
print('4. Rain active: rain=', round(ev('sim.uniforms.rain.value'), 2), 'umbrellas=', umb_open, 'states=', eco_rain, flush=True)
assert umb_open >= 3, f'Expected citizens opening umbrellas in rain, got {umb_open}'
pic('neon_rain', 360)
# Switch back to clear night for remaining tests
press('n'); press('n')
wait("sim.state.weather === 'clear'", 3000)

# 5. Non-gore Patrol Heat (1★ fine, 2★ foot patrol, shop cooldown)
ev("sim.social.reset(); sim.state.money = 120; sim.move(-0.43, -20.0, 0)")
# 1★ warning & officer fine reconciliation
ev("sim.patrol.setHeat(1)")
wait("sim.state.heat === 1 && !document.getElementById('heat').hidden")
ev("(() => { const o = sim.patrol.officers[0]; o.x = -1.2; o.z = -20.5; sim.move(-0.43, -20.0, -Math.PI/2.5); })()")
page.wait_for_timeout(200)
p_txt = ev("document.getElementById('prompt').innerText")
assert '罚单' in p_txt, f'Expected patrol fine prompt, got {p_txt!r}'
press('e')
wait("sim.state.heat === 0")
assert ev("sim.state.money === 105"), f'Expected ¥15 fine deducted, money={ev("sim.state.money")}'
print('5a. 1-star officer fine reconciliation OK (money=105)', flush=True)

# 2★ foot patrol. Dispatch vehicles stay in their harbor bays.
ev("sim.move(-0.43, -40.0, 0); sim.patrol.setHeat(2)")
wait("sim.state.heat === 2 && sim.patrol.officers.some(o=>o.badge.visible)")
page.wait_for_timeout(1600)
check("sim.world.vehicles.filter(v=>v.car).every(v=>v.z<-350 && !v.model.root.visible)")
pic('foot_patrol', 260)

# Step inside first shop to verify rapid cool-down
ev("(() => { const d = sim.world.doors[0]; sim.move(d.side * d.depth, d.z, 0); })()")
wait("!sim.state.heat", 6000)
print('5b. 2-star foot patrol & shop interior cooldown OK', flush=True)

# Drive parked 夜市治安巡逻车 with siren flashing!
ev("sim.social.reset(); {const v=sim.world.vehicles.find(v=>v.special==='police'); sim.move(v.x+1.25,v.z,-Math.PI/2)}")
page.wait_for_timeout(160)
press('f')
wait("sim.state.ride?.special === 'police'")
press('g') # Toggle siren lightbar
check("sim.state.ride.siren === true", 'police siren toggled ON')
hold('w', 520)
ev("sim.state.yaw = 0.55; sim.state.pitch = 0.14")
pic('drive_police', 260)
press('f')
check("!sim.state.ride", 'dismount police cruiser')
print('5c. Drivable police cruiser + siren lightbar OK', flush=True)

# 6. On-site first aid for a downed NPC
ev("sim.social.reset(); sim.move(-0.43, -24.0, 0)")
ev("""(() => {
  const p = sim.world.people.find(q => !q.fixed && !q.courier && Math.abs(q.z + 24) < 12);
  window._rescued = p;
  p.x = -0.2; p.z = -25.0; p.down = 5.5;
  sim.patrol.notifyDown(p);
})()""")
wait("sim.patrol.rescue.active", 4000)
check("sim.world.vehicles.filter(v=>v.special==='ambulance').every(v=>v.z<-350)")
pic('first_aid', 260)
wait("window._rescued.down === 0", 4000)
print('6. On-site first aid & revive OK', flush=True)

# 7. WebAudio 3D Spatial Soundscape stats check
ev("sim.sound.wake?.()")
sp = ev("sim.sound.getSpatialStats()")
print('7. WebAudio 3D spatial stats:', sp, flush=True)
assert sp['sizzlers'] == 3 and sp['hasGuitar'] and sp['hasRain'] and sp['hasSiren'], f'Missing spatial nodes: {sp}'

# 8. 4-viewport HUD overlap check (with heat=2 active AND heat=0)
ev("sim.social.reset(); sim.move(-0.43, 50, 0); sim.patrol.setHeat(2)")
overlaps = {}
for w, h in [(1366, 768), (1024, 640), (720, 500), (390, 844)]:
    page.set_viewport_size({'width': w, 'height': h})
    page.wait_for_timeout(240)
    ov = ev("""(() => {
      const ids = ['radar', 'guide', 'stats', 'prompt', 'progress'];
      const els = [];
      const hdr = document.querySelector('header');
      if (hdr) els.push(['header', hdr.getBoundingClientRect()]);
      for (const k of ids) {
        const el = document.getElementById(k);
        if (!el || el.hidden) continue;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        els.push([k, r]);
      }
      const hits = [];
      for (let i = 0; i < els.length; i++) {
        for (let j = i + 1; j < els.length; j++) {
          const [a, ra] = els[i], [b, rb] = els[j];
          const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (ox > 4 && oy > 4) hits.push([a, b, Math.round(ox), Math.round(oy)]);
        }
      }
      return hits;
    })()""")
    overlaps[f'{w}x{h}'] = ov
ev("sim.patrol.clearHeat()")
page.set_viewport_size({'width': 1366, 'height': 768})
fps()
print('8. Overlaps (with 2-star heat):', json.dumps(overlaps), 'Errors:', len(errors), 'Net:', len(net), flush=True)
if errors: print('ERROR DETAILS:', '\n---\n'.join(errors), flush=True)
assert len(errors) == 0, f'Page errors: {errors}'
assert len(net) == 0, f'HTTP requests offline: {net}'
assert all(len(v) == 0 for v in overlaps.values()), f'HUD overlaps detected: {overlaps}'
print('SANDBOX A+D AUDIT PASSED', flush=True)
