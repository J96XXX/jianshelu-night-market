import json

errors = []
net = []
page.on('pageerror', lambda e: errors.append(str(e)))
page.on('request', lambda r: net.append(r.url) if r.url.startswith('http') else None)

ev = page.evaluate

def check(code, msg=''):
    res = ev(code)
    assert res, f"FAIL: {msg or code} (got {res})"

def wait(code, ms=9000):
    page.wait_for_function(code, timeout=ms)

def where(x, z, yaw):
    ev(f"sim.move({x},{z},{yaw})")
    page.wait_for_timeout(180)

def pic(name, wait_ms=160):
    page.wait_for_timeout(wait_ms)
    page.screenshot(path=f'../audit_{name}.jpg', quality=90, timeout=15000)

def click_opt(substr):
    btns = page.locator('#options button')
    count = btns.count()
    for i in range(count):
        txt = btns.nth(i).inner_text()
        if substr in txt:
            btns.nth(i).click()
            page.wait_for_timeout(140)
            return txt
    raise AssertionError(f"Option containing {substr!r} not found in {[btns.nth(i).inner_text() for i in range(count)]}")

def close_modal():
    if page.locator('#sheet').is_visible():
        page.click('#dismiss')
        page.wait_for_timeout(120)

report = {}

# 1. Door & stall inventory integrity
check("sim.world.stalls.length === 75 && sim.world.doors.length === 61", "75 stalls and 61 doors")
doors_info = ev("""sim.world.doors.map(d => ({side:d.side, x:d.x, z:d.z, depth:d.depth, name:d.name, centre:d.centre, width:d.width}))""")
dadong = next((d for d in doors_info if '大东' in d['name']), None)
chabaidao = next((d for d in doors_info if '茶百道' in d['name']), None)
assert dadong is not None, "DUSTO 大东 door not found"
assert chabaidao is not None, "茶百道 door not found"
report['dadong'] = dadong
report['chabaidao'] = chabaidao

# Find a clothing shop door (none matching shoe/stationery/tea/food regexes in goods.js)
cloth_door = ev("""(() => {
  const notCloth = /古茗|咖|茶|点点|蜜雪|烧仙草|沪上|益禾|果汁|煎饼|手抓饼|鸡蛋饼|酱香饼|扣肉饼|肉汉堡|冰粉|甜|糖水|任你选|冰虾|鱿鱼|章鱼脚|生蚝|茄子|锡纸|果|青芒|瓜|榴莲|香蕉|豆腐|牛杂|土豆粉|凉皮|冷面|麻辣烫|钵钵鸡|鸭|卤味|鸡排|鸡锁骨|翅|华莱士|炸鸡|面包|酥|粒上皇|栗|花生|麻糍|拇指|红薯|小吃|烤|面筋|串|卤炸|章鱼|一元|文具|百货|King|KING|YEARCON|回力|脚王|大东|NING|鞋/;
  return sim.world.doors.find(d => !notCloth.test(d.name.replace(/\\s/g,'')));
})()""")
assert cloth_door is not None, "No clothing shop door found"
report['cloth_door'] = cloth_door
print('1. Inventory OK:', dadong['name'], chabaidao['name'], cloth_door['name'], flush=True)

# 2. Spawn NPCs & 3 personality types + ask directions + apology
ev("sim.social.reset(); sim.move(-0.43, 50, 0)")
page.wait_for_timeout(300)
press('q')
wait("sim.state.modal")
assert '阿斌' in page.locator('#shopTitle').inner_text()
click_opt('问问附近有什么')
wait("document.getElementById('waypoint').innerText.length > 0")
report['waypoint_after_ask'] = page.locator('#waypoint').inner_text()

# Brave NPC taunt -> angry (alert posture) -> apologize via Q
press('t')
wait("sim.world.people[0].anger > 0", 5000)
# Wait briefly so 阿斌 stands alert before closing in for punch, or move slightly back
ev("sim.move(-0.43, 51.6, 0)")
page.wait_for_timeout(120)
pic('npc_alert', 80)
press('q')
wait("sim.state.modal")
lead_angry = page.locator('#lead').inner_text()
click_opt('刚才对不住了')
check("sim.world.people[0].anger === 0 && sim.world.people[0].insults === 0", "apology clears brave anger")
report['brave_apology_lead'] = lead_angry

# Non-brave pedestrian: 1st taunt retort + apology; 2nd taunt leaves (fear > 0)
nb_idx = ev("""sim.world.people.findIndex(p => !p.brave && !p.courier && p.job !== 'cook' && p.job !== 'local' && Math.abs(p.z) < 40)""")
assert nb_idx >= 0, "No non-brave pedestrian found"
def place_in_front(idx, dist=1.6):
    return ev(f"""(() => {{
      const p = sim.world.people[{idx}];
      p.social = 0; p.fear = 0; p.down = 0; p.stun = 0;
      const sx = p.x, sz = p.z + {dist};
      sim.move(sx, sz, 0);
      sim.state.yaw = Math.atan2(p.x - sx, -(p.z - sz));
      const t = sim.social.target(3.4);
      return {{ok: t === p, target: t?.name, who: p.name, clear: sim.world.clear(sim.state.player, p), px: sx, pz: sz, nx: p.x, nz: p.z, dist: Math.hypot(p.x-sx, p.z-sz)}};
    }})()""")
ev(f"""(() => {{ const p = sim.world.people[{nb_idx}]; p.anger = p.fear = p.insults = p.down = p.stun = 0; }})()""")
pos_info = place_in_front(nb_idx, 1.5)
assert pos_info['ok'], f"Failed to target non-brave NPC: {pos_info}"
press('t')
page.wait_for_timeout(1400)
nb_after1 = ev(f"(() => {{ const p = sim.world.people[{nb_idx}]; return {{name:p.name, anger:p.anger, insults:p.insults, fear:p.fear, social:p.social}}; }})()")
assert nb_after1['anger'] == 0 and nb_after1['insults'] == 1, f"Expected retort, got {nb_after1} (setup={pos_info})"
# Keep facing player & re-position close for Q
pos_info = place_in_front(nb_idx, 1.4)
assert pos_info['ok'], f"Failed to re-target non-brave NPC for Q: {pos_info}"
press('q')
wait("sim.state.modal")
click_opt('刚才对不住了')
check(f"sim.world.people[{nb_idx}].insults === 0", "apology clears non-brave insults")

# Now taunt twice in a row -> leaves with fear > 0
ev(f"""(() => {{ const p = sim.world.people[{nb_idx}]; p.fear = 0; p.social = 0; }})()""")
assert place_in_front(nb_idx, 1.4)['ok']
press('t')
page.wait_for_timeout(1250)
assert place_in_front(nb_idx, 1.4)['ok']
press('t')
page.wait_for_timeout(1400)
nb_after2 = ev(f"(() => {{ const p = sim.world.people[{nb_idx}]; return {{name:p.name, anger:p.anger, insults:p.insults, fear:p.fear}}; }})()")
assert nb_after2['anger'] == 0 and nb_after2['fear'] > 0, f"Expected flee after 2nd taunt, got {nb_after2}"
report['non_brave'] = {'after1': nb_after1, 'after2': nb_after2}

# Cook NPC: taunt twice -> does not fight
cook_idx = ev("""sim.world.people.findIndex(p => p.job === 'cook')""")
assert cook_idx >= 0, "No cook NPC found"
ev(f"""(() => {{
  const p = sim.world.people[{cook_idx}];
  p.anger = p.fear = p.insults = p.down = p.stun = 0;
  const s = Math.sign(p.x) || 1;
  sim.move(p.x - s * 1.8, p.z, s > 0 ? Math.PI/2 : -Math.PI/2);
}})()""")
page.wait_for_timeout(200)
press('t')
page.wait_for_timeout(1250)
press('t')
page.wait_for_timeout(1400)
cook_after = ev(f"""(() => {{ const p = sim.world.people[{cook_idx}]; return {{name:p.name, anger:p.anger, dist:Math.hypot(p.x-p.home.x, p.z-p.home.z)}}; }})()""")
assert cook_after['anger'] == 0 and cook_after['dist'] < 1.5, f"Cook should not fight or flee far: {cook_after}"
report['cook'] = cook_after
print('2. NPC personalities, ask dir & apology OK:', report['non_brave'], report['cook'], flush=True)

# 3. DUSTO 大东, clothing shop, and 茶百道
ev("sim.social.reset(); sim.state.money = 200")
where(6.1, 46, 1.5708)
hold('w', 850)
check("sim.state.inside?.name.includes('大东')", "walk into 大东")
pic('dadong', 180)
press('e')
wait("sim.state.modal")
click_opt('轻便跑鞋')
press('b')
wait("sim.state.modal")
click_opt('轻便跑鞋')
check("sim.state.sprint === 1.22", "跑鞋 boosts sprint to 1.22")
press('x')
wait("!sim.state.inside")

# Clothing shop
cd = cloth_door
where(cd['side'] * 6.1, cd['z'], cd['side'] * 1.5708)
press('e')
wait("sim.state.inside")
press('e')
wait("sim.state.modal")
click_opt('靛蓝夹克')
press('b')
wait("sim.state.modal")
click_opt('靛蓝夹克')
press('x')
wait("!sim.state.inside")
ev("sim.state.view = 0; sim.move(-0.43, 47.0, 0)")
pic('coat_dyed', 180)
press('b')
wait("sim.state.modal")
click_opt('换回原来的一身')
check("sim.state.sprint === 1", "restore outfit resets sprint to 1")
where(cd['side'] * 6.1, cd['z'], cd['side'] * 1.5708)
press('e')
wait("sim.state.inside")
press('e')
wait("sim.state.modal")
click_opt('回到店外')
wait("!sim.state.inside")

# 茶百道
cb = chabaidao
where(cb['side'] * 6.1, cb['z'], cb['side'] * 1.5708)
press('e')
wait("sim.state.inside")
press('e')
wait("sim.state.modal")
pic('chabaidao', 160)
click_opt('茉莉奶茶')
check("sim.state.inHand?.kind === 'tea'", "tea in hand after purchase")
press('x')
wait("!sim.state.inside")
print('3. Shops (大东, clothing, 茶百道) OK', flush=True)

# 4. 5-stall reward, food healing, insufficient balance (no overdraft)
ev("sim.state.money = 100; sim.state.tasted.clear(); sim.state.hp = 50")
stalls5 = ev("sim.world.stalls.slice(0,5).map(s=>({x:s.x, z:s.z, name:s.name, id:s.id}))")
money_log = []
for idx, s in enumerate(stalls5):
    side = 1 if s['x'] > 0 else -1
    yaw = 1.5708 if side > 0 else -1.5708
    # Find unobstructed stand position on street side of stall
    placed = ev(f"""(() => {{
      const sx = {s['x']}, sz = {s['z']}, side = {side};
      for (const dist of [1.45, 1.65, 1.85, 1.25]) {{
        const px = sx - side * dist;
        if (!sim.world.blocked(px, sz)) {{
          sim.move(px, sz, {yaw});
          return true;
        }}
      }}
      for (const dz of [0.5, -0.5, 0.9, -0.9]) {{
        const px = sx - side * 1.5;
        if (!sim.world.blocked(px, sz + dz)) {{
          sim.move(px, sz + dz, {yaw});
          return true;
        }}
      }}
      return false;
    }})()""")
    assert placed, f"Could not stand next to stall {s}"
    page.wait_for_timeout(120)
    press('e')
    wait("sim.state.modal")
    m_before = ev("sim.state.money")
    press('1')
    page.wait_for_timeout(120)
    m_after = ev("sim.state.money")
    tasted = ev("sim.state.tasted.size")
    money_log.append((s['name'], m_before, m_after, tasted))
    if idx == 0:
        # Buy 2nd item at same stall -> tasted stays 1
        press('e')
        wait("sim.state.modal")
        press('1')
        page.wait_for_timeout(100)
        assert ev("sim.state.tasted.size === 1"), "Duplicate stall should not double-count"

assert ev("sim.state.tasted.size === 5"), f"Expected 5 tasted stalls, got {money_log}"
# Check 5th stall gave net +30 bonus (i.e. m_after - m_before > -cost, in fact positive since max item1 cost is <= 12)
assert money_log[-1][2] > money_log[-1][1], f"Expected +30 reward on 5th stall: {money_log}"
report['stalls5'] = money_log

# Eat food to heal
ev("sim.state.hp = 50")
press('b')
wait("sim.state.modal")
# Pick a food item (contains 体力)
click_opt('体力')
hp_after_eat = ev("sim.state.hp")
assert hp_after_eat > 50, f"Expected hp > 50 after eating, got {hp_after_eat}"
report['hp_after_eat'] = hp_after_eat

# Insufficient balance (no overdraft)
ev("sim.state.money = 1")
where(6.1, 46, 1.5708)
press('e')
wait("sim.state.inside")
press('e')
wait("sim.state.modal")
press('2')
page.wait_for_timeout(150)
check("sim.state.money === 1 && sim.state.modal === true", "no overdraft when poor")
lead_poor = page.locator('#lead').inner_text()
assert '钱不够' in lead_poor, f"Expected 钱不够 in lead, got {lead_poor!r}"
close_modal()
press('x')
wait("!sim.state.inside")
print('4. 5-stall reward, healing & no-overdraft OK:', money_log[-1], f'hp={hp_after_eat}', flush=True)

# 5. Plaza & street boundary
where(0, -177, 0)
page.wait_for_timeout(200)
check("document.getElementById('district').innerText.includes('步行广场')", "plaza district label")
pic('plaza', 200)

where(0, -192, 0)
page.wait_for_timeout(200)
check("document.getElementById('prompt').innerText.includes('街区边界')", "boundary prompt")
print('5. Plaza & boundary OK', flush=True)

# 6. Handheld items (tea, skewer, bowl, wrap, bag) in TP & FP + switching to gun
ev("sim.state.money = 200; sim.action.equip(0)")
kind_targets = [
    ('tea', '茶百道', '茉莉奶茶'),
    ('wrap', '煎饼', '加蛋手抓饼'),
    ('skewer', '鱿鱼', '鱿鱼'),
    ('bowl', '冰粉', '冰粉'),
    ('bag', '大东', '丰城纪念袋'),
]
for kind, shop_kw, item_kw in kind_targets:
    if kind in ('tea', 'bag'):
        d = next((x for x in doors_info if shop_kw in x['name']), None)
        assert d, f"door for {shop_kw} not found"
        where(d['side'] * 6.1, d['z'], d['side'] * 1.5708)
        press('e')
        wait("sim.state.inside")
        press('e')
        wait("sim.state.modal")
        click_opt(item_kw)
        press('x')
        wait("!sim.state.inside")
    else:
        st = ev(f"sim.world.stalls.find(s => s.name.includes({json.dumps(shop_kw)}))")
        if not st:
            st = ev(f"sim.world.stalls.find(s => /烤|串/.test(s.name))") if kind == 'skewer' else ev(f"sim.world.stalls.find(s => /糖水|豆腐|凉皮|牛杂/.test(s.name))")
        assert st, f"stall for {kind} not found"
        side = 1 if st['x'] > 0 else -1
        ev(f"""(() => {{
          const sx={st['x']}, sz={st['z']}, side={side};
          for (const dist of [1.45, 1.65, 1.85, 1.25]) {{
            if (!sim.world.blocked(sx - side*dist, sz)) {{ sim.move(sx - side*dist, sz, side>0?1.5708:-1.5708); return; }}
          }}
          sim.move(0, sz, side>0?1.5708:-1.5708);
        }})()""")
        page.wait_for_timeout(150)
        press('e')
        wait("sim.state.modal")
        press('1')
        page.wait_for_timeout(120)

    # Ensure view=0 and item held
    in_hand = ev("sim.state.inHand?.kind")
    if in_hand != kind:
        # Try using from bag if it got cleared or wasn't first button
        print(f"Note: after buying {kind}, inHand={in_hand}", flush=True)
    # Use clean street spot to photograph clearly
    ev("sim.move(-0.43, 47.0, 0); sim.state.view = 0; sim.state.pitch = 0.08")
    pic(f'hand_{kind}_tp', 180)
    press('v')
    page.wait_for_timeout(120)
    ev("sim.state.pitch = 0.0")
    pic(f'hand_{kind}_fp', 180)
    ev("sim.state.view = 0")

# Switch from handheld item to pistol
press('2')
page.wait_for_timeout(120)
check("sim.state.gun === 1 && !sim.state.inHand", "equipping gun clears handheld prop")
press('1')
print('6. Handheld 5 kinds TP/FP & weapon switch OK', flush=True)

# 7. Two-way knockdown, downed-input lock, and wall-occlusion
ev("sim.social.reset(); sim.state.money = 100; sim.action.equip(0); sim.move(-0.43, 49.4, 0)")
page.wait_for_timeout(300)
# Unarmed attack twice on people[0]
ev("sim.action.attack()")
wait("sim.world.people[0].hurt > 0 && sim.world.people[0].stun > 0", 2000)
page.wait_for_timeout(550)
ev("sim.action.attack()")
wait("sim.world.people[0].down > 0", 2000)
# While downed, anger & swing stay 0
page.wait_for_timeout(500)
check("sim.world.people[0].down > 0 && sim.world.people[0].swing === 0 && sim.world.people[0].anger === 0", "downed NPC cannot attack")
wait("sim.world.people[0].down === 0", 6000)

# Player knockdown & downed input lock
ev("sim.social.reset(); sim.move(-0.43, 50, 0)")
page.wait_for_timeout(250)
press('t')
wait("sim.world.people[0].anger > 0", 4000)
wait("sim.state.down > 0", 12000)
view_before = ev("sim.state.view")
for k in ['e', 'q', 't', 'b', 'f', 'v', '2', 'Space']:
    press(k)
page.keyboard.down('Tab')
page.wait_for_timeout(100)
page.keyboard.up('Tab')
check(f"sim.state.modal === false && sim.state.ride === null && sim.state.gun === 0 && document.getElementById('wheel').hidden && sim.state.view === {view_before}", "inputs locked while downed")
wait("!sim.state.down", 6000)
check("sim.state.hp === 60 && sim.state.immune > 0", "player recovers with 60 hp and immunity")

# Wall-occlusion test: find a door interior facing side wall with NPC outside behind the wall
occ = ev("""(() => {
  const d = sim.world.doors[0];
  const p = sim.world.people.find(q => !q.down && !q.courier && Math.abs(q.z - d.z) < 2 && q.job !== 'cook');
  const target = p || sim.world.people[0];
  const side = d.side;
  target.x = side * 4.5;
  target.z = d.z + 2.4;
  target.down = target.hurt = target.anger = target.stun = 0;
  sim.move(side * 9.0, d.z + 2.4, side > 0 ? -Math.PI/2 : Math.PI/2);
  sim.state.pitch = 0.0;
  sim.state.view = 1;
  return {clear: sim.world.clear(sim.state.player, target), idx: target.i, px: sim.state.player.x, pz: sim.state.player.z, tx: target.x, tz: target.z, door: d.name};
})()""")
report['wall_occlusion_setup'] = occ
# Test unarmed behind wall
ev("sim.action.equip(0)")
page.wait_for_timeout(150)
ev("sim.action.attack()")
unarmed_leaked = ev(f"sim.world.people[{occ['idx']}].hurt > 0 || sim.world.people[{occ['idx']}].down > 0")
# Reset and test pistol behind wall
ev(f"""(() => {{
  const p = sim.world.people[{occ['idx']}];
  p.down = p.hurt = p.anger = p.stun = 0;
  p.x = {occ['tx']}; p.z = {occ['tz']};
  sim.action.equip(1);
  sim.state.ammo[1] = 12;
  sim.state.reload = 0;
  const dx = p.x - sim.state.player.x, dz = p.z - sim.state.player.z;
  sim.state.yaw = Math.atan2(dx, -dz);
  sim.state.pitch = 0.02;
}})()""")
page.wait_for_timeout(200)
ev("sim.action.attack()")
pistol_leaked = ev(f"sim.world.people[{occ['idx']}].hurt > 0 || sim.world.people[{occ['idx']}].down > 0")
report['wall_occlusion'] = {'clear': occ['clear'], 'unarmed_leaked': unarmed_leaked, 'pistol_leaked': pistol_leaked}
print('7. Knockdown, downed-lock & wall-occlusion:', report['wall_occlusion'], flush=True)
ev("sim.state.view = 0; sim.action.equip(0)")

# 8. Menu / wheel / camera / reset edge cases & responsive viewports
ev("sim.social.reset(); sim.move(-0.43, 50, 0)")
for i in range(5):
    press('m')
    check(f"document.getElementById('overlay').hidden === {'false' if i%2==0 else 'true'}", f"menu toggle {i}")
press('m')
check("document.getElementById('overlay').hidden === true", "menu closed after 6th toggle")

# Hold Tab (wheel open) and press M -> wheel closes, overlay opens, pointer unlocked
page.keyboard.down('Tab')
page.wait_for_timeout(120)
check("!document.getElementById('wheel').hidden", "wheel opens on Tab")
press('m')
page.keyboard.up('Tab')
page.wait_for_timeout(120)
check("document.getElementById('wheel').hidden && !document.getElementById('overlay').hidden && !document.pointerLockElement", "M closes wheel and opens menu without relocking")
press('m')

# Also test pointerlock -> Tab -> M does NOT re-lock
ev("""document.getElementById('stage').requestPointerLock?.()""")
page.wait_for_timeout(150)
page.keyboard.down('Tab')
page.wait_for_timeout(100)
press('m')
page.keyboard.up('Tab')
page.wait_for_timeout(250)
report['pointer_locked_after_wheel_menu'] = ev("!!document.pointerLockElement")
assert not report['pointer_locked_after_wheel_menu'], "Pointer lock must NOT re-lock when menu closes wheel"
press('m')

# View cycling on foot: 0 -> 1 -> 2 -> 0
ev("sim.state.view = 0")
views_foot = []
for _ in range(3):
    press('v')
    views_foot.append(ev("sim.state.view"))
assert views_foot == [1, 2, 0], f"Unexpected foot views: {views_foot}"

# View cycling on scooter: 0 -> 2 -> 0
press('f')
check("!!sim.state.ride", "mount scooter")
views_ride = []
for _ in range(2):
    press('v')
    views_ride.append(ev("sim.state.view"))
assert views_ride == [2, 0], f"Unexpected ride views: {views_ride}"

# Menu -> reset button restores position & vehicle
press('m')
page.click('#reset')
page.wait_for_timeout(250)
check("!sim.state.ride && Math.abs(sim.state.player.x + 0.43) < 0.05 && Math.abs(sim.state.player.z - 50) < 0.05", "reset restores player and unmounts")

# Viewport layout & overlap audit
overlaps = {}
for w, h in [(1366, 768), (1024, 640), (720, 500), (390, 844)]:
    page.set_viewport_size({'width': w, 'height': h})
    page.wait_for_timeout(320)
    pic(f'vp_{w}', 200)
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
report['hud_overlaps'] = overlaps
report['errors'] = errors
report['net'] = net
print('8. Edge cases & viewports:', json.dumps(report, ensure_ascii=False, indent=2), flush=True)
assert len(errors) == 0, f"Page errors: {errors}"
assert len(net) == 0, f"HTTP requests made offline: {net}"
print('AUDIT DONE', flush=True)
