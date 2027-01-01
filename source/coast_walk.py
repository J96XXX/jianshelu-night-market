"""Black-box navigation on release HTML. Move with the keyboard, without sim."""
def walk(page,key,condition):
    page.keyboard.down(key)
    try:
        page.wait_for_function(condition,timeout=180000)
    finally:
        page.keyboard.up(key)
    page.wait_for_timeout(350)

def select(page,name):
    page.keyboard.press('m')
    page.get_by_role('button',name=name,exact=False).first.click()
    page.wait_for_function("n=>document.getElementById('waypoint').textContent.includes(n)",arg=name)

def bend(page):
    select(page,'海滨弯道')
    walk(page,'s',"!document.getElementById('waypoint').textContent")

def beach(page):
    bend(page)
    select(page,'海滨沙滩')
    walk(page,'d',"parseInt(document.getElementById('waypoint').textContent.match(/[0-9]+/)[0])<=22")
    walk(page,'s',"document.getElementById('prompt').innerText.includes('海钓')")

def return_street(page,sand=False):
    if sand:
        walk(page,'w',"document.getElementById('district').textContent==='海滨公路'")
    select(page,'海滨弯道')
    walk(page,'a',"!document.getElementById('waypoint').textContent")
    walk(page,'w',"document.getElementById('locationName').textContent==='建设路夜市'")
