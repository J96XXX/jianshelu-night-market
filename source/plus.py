# Run with: python -X utf8 play.py plus.py --check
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
    page.screenshot(path=f'../plus_{name}.jpg', quality=92, timeout=15000)

# Wait for async Kenney GLBs (weapons + cars) to finish parsing
wait("sim.hero.guns.length === 6 && sim.hero.guns[3].children.length > 0 && sim.hero.guns[4].children.length > 0 && sim.hero.guns[5].children.length > 0")
wait("sim.world.vehicles.filter(v => v.kind).length === 3 && sim.world.vehicles.filter(v => v.kind).every(v => v.model.root.children.length > 1)")
print('1. Kenney CC0 weapons (3) and vehicles (3) parsed OK', flush=True)

# 2. 7-slot weapon wheel & equipping Kenney weapons
page.keyboard.down('Tab')
page.wait_for_timeout(160)
check("document.querySelectorAll('#dial .slot').length === 7", '7 slots on weapon wheel')
pic('wheel7', 160)
page.keyboard.up('Tab')
page.wait_for_timeout(120)

# Equip weapon 5 (战术步枪), 6 (脉冲卡宾), 7 (震荡冲击炮)
for d in ['5', '6', '7']:
    press(d)
    page.wait_for_timeout(120)
    check(f"sim.state.gun === {int(d)-1}", f'equip weapon {d}')
press('5')
ev("sim.move(-0.43, 46.0, 0); sim.state.view = 0; sim.state.pitch = 0.08")
pic('kenney_rifle', 180)
print('2. 7-weapon wheel & Kenney guns OK', flush=True)

# 3. Skateboard + weapon combat (aim, fire pulse carbine & shock cannon, jump)
ev("sim.move(-0.2, 20, 0); sim.state.yaw = 0; sim.state.pitch = 0.06")
press('k')
check("sim.state.ride?.skate === true", 'mounted skateboard')
press('6') # 脉冲卡宾 while on skateboard!
check("sim.state.gun === 5", 'equip pulse carbine while skating')
page.keyboard.down('w')
page.wait_for_timeout(450)
page.mouse.down(button='right')
page.wait_for_timeout(180)
ev("sim.action.attack()")
check("sim.state.ammo[5] === 15", 'fired pulse carbine while skating')
pic('skate_gun', 140)
page.mouse.up(button='right')
page.keyboard.up('w')
# Jump on skateboard (counts for 阿杰 story quest!)
press('Space')
wait("sim.state.skateJumps >= 1")
wait("sim.state.ride.lift === 0")
press('7') # 震荡冲击炮 AoE test
ev("sim.action.attack()")
check("sim.state.ammo[6] === 3", 'fired shock cannon while skating')
press('k')
check("!sim.state.ride", 'stowed skateboard')
print('3. Skateboard + weapon combat OK (skateJumps=' + str(ev('sim.state.skateJumps')) + ')', flush=True)

# 4. New Kenney CC0 vehicles (sports, taxi, delivery)
car_results = []
for kind in ['sports', 'taxi', 'delivery']:
    info = ev(f"""(() => {{
      const v = sim.world.vehicles.find(x => x.kind === '{kind}');
      return {{x: v.x, z: v.z, a: v.a, label: v.label, wheels: v.model.wheels.length}};
    }})()""")
    assert info['wheels'] == 4, f'{kind} expected 4 wheels: {info}'
    # Stand beside car facing it
    ev(f"sim.move({info['x'] - 1.35}, {info['z']}, Math.PI/2)")
    page.wait_for_timeout(150)
    press('f')
    wait(f"sim.state.ride?.kind === '{kind}'")
    hold('w', 550)
    spd = ev("sim.state.ride.speed")
    assert spd > 1.0, f'{kind} did not accelerate: {spd}'
    if kind == 'sports':
        ev("sim.state.yaw = 0.55; sim.state.pitch = 0.14")
        pic('sports_car', 200)
    elif kind == 'taxi':
        ev("sim.state.yaw = 0.45; sim.state.pitch = 0.14")
        pic('taxi', 200)
    press('g') # Horn
    press('f') # Dismount
    check("!sim.state.ride", f'dismount {kind}')
    car_results.append((kind, info['label'], round(spd, 2)))
print('4. Kenney CC0 vehicles OK:', car_results, flush=True)

# 5. Gold coin drop & pickup on defeating NPC
ev("sim.social.reset(); sim.state.money = 100; sim.state.coinsCollected = 0; sim.action.equip(1); sim.move(-0.43, 49.4, 0)")
page.wait_for_timeout(200)
ev("(() => { const p = sim.world.people[0]; p.down = p.hurt = 0; p.lootAt = -99; sim.social.hit(p, true); })()")
page.wait_for_timeout(350)
check("sim.state.coins.length === 3", '3 gold coins dropped on KO')
pic('coins', 180)
# Move directly onto coins to collect
for _ in range(3):
    ev("(() => { if (sim.state.coins.length) { const c = sim.state.coins[0]; sim.move(c.x, c.z, 0); } })()")
    page.wait_for_timeout(420)
check("sim.state.coinsCollected >= 8 && sim.state.money >= 108", 'coins collected and money increased')
print('5. Gold coin drop & pickup OK: collected=' + str(ev('sim.state.coinsCollected')), flush=True)

# 6. Sit at folding table & plastic stool to eat (1.5x bonus + tabletop 3D prop!)
ev("sim.state.hp = 50; sim.state.buffs = {refresh:0, focus:0, warmth:0}; sim.state.money = 120")
# Buy a drink from 茶百道 & a skewer from stall for real buff testing
ev("sim.social.bag.push({name:'茉莉奶茶',cost:9,kind:'tea',hp:24,qty:2},{name:'铁板鱿鱼串',cost:1,kind:'skewer',hp:3,qty:1},{name:'手绘夜市明信片',cost:3,kind:'bag',hp:0,qty:1},{name:'剑邑随身笔记本',cost:12,kind:'bag',hp:0,qty:1},{name:'清凉急救包',cost:10,kind:'bag',hp:0,qty:1},{name:'丰城纪念袋',cost:5,kind:'bag',hp:0,qty:1})")
# Move beside first folding table (-3.251, 28.89)
ev("sim.move(-2.1, 29.66, -Math.PI/2)")
page.wait_for_timeout(160)
prompt_txt = ev("document.getElementById('prompt').innerText")
assert '坐下' in prompt_txt, f'Expected sit prompt near table, got {prompt_txt!r}'
press('e')
wait("!!sim.state.seat")
# Eat 茉莉奶茶 while seated -> 24 * 1.5 = +36 HP (50 -> 86) & refresh buff = 90s!
ev("sim.social.use(sim.social.bag.find(x => x.name === '茉莉奶茶'))")
wait("sim.state.hp === 86 && sim.state.buffs.refresh > 60")
ev("sim.state.yaw = 2.05; sim.state.pitch = 0.24")
pic('sit_eat', 240)
# Stand up via W
press('w')
wait("!sim.state.seat")
print('6. Sit at table & 1.5x meal bonus OK: hp=' + str(ev('sim.state.hp')), flush=True)

# 7. Real item logic (skewers focus buff, postcard nav, notebook modal, medkit, gift bag)
ev("sim.social.use(sim.social.bag.find(x => x.name === '铁板鱿鱼串'))")
check("sim.state.buffs.focus > 30", 'skewer grants focus buff')
ev("sim.social.use(sim.social.bag.find(x => x.name === '手绘夜市明信片'))")
wait("document.getElementById('waypoint').innerText.includes('金星气球')", 3000)
ev("sim.state.hp = 40; sim.social.use(sim.social.bag.find(x => x.name === '清凉急救包'))")
check("sim.state.hp === 85 && sim.state.immune >= 4", 'medkit heals +45 and grants immunity')
# Gift bag calms angry NPC
ev("sim.social.reset(); sim.move(-0.43, 49.4, 0); sim.world.people[0].anger = 8;")
ev("sim.social.use(sim.social.bag.find(x => x.name === '丰城纪念袋'))")
check("sim.world.people[0].anger === 0", 'gift bag calms angry NPC')
# Notebook opens story modal
ev("sim.social.use(sim.social.bag.find(x => x.name === '剑邑随身笔记本'))")
wait("sim.state.modal && document.getElementById('shopTitle').innerText.includes('笔记本')")
pic('notebook', 160)
page.click('#dismiss')
page.wait_for_timeout(120)
print('7. Real item logic OK (buffs, postcard, medkit, gift, notebook)', flush=True)

# 8. 4 Special Story NPCs & quest completions
story_ids = ev("sim.world.people.filter(p => p.storyId).map(p => p.storyId)")
assert set(story_ids) == {'chen', 'ajie', 'linwan', 'zhou'}, f'Missing story NPCs: {story_ids}'
# Complete 老陈 quest (already have 1 茉莉奶茶 left!)
chen = ev("(() => { const p = sim.world.people.find(q => q.storyId === 'chen'); return {x:p.x, z:p.z}; })()")
ev(f"sim.move({chen['x'] + 0.9}, {chen['z']}, -Math.PI/2)")
page.wait_for_timeout(160)
m_before = ev("sim.state.money")
press('e')
wait("sim.state.modal")
pic('story_npc', 160)
page.locator('#options button').first.click()
page.wait_for_timeout(150)
check(f"sim.state.stories.chen === 'done' && sim.state.money === {m_before + 40}", '老陈 quest complete +¥40')

# Complete 阿杰 quest (already jumped on skateboard in step 3!)
ajie = ev("(() => { const p = sim.world.people.find(q => q.storyId === 'ajie'); return {x:p.x, z:p.z}; })()")
ev(f"sim.move({ajie['x'] - 0.9}, {ajie['z']}, Math.PI/2)")
page.wait_for_timeout(160)
m_before = ev("sim.state.money")
press('e')
wait("sim.state.modal")
page.locator('#options button').first.click()
page.wait_for_timeout(150)
check(f"sim.state.stories.ajie === 'done' && sim.state.skateBoost === 1.15 && sim.state.money === {m_before + 35}", '阿杰 quest complete +¥35 & skateBoost')
print('8. Story NPCs & quests OK:', ev('sim.state.stories'), flush=True)

# 9. Pause menu reset & 4-viewport HUD overlap check + FPS
press('m')
page.click('#reset')
page.wait_for_timeout(200)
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
page.set_viewport_size({'width': 1366, 'height': 768})
fps()
print('9. Overlaps:', json.dumps(overlaps), 'Errors:', len(errors), 'Net:', len(net), flush=True)
if errors: print('ERROR DETAILS:', '\n---\n'.join(errors), flush=True)
assert len(errors) == 0, f'Page errors: {errors}'
assert len(net) == 0, f'HTTP requests offline: {net}'
print('PLUS AUDIT PASSED', flush=True)
