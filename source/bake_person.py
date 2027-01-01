"""Bake CC0 hm08 head, eye closure, facial morphs, 4 hairstyles and hands into a compact gzipped ES module.
See PERSON.md for MakeHuman CC0 attribution."""
import base64, gzip, io, json
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
from pathlib import Path

D = Path('../human')
v = []
uv = []
groups = {}
g = None
for line in (D / 'base.obj').read_text().splitlines():
    s = line.split()
    if not s:
        continue
    if s[0] == 'v':
        v.append(list(map(float, s[1:4])))
    elif s[0] == 'vt':
        uv.append(list(map(float, s[1:3])))
    elif s[0] == 'g':
        g = groups.setdefault(s[1], [])
    elif s[0] == 'f':
        g.append([(int(c.split('/')[0]) - 1, int(c.split('/')[1]) - 1) for c in s[1:]])
v = np.array(v)
uv = np.array(uv)


def load_target(name):
    return np.loadtxt(D / (name + '.target'))


def apply_shape(arr, name, amount=1.0):
    a = load_target(name)
    arr[a[:, 0].astype(int)] += a[:, 1:] * amount


apply_shape(v, 'asian-male-young')
apply_shape(v, 'l-eye-height2-incr', 0.28)
apply_shape(v, 'r-eye-height2-incr', 0.28)
apply_shape(v, 'eyebrows-trans-up', 0.28)
apply_shape(v, 'eyebrows-angle-down', -.07)
apply_shape(v, 'mouth-lowerlip-height-decr', 0.4)
apply_shape(v, 'mouth-upperlip-height-decr', 0.25)
apply_shape(v, 'mouth-angles-up', 0.18)
apply_shape(v, 'chin-width-incr', 0.2)
apply_shape(v, 'nose-scale-horiz-decr', 0.18)
apply_shape(v, 'nose-scale-depth-incr', 0.31)
apply_shape(v, 'head-fat-decr', 0.2)
apply_shape(v, 'l-cheek-bones-incr', 0.14)
apply_shape(v, 'r-cheek-bones-incr', 0.14)


def group(name):
    return np.unique([x for f in groups[name] for x, u in f])


def ctr(name):
    return v[group(name)].mean(0)


def fit(name):
    xyz = []
    sc = np.ones(3)
    read = False
    for line in (D / (name + '.mhclo')).read_text().splitlines():
        s = line.split()
        if not s or s[0].startswith('#'):
            continue
        if s[0].endswith('_scale'):
            j = 'xyz'.index(s[0][0])
            sc[j] = abs(v[int(s[1]), j] - v[int(s[2]), j]) / float(s[3])
        if s[0] == 'verts':
            read = True
            continue
        if read:
            if s[0] == 'material':
                continue
            if not s[0].isdigit():
                break
            if len(s) == 1:
                xyz.append(v[int(s[0])])
            elif len(s) == 9:
                xyz.append(np.array(s[3:6], float) @ v[np.array(s[:3], int)] + sc * np.array(s[6:], float))
    uv0 = []
    fs = []
    for l in (D / (name + '.obj')).read_text().splitlines():
        a = l.split()
        if not a:
            continue
        if a[0] == 'vt':
            uv0.append(list(map(float, a[1:3])))
        if a[0] == 'f':
            fs.append([tuple(int(w) - 1 for w in q.split('/')[:2]) for q in a[1:]])
    return np.array(xyz), np.array(uv0), fs


def b64(a):
    return base64.b64encode(a).decode('ascii')


bin_parts = []
bin_offset = 0


def append_bin(raw_bytes):
    global bin_offset
    # Align every slice to 2 bytes for safe Int16/Uint16 views
    if bin_offset % 2:
        bin_parts.append(b'\x00')
        bin_offset += 1
    off = bin_offset
    bin_parts.append(raw_bytes)
    bin_offset += len(raw_bytes)
    return [off, len(raw_bytes)]


def pack_i16(a, s=1e5):
    n = np.rint(a * s)
    assert np.max(np.abs(n)) <= 32767, f'Int16 overflow: {np.max(np.abs(n))}'
    return append_bin(n.astype('<i2').tobytes())


def pack_u16(idx):
    return append_bin(np.array(idx, dtype='<u2').tobytes())


meta = {}
maps = {}


def skin_finish(pos):
    # Position in the original hm08 head frame. All shapes share vertex order.
    # RGB warms cheeks and ears, A scales perceptual roughness (opaque skin).
    x, y, z = (pos * 1000).T
    x = np.abs(x)
    def spot(cx, cy, w, h):
        return np.exp(-((x - cx) / w)**2 - ((y - cy) / h)**2)
    front = np.clip((-z - 48) / 32, 0, 1)
    brow = spot(0, 120, 44, 27)
    bridge = spot(0, 68, 11, 32)
    nose = spot(0, 41, 16, 14)
    cheek = spot(43, 48, 22, 24)
    shine = np.maximum.reduce([.29*brow, .31*bridge, .39*nose, .145*cheek])
    blush = (.072*cheek + .035*nose)*front + .065*spot(82, 54, 11, 25)
    finish = np.column_stack([np.ones_like(x), 1-blush, 1-.84*blush, 1-shine*front])
    return append_bin(np.rint(finish * 255).astype('u1').tobytes())


def hair_edges(im, brows):
    # Follow the actual alpha contours in each atlas. Short, tapered strands
    # start inside an opaque tuft, never from a random transparent texel.
    rgba = np.array(im.convert('RGBA'))
    alpha = im.getchannel('A')
    a = rgba[:, :, 3]
    blur = np.asarray(alpha.filter(ImageFilter.GaussianBlur(1.25)), dtype=float)
    gy, gx = np.gradient(blur)
    mag = np.hypot(gx, gy)
    edge = (mag > 19) & (blur > 88) & (blur < 185) & (a > 102)
    rng = np.random.default_rng(731)
    scale = 4
    mask = Image.new('L', (im.width * scale, im.height * scale))
    draw = ImageDraw.Draw(mask)
    for y, x in np.argwhere(edge & (rng.random(a.shape) < (.26 if brows else .10))):
        if brows:
            # The two UV islands run in opposite directions, inner to outer.
            side = 1 if y < im.height / 2 else -1
            t = x / im.width if side > 0 else 1 - x / im.width
            dx, dy = side*(.25 + .74*t), -.9 + 1.38*t
        else:
            dx, dy = -gx[y, x]/mag[y, x], -gy[y, x]/mag[y, x]
        length = rng.uniform(2, 5) * im.width / 256
        lean = rng.uniform(-.42, .42)
        for k, width in enumerate((5, 3, 1)):
            def point(t):
                return (round(scale*(x + .5 + length*(dx*t - dy*lean*t*t))),
                        round(scale*(y + .5 + length*(dy*t + dx*lean*t*t))))
            draw.line([point(k/3), point((k+1)/3)], fill=185-28*k, width=width)
    strokes = np.asarray(mask.resize(im.size, Image.Resampling.LANCZOS))
    if brows:
        # Source pigment is pure black. Leave room for the actor's hair tint.
        value = 104 - a.astype(float)*.22
        rgba[:, :, :3] = value[:, :, None] * np.array([1, .92, .86])
    else:
        # Pull real pigment into flyaways without bright fringes on dark caps.
        rgb = im.convert('RGB').filter(ImageFilter.MaxFilter(5))
        added = strokes > a
        rgba[added, :3] = np.asarray(rgb)[added] * .81
    rgba[:, :, 3] = np.maximum(a, strokes)
    return Image.fromarray(rgba)


def emit(name, pos, tex, faces, image, size, quality=84, deltas=None, map_key=None):
    pairs = {}
    idx = []
    for face in faces:
        ids = [pairs.setdefault(p, len(pairs)) for p in face]
        for j in range(2, len(ids)):
            idx.extend([ids[0], ids[j - 1], ids[j]])
    vi, ui = np.array(list(pairs)).T
    u = tex[ui].copy()
    im = Image.open(D / (image + '.png'))
    wh = np.array(im.size)
    u[:, 1] = 1 - u[:, 1]
    p = u * wh
    lo = np.maximum(np.floor(p.min(0) - 6), 0)
    hi = np.minimum(np.ceil(p.max(0) + 6), wh)
    im = im.crop(tuple(np.r_[lo, hi].astype(int)))
    u = (p - lo) / (hi - lo)
    u[:, 1] = 1 - u[:, 1]
    im.thumbnail((size, size), Image.Resampling.LANCZOS)
    if name.startswith('hair') or name == 'brows':
        im = hair_edges(im, name == 'brows')
    mk = map_key or name
    if mk not in maps:
        buf = io.BytesIO()
        im.save(buf, format='WEBP', quality=quality, method=6)
        maps[mk] = b64(buf.getvalue())
    entry = dict(p=pack_i16(pos[vi]), u=pack_i16(u, 30000), i=pack_u16(idx), map=mk)
    if deltas:
        for dk, da in deltas.items():
            entry[dk] = pack_i16(da[vi])
    if name == 'face':
        entry['finish'] = skin_finish(pos[vi])
    meta[name] = entry
    print(f'{name:8s} verts={len(pairs):5d} tris={len(idx)//3:5d} img={im.size} map={len(maps[mk]):6d}b64')


def headspace(p):
    return (p - [0, 7.02, .45]) * [-.103, .103, -.103] + [0, .078, 0]


def select(ok):
    return [f for f in groups['body'] if all(ok[i] for i, t in f)]


skin = 'young_lightskinned_male_diffuse3'
delta_blink = np.zeros_like(v)
for k in ('left', 'right'):
    a = load_target(f'eye-{k}-closure')
    delta_blink[a[:, 0].astype(int)] += a[:, 1:] * [-.103, .103, -.103]

# NPC facial diversity morph deltas (mature & soft)
delta_mature = np.zeros_like(v)
apply_shape(delta_mature, 'chin-width-incr', 0.85)
apply_shape(delta_mature, 'l-cheek-bones-incr', 0.65)
apply_shape(delta_mature, 'r-cheek-bones-incr', 0.65)
apply_shape(delta_mature, 'head-fat-decr', 0.55)
apply_shape(delta_mature, 'eyebrows-angle-down', 0.45)
apply_shape(delta_mature, 'nose-scale-depth-incr', 0.25)
delta_mature *= [-.103, .103, -.103]

delta_soft = np.zeros_like(v)
apply_shape(delta_soft, 'chin-width-incr', -0.75)
apply_shape(delta_soft, 'eyebrows-trans-up', 0.35)
apply_shape(delta_soft, 'mouth-lowerlip-height-decr', -0.35)
apply_shape(delta_soft, 'mouth-upperlip-height-decr', -0.25)
apply_shape(delta_soft, 'mouth-angles-up', 0.35)
apply_shape(delta_soft, 'nose-scale-horiz-decr', 0.30)
delta_soft *= [-.103, .103, -.103]

x, y, z = v.T
head = select((y > 5.17) & (abs(x) < 1.09))
h = headspace(v)
# Reduce the base of the neck inside the white shirt collar.
t = np.clip((5.92 - y) / .53, 0, 1)
r = np.hypot(h[:, 0], h[:, 2] - .020)
d = 1 - t * np.clip(1 - .061 / np.maximum(r, .0001), 0, 1)
h[:, 0] *= d
h[:, 2] = .020 + (h[:, 2] - .020) * d
h[:, 1] -= .021 * t
emit('face', h, uv, head, skin, 768, quality=86,
     deltas={'blink': delta_blink, 'mature': delta_mature, 'soft': delta_soft})

for key, model, img, size, qual in [
    ('hair', 'short01', 'short01_diffuse', 512, 82),
    ('eyes', 'low-poly', 'brown_eye', 256, 86),
    ('brows', 'eyebrow011', 'eyebrow011', 256, 84),
    ('hair2', 'short02', 'short02_diffuse', 256, 76),
    ('hair3', 'short03', 'short03_diffuse', 256, 76),
    ('hair4', 'short04', 'short04_diffuse', 256, 76),
]:
    p, u, f = fit(model)
    coords = headspace(p)
    if key == 'brows':
        coords[:, 2] -= .0036
        coords[:, 1] = .104 + (coords[:, 1] - .092) * 1.60 - .004 * np.exp(-((abs(coords[:, 0]) - .040) / .014) ** 2)
    if key == 'eyes':
        coords[:, 1] -= .0008
    if key == 'hair':
        t = np.clip((coords[:, 1] - .075) / .09, 0, 1)
        coords[:, 0] *= 1 + .105 * t
        coords[:, 1] += .009 * t
        coords[:, 2] -= .005 * t
    elif key.startswith('hair'):
        t = np.clip((coords[:, 1] - .075) / .09, 0, 1)
        coords[:, 0] *= 1 + .04 * t
        coords[:, 1] += .004 * t
    emit(key, coords, u, f, img, size, quality=qual)


def unit(a):
    return a / np.linalg.norm(a)


for k, s in [('l', 1), ('r', -1)]:
    palm = ctr(f'joint-{k}-hand')
    finger = lambda n: ctr(f'joint-{k}-finger-{n}-1')
    up = unit(palm - finger(3))
    side = unit(np.cross(up, finger(5) - finger(2)))
    rel = (v - palm) @ np.array([side, up, np.cross(side, up)]).T
    fs = select((s * x > 3.7) & (y < 2.55) & (rel[:, 1] < .41))
    emit(k, rel * .093, uv, fs, skin, 256, quality=84)

raw_blob = b''.join(bin_parts)
gz_blob = gzip.compress(raw_blob, compresslevel=9, mtime=0)
out = dict(meta=meta, maps=maps, bin=b64(gz_blob))
out_path = Path('person.js')
out_path.write_text(
    '// Derived from MakeHuman CC0 system assets (gzip-packed binary + WebP maps). See PERSON.md.\n'
    + 'export default ' + json.dumps(out, separators=(',', ':')) + '\n',
    encoding='utf-8'
)
print(f'bin raw={len(raw_blob)} -> gz={len(gz_blob)} -> b64={len(out["bin"])}')
print(f'Wrote {out_path.name}: {out_path.stat().st_size} bytes')
