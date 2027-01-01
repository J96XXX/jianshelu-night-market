ev = page.evaluate

# Hide HUD for clean character close-up inspection, keep for gameplay shot
def pic(name, wait_ms=260):
    page.wait_for_timeout(wait_ms)
    page.screenshot(path=f'../hero_{name}.jpg', quality=94, timeout=15000)

# Clear NPCs right next to spawn for crisp portrait framing
ev("""(() => {
  sim.state.money = 108;
  sim.world.people.slice(0,2).forEach((p,i) => { p.x = 2.6 + i*1.2; p.z = 44; });
  sim.move(-0.43, 50, 0);
  sim.state.view = 0;
  sim.state.pitch = 0.04;
})()""")

# 1. Default back gameplay view (with HUD)
pic('back_gameplay', 300)

# 2. Front close-up portrait (face, glasses, hair, lapels, zippers, white tee, IBL highlights)
ev("""(() => {
  document.getElementById('hud').hidden = true;
  // Turn hero to face camera directly (yaw=PI means camera is in front at -Z relative to hero)
  sim.move(-0.43, 50, Math.PI);
  sim.state.view = 0;
  sim.state.pitch = 0.02;
})()""")
# Zoom in temporarily by overriding hero_camera via state.yaw/pitch isn't enough; do a clean direct render with camera positioned close
ev("""(() => {
  const c = sim.camera;
  const p = sim.state.player;
  // Keep sim facing toward +Z (toward street camera at z=51.8)
  sim.hero.root.rotation.y = Math.PI; // local -Z -> +Z
})()""")
# Use a short helper that hides normal loop's camera move for one frame using mouse-look + zoom via fov
ev("""(() => {
  sim.state.yaw = 0;
  sim.state.pitch = -0.02;
  sim.move(-0.43, 50, Math.PI);
  // Flip camera directly in front by placing player facing +Z and yaw = 0 (camera sits at +Z looking -Z)
})()""")
# Even better: render close-up using a temporary camera override via rAF hook on window
ev("""(() => {
  window.__origFOV = sim.camera.fov;
  const style = document.createElement('style');
  style.id = '__hide_hud';
  style.textContent = '#hud,#caption,#toast{display:none!important}';
  document.head.appendChild(style);
})()""")

# Place hero at (-0.43, 50) facing +Z (player.a = PI) and capture via a custom tight FOV & low pitch so hero fills frame
# Wait: main.js sets hero.root.rotation.y = -player.a and sets camera.position from player + arm behind yaw.
# So player.a = PI (facing +Z) and yaw = 0 (camera behind player at +Z looking -Z) puts camera directly in front of hero's face!
ev("""(() => {
  sim.state.player.set(-0.43, 0.02, 50);
  sim.state.player.a = Math.PI;
  sim.state.yaw = 0.24; // slight 3/4 angle
  sim.state.pitch = -0.03;
  // Tighter camera framing via direct camera monkey-patch on updateProjectionMatrix? Instead let's use FOV=28!
  const orig = sim.camera.updateProjectionMatrix.bind(sim.camera);
  window.__fovOverride = 28;
  sim.camera.updateProjectionMatrix = function() {
    this.fov = window.__fovOverride;
    orig();
  };
})()""")
# Keep player.a from snapping back by ensuring hero faces camera via pose tick
page.wait_for_timeout(300)
# Re-ensure player.a = PI right before snap (since velocity=0 and view=0, main.js doesn't overwrite player.a!)
ev("sim.state.player.a = Math.PI; sim.state.yaw = 0.26; sim.state.pitch = -0.04;")
pic('front_closeup', 260)

# 3. Tight face & glasses headshot (FOV = 16, focused right on face & glasses)
ev("window.__fovOverride = 16; sim.state.player.a = Math.PI; sim.state.yaw = 0.20; sim.state.pitch = 0.01;")
pic('face_closeup', 260)

# 4. Full-body front shot (head to boots cleanly framed, FOV = 44)
ev("window.__fovOverride = 44; sim.state.player.a = Math.PI; sim.state.yaw = 0.14; sim.state.pitch = -0.18;")
pic('fullbody_front', 260)

# 5. Side 3/4 mid-stride walking shot (smooth SkinnedMesh elbow & knee bend)
ev("""(() => {
  window.__fovOverride = 38;
  sim.move(-0.43, 50, Math.PI * 0.5);
  sim.state.player.a = Math.PI * 0.5;
  sim.state.yaw = 0.0;
  sim.state.pitch = -0.14;
})()""")
hold('w', 260)
ev("sim.state.player.a = Math.PI * 0.55; sim.state.yaw = 0.0; sim.state.pitch = -0.14;")
pic('side_walk', 80)

# 6. Aiming pistol (verify hand/grip alignment)
ev("""(() => {
  window.__fovOverride = 42;
  sim.action.equip(1);
  sim.move(-0.43, 50, Math.PI);
  sim.state.player.a = Math.PI;
  sim.state.yaw = 0.35;
  sim.state.pitch = -0.02;
  sim.state.aim = true;
})()""")
page.mouse.down(button='right')
pic('aim_gun', 280)
page.mouse.up(button='right')

# 7. Riding electric scooter with matte-black full-face helmet
ev("""(() => {
  window.__fovOverride = 40;
  sim.action.equip(0);
  sim.move(1.49, 49.8, 0);
})()""")
press('f')
page.wait_for_timeout(200)
ev("sim.state.yaw = 2.65; sim.state.pitch = 0.06;")
pic('ride_helmet', 260)
press('f')
page.wait_for_timeout(150)

# 8. Dyed indigo biker leather jacket
ev("""(() => {
  window.__fovOverride = 36;
  sim.hero.dye(0x254780);
  sim.move(-0.43, 50, Math.PI);
  sim.state.player.a = Math.PI;
  sim.state.yaw = 0.25;
  sim.state.pitch = -0.06;
})()""")
pic('dyed_coat', 260)
ev("sim.hero.dye(null)")
print('HERO SHOTS SAVED', flush=True)
