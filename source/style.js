import {S} from './apparel.js'
import * as T from 'three'

export function outfit(t, i, coat, ink, ivory) {
  const v = i % 3;
  const trim = i % 2 ? ivory : ink;
  const accent = i % 2 ? ink : ivory;
  if (v === 0) {
    t.box(trim, -0.052, 0.415, -0.138, 0.056, 0.095, 0.028, 0.18);
    t.box(trim, 0.052, 0.415, -0.138, 0.056, 0.095, 0.028, 0.18);
    t.box(ink, 0, 0.22, -0.16, 0.016, 0.35, 0.016);
    t.use(S.metal);
    t.box(ivory, 0, 0.315, -0.17, 0.016, 0.016, 0.012);
    t.box(ivory, 0, 0.195, -0.17, 0.016, 0.016, 0.012);
    t.use(S.cloth);
    t.form(trim,[[.01,.194,.151],[.038,.199,.154]]);
  } else if (v === 1) {
    t.form(trim,[[.459,.196,.127],[.48,.184,.12]]);
    t.form(ivory,[[.287,.208,.155],[.318,.215,.157]]);
    t.form(ink,[[.26,.204,.155],[.276,.206,.155]]);
    t.box(trim, 0, 0.22, -0.161, 0.014, 0.36, 0.014);
    t.box(accent, 0, 0.115, -0.156, 0.19, 0.075, 0.022);
    t.form(trim,[[.01,.194,.151],[.038,.199,.154]]);
  } else {
    t.form(trim,[[.459,.196,.127],[.48,.184,.12]]);
    t.box(trim, -0.105, 0.22, -0.145, 0.012, 0.35, 0.016);
    t.box(trim, 0.105, 0.22, -0.145, 0.012, 0.35, 0.016);
    t.box(accent, -0.085, 0.295, -0.154, 0.076, 0.074, 0.02);
    t.box(ivory, 0, 0.325, -0.166, 0.016, 0.016, 0.012);
    t.use(S.cloth);
    t.form(trim,[[.01,.194,.151],[.038,.199,.154]]);
  }
}

export function portrait(f, i, hair, skin, coat, hasCap) {
  const isFemale = i % 3 === 1;
  f.use(S.hair);
  const hasGlasses = i % 4 === 0;
  const browY = isFemale ? 0.157 : 0.154;
  const browH = isFemale ? 0.007 : 0.01;
  f.box(hair, -0.038, browY, -0.101, 0.034, browH, 0.012);
  f.box(hair, 0.038, browY, -0.101, 0.034, browH, 0.012);
  f.use(S.skin);
  f.box(0x2a1d18, -0.009, 0.088, -0.106, 0.006, 0.005, 0.008);
  f.box(0x2a1d18, 0.009, 0.088, -0.106, 0.006, 0.005, 0.008);
  f.use(S.hair);
  if (hasGlasses) {
    f.use(S.metal);
    const wire = i % 8 === 0 ? 0xc8a96e : coat;
    f.oval(wire, -0.037, 0.132, -0.1005, 0.022, 0.02, 0.002);
    f.oval(wire, 0.037, 0.132, -0.1005, 0.022, 0.02, 0.002);
    f.box(wire, 0, 0.135, -0.106, 0.026, 0.004, 0.005);
    f.use(S.hair);
    if (!hasCap) f.box(hair, 0.01, 0.206, -0.088, 0.14, 0.038, 0.038, 0.18);
  } else if (hasCap) {
    f.box(hair, -0.092, 0.155, -0.01, 0.016, 0.062, 0.064);
    f.box(hair, 0.092, 0.155, -0.01, 0.016, 0.062, 0.064);
  } else if (isFemale) {
    if (i % 2 === 0) {
      f.oval(hair, -0.095, 0.125, -0.012, 0.025, 0.092, 0.052);
      f.oval(hair, 0.095, 0.125, -0.012, 0.025, 0.092, 0.052);
      f.box(hair, 0.01, 0.205, -0.088, 0.135, 0.036, 0.038, 0.2);
    } else {
      f.oval(hair, 0, 0.285, 0.062, 0.05, 0.046, 0.05);
      f.box(hair, -0.052, 0.198, -0.086, 0.062, 0.04, 0.036, 0.16);
      f.box(hair, 0.052, 0.198, -0.086, 0.062, 0.04, 0.036, 0.16);
    }
  } else if (i % 2 === 0) {
    f.oval(hair, 0.008, 0.268, -0.034, 0.076, 0.044, 0.08, -0.15);
    f.box(hair, -0.092, 0.155, -0.022, 0.014, 0.056, 0.032);
    f.box(hair, 0.092, 0.155, -0.022, 0.014, 0.056, 0.032);
  } else {
    f.oval(hair, -0.014, 0.258, -0.01, 0.094, 0.05, 0.094);
    f.oval(hair, 0.014, 0.201, -0.075, 0.066, 0.026, 0.025, 0.15);
  }
}


// Garments stay on their original rigid chest. The seam geometry is a
// suffix of the same buffer and follows the existing portrait LOD switch.
export function tailor(t, role, index, coat, ink, ivory) {
  if (t.cached) return
  const trim = new T.Color(coat).lerp(new T.Color(ivory), .21)
  if (role === 'cook') {
    const apron = index % 2 ? 0x854336 : 0x34484a
    t.use(S.pack)
    t.form(apron, [[-.16,.243,.174],[.016,.222,.167],[.117,.212,.152]],.014)
    t.box(apron,0,.252,-.17,.242,.32,.018)
    for(const side of [-1,1])t.box(apron,side*.104,.45,-.132,.025,.14,.018,.62)
    t.box(0xbb9b74,0,.173,-.182,.206,.008,.009)
  } else if (role === 'rider') {
    t.use(S.pack)
    t.box(0xd17022,0,.271,.224,.355,.337,.15)
    t.box(0x372c2a,0,.427,.224,.365,.044,.164)
    t.box(0xe9dfbe,0,.247,.3,.336,.027,.006)
  } else if (role === 'patrol') {
    t.use(S.cloth)
    for (const side of [-1,1]) {
      t.box(0x253958,side*.102,.297,-.144,.108,.094,.028)
      t.box(0x354c6a,side*.102,.335,-.158,.108,.028,.012)
    }
    t.use(S.metal)
    t.box(0xc8c7b5,-.1,.39,-.151,.076,.018,.009)
    t.oval(0xd3b66b,.1,.39,-.151,.026,.032,.008)
  } else if (role === 'chen') {
    t.use(S.pack)
    t.box(0x644b37,.091,.277,-.151,.111,.127,.029)
    t.use(S.metal)
    t.oval(0xc7934f,.091,.331,-.168,.034,.034,.009)
    t.oval(ivory,.091,.331,-.176,.028,.028,.004)
    t.box(ink,.098,.339,-.181,.003,.019,.002)
  } else if (role === 'linwan') {
    t.use(S.pack)
    for (const side of [-1,1]) t.box(ink,side*.078,.343,-.158,.015,.264,.015,.22)
    t.use(S.plastic)
    t.box(ink,0,.207,-.178,.18,.11,.06)
    t.use(S.metal)
    t.add(new T.CylinderGeometry(.044,.043,.069,12),0x555253,0,.209,-.223,Math.PI/2)
    t.use(S.plastic)
    t.oval(0x132732,0,.209,-.259,.038,.038,.006)
  } else if (role === 'ajie') {
    t.use(S.cloth)
    t.form(0x417a76,[[.447,.209,.14,.032],[.499,.198,.158,.061],[.544,.139,.117,.072]],.04)
    for(const side of [-1,1]) t.box(ivory,side*.063,.407,-.15,.009,.17,.009,.26)
  } else if (role === 'zhou') {
    t.use(S.denim)
    for(const side of [-1,1]) t.box(0x63362b,side*.098,.361,-.14,.113,.154,.026,.13)
    t.use(S.metal)
    t.oval(0xb99357,-.097,.364,-.158,.013,.013,.005)
  }
  t.detail()
  t.use(S.cloth)
  t.form(coat,[[.484,.197,.12],[.507,.158,.108],[.531,.112,.096,-.009],[.54,.098,.09,-.01]],.014)
  t.form(trim,[[.527,.124,.101,-.007],[.532,.115,.098,-.008]])
  if (role === 'cook' || role === 'linwan') return
  for (const side of [-1,1]) {
    t.box(trim,side*.164,.426,-.099,.049,.005,.017)
    t.box(trim,side*.121,.321,-.146,.069,.004,.008)
  }
}
