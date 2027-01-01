# Real game captures with the in-game HUD toggle; no change to camera or renderer code.
from pathlib import Path
press('h')
press('j')
page.wait_for_timeout(1100)
page.screenshot(path='../night-street.jpg',quality=94)
press('j')
page.evaluate('sim.move(-.54,31.3,Math.PI)')
press('c')
page.wait_for_timeout(850)
page.screenshot(path='../night-coat.jpg',quality=94)
