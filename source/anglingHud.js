const STYLE_ID = 'ahud-scoped-styles';
import {BITE_DURATION as BITE_WINDOW, REEL_TIMEOUT, grades, priceRates, SILVER, PERFECT, saleValue} from './anglingRules.js';

const clamp01 = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
};

const fmtKg = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return '--';
  return n >= 10 ? `${n.toFixed(1)}kg` : `${n.toFixed(2)}kg`;
};

const fmtYuan = (v) => {
  const n = Number(v);
  return `¥${Number.isFinite(n) ? Math.round(n) : 0}`;
};

const toHexColor = (c) => {
  if (typeof c === 'number' && Number.isFinite(c)) {
    return `#${((c >>> 0) & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  if (typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c.trim())) {
    return c.trim();
  }
  return '#5ce0c4';
};

const CSS = `
.ahud-root,
.ahud-root * {
  box-sizing: border-box;
  pointer-events: none !important;
  user-select: none !important;
  -webkit-user-select: none !important;
}

.ahud-root {
  position: fixed;
  left: 50%;
  bottom: clamp(10px, 2.2vh, 22px);
  transform: translate3d(-50%, 0, 0);
  width: min(404px, calc(100vw - 168px));
  min-width: 224px;
  z-index: 40;
  font-family: 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans CJK SC', system-ui, -apple-system, sans-serif;
  color: #edf4ff;
  font-variant-numeric: tabular-nums;
  opacity: 1;
  transition: opacity 0.16s ease, transform 0.18s ease;
}

.ahud-root.ahud-hidden {
  opacity: 0;
  visibility: hidden;
  transform: translate3d(-50%, 8px, 0);
}

.ahud-panel {
  position: relative;
  background: linear-gradient(180deg, rgba(9, 20, 38, 0.88) 0%, rgba(7, 16, 31, 0.93) 100%);
  border: 1px solid rgba(214, 178, 106, 0.44);
  border-radius: 10px;
  box-shadow:
    0 10px 28px rgba(2, 8, 18, 0.56),
    inset 0 1px 0 rgba(244, 217, 158, 0.2),
    inset 0 -1px 0 rgba(92, 224, 196, 0.12);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  padding: 9px 13px 8px;
  overflow: hidden;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

/* Fine Chinese maritime corner ticks */
.ahud-panel::before,
.ahud-panel::after {
  content: '';
  position: absolute;
  inset: 3px;
  border-radius: 7px;
  border: 1px solid rgba(214, 178, 106, 0.14);
  pointer-events: none;
}

.ahud-panel::after {
  inset: 0;
  border: none;
  background:
    linear-gradient(90deg, rgba(214, 178, 106, 0.85) 0 12px, transparent 12px) top left / 14px 2px no-repeat,
    linear-gradient(90deg, rgba(214, 178, 106, 0.85) 0 12px, transparent 12px) top right / 14px 2px no-repeat,
    linear-gradient(90deg, rgba(92, 224, 196, 0.65) 0 12px, transparent 12px) bottom left / 14px 2px no-repeat,
    linear-gradient(90deg, rgba(92, 224, 196, 0.65) 0 12px, transparent 12px) bottom right / 14px 2px no-repeat;
}

.ahud-root[data-phase="bite"] .ahud-panel {
  border-color: rgba(248, 206, 104, 0.92);
  box-shadow:
    0 10px 30px rgba(2, 8, 18, 0.62),
    0 0 22px rgba(248, 206, 104, 0.28),
    inset 0 0 18px rgba(248, 206, 104, 0.1);
}

.ahud-root[data-danger="1"] .ahud-panel {
  border-color: rgba(242, 86, 86, 0.88);
  box-shadow:
    0 10px 28px rgba(2, 8, 18, 0.6),
    0 0 18px rgba(242, 86, 86, 0.28);
}

.ahud-root[data-rare="1"] .ahud-panel {
  border-color: rgba(245, 201, 102, 0.85);
  box-shadow:
    0 10px 30px rgba(2, 8, 18, 0.6),
    0 0 20px rgba(245, 201, 102, 0.22);
}

/* Header: spot + basket */
.ahud-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  margin-bottom: 7px;
  border-bottom: 1px solid rgba(214, 178, 106, 0.24);
}

.ahud-spot {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.ahud-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #5ce0c4;
  box-shadow: 0 0 8px rgba(92, 224, 196, 0.85);
  flex: 0 0 auto;
}

.ahud-spot-name {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: #f3dfb3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ahud-bag {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px 8px;
  font-size: 11px;
  color: #a9bfd8;
  white-space: nowrap;
}

.ahud-bag-item strong {
  font-weight: 600;
  color: #e9f3ff;
}

.ahud-bag-val strong {
  color: #f4cc74;
}

.ahud-bag-cat strong {
  color: #6ee7ce;
}

/* Body views */
.ahud-view {
  display: none;
}

.ahud-view.ahud-active {
  display: block;
}

/* Cast / Wait / Nibble status view */
.ahud-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 2px 0;
}

.ahud-status-main {
  min-width: 0;
}

.ahud-status-title {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #f4f8ff;
  line-height: 1.25;
}

.ahud-status-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #9cb6d4;
  line-height: 1.3;
}

.ahud-status-pill {
  flex: 0 0 auto;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  border: 1px solid rgba(92, 224, 196, 0.42);
  color: #79eed5;
  background: rgba(92, 224, 196, 0.1);
}

.ahud-root[data-phase="nibble"] .ahud-status-title {
  color: #ffd57a;
}

.ahud-root[data-phase="nibble"] .ahud-status-sub {
  color: #f3cf8c;
}

.ahud-root[data-phase="nibble"] .ahud-status-pill {
  border-color: rgba(244, 196, 98, 0.65);
  color: #ffd984;
  background: rgba(244, 196, 98, 0.14);
  animation: ahud-pulse 0.9s ease-in-out infinite;
}

/* Bite prompt view */
.ahud-bite-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  animation: ahud-pop 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.15);
}

.ahud-bite-lead {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ahud-bite-title {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #ffe08a;
  text-shadow: 0 0 12px rgba(255, 211, 105, 0.55);
}

.ahud-bite-keys {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 700;
  color: #081426;
  background: linear-gradient(180deg, #ffe294 0%, #eab44c 100%);
  padding: 2px 8px;
  border-radius: 5px;
  box-shadow: 0 0 12px rgba(248, 206, 104, 0.42);
}

.ahud-bite-timer {
  font-size: 15px;
  font-weight: 700;
  color: #7bf2d9;
  min-width: 46px;
  text-align: right;
}

.ahud-bite-timer.ahud-urgent {
  color: #ff6b6b;
}

.ahud-bar-track {
  position: relative;
  height: 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(214, 178, 106, 0.2);
  overflow: hidden;
  margin-top: 6px;
}

.ahud-bar-fill {
  height: 100%;
  width: 100%;
  transform-origin: left center;
  transform: scaleX(0);
  border-radius: 999px;
  will-change: transform;
}

.ahud-bite-fill {
  background: linear-gradient(90deg, #5ce0c4 0%, #f8cf70 65%, #ff6b6b 100%);
}

/* The bands line up with the actual thresholds, even when the card scales. */
.ahud-power {
  margin: 9px 0 3px;
  height: 12px;
  position: relative;
  border-radius: 4px;
  background: linear-gradient(90deg,#196674,#39cfa6 ${SILVER*100}%,#bdd0e7 0,#ebf9ff ${PERFECT*100}%,#ffc04c 0,#ffe49e);
  box-shadow: inset 0 0 0 1px #fff3;
}
.ahud-power:before {
  content:'';
  position:absolute;
  inset:0;
  background:repeating-linear-gradient(90deg,#00172e80 0 2px, transparent 2px 10%);
}
.ahud-power i {
  position:absolute;
  left:0;
  top:-4px;
  bottom:-4px;
  width:4px;
  margin-left:-2px;
  background:white;
  border-radius:3px;
  box-shadow:0 0 0 2px #102332,0 0 9px #fff;
}
.ahud-grade {color:#79eed5}
.ahud-root[data-grade="1"] .ahud-grade {color:#d6e6fc}
.ahud-root[data-grade="2"] .ahud-grade {color:#ffd572}
.ahud-root[data-grade="2"] .ahud-power {box-shadow:0 0 10px #ffbb4099}
.ahud-extra {
  display:flex;
  flex-wrap:wrap;
  justify-content:space-between;
  font-size:12px;
  margin-top:5px;
  gap:4px;
  color:#fcdf9d;
}
.ahud-root[data-phase="reel"] {
  zoom:1;
  top:50%;
  bottom:auto;
  left:clamp(8px,5vw,96px);
  width:122px;
  min-width:0;
  text-align:center;
  transform:translateY(-50%);
  transition:none;
}
.ahud-root[data-phase="reel"] .ahud-head,
.ahud-root[data-phase="reel"] .ahud-foot {display:none}
.ahud-root[data-phase="reel"] .ahud-panel {padding:10px 8px}
.ahud-reel-head {
  display:flex;
  justify-content:space-evenly;
  align-items:center;
  font-size:12px;
  color:#e5f3ff;
}
.ahud-reel-head b {color:#f9ce7b;font-size:16px}
.ahud-water {
  margin:8px auto;
  width:56px;
  height:clamp(102px,46vh,360px);
  position:relative;
  right:8px;
  background:repeating-linear-gradient(0deg,#b8f8ff29 0 1px,transparent 1px 10%),linear-gradient(#22707c,#103e56 55%,#09192d);
  border-radius:9px;
  box-shadow:0 0 0 1px #7adbdc88,inset 0 2px 16px #00182f99;
}
.ahud-zone {
  width:100%;
  position:absolute;
  border-radius:8px;
  border:2px solid #aaffae;
  background:linear-gradient(#59d777c4,#32d78270,#59d777c4);
}
.ahud-root[data-track="1"] .ahud-zone {
  background:#44e981c9;
  box-shadow:0 0 13px #35e58077,inset 0 0 10px #caff8dab;
}
.ahud-target {
  width:38px;
  position:absolute;
  left:50%;
  transform:translate(-50%,50%);
  filter:drop-shadow(0 2px 2px #001b2fb3);
}
.ahud-land {
  position:absolute;
  left:calc(100% + 8px);
  height:100%;
  width:10px;
  background:#03131f;
  box-shadow:0 0 0 1px #ffd27855;
  border-radius:6px;
  overflow:hidden;
}
.ahud-land i {
  display:block;
  height:100%;
  transform-origin:bottom;
  background:linear-gradient(#ffe096,#eca948);
}
.ahud-reel-state {font-size:14px;font-weight:700;color:#ffda84}
.ahud-root[data-track="1"] .ahud-reel-state {color:#84ffac}
.ahud-root[data-danger="1"] .ahud-reel-state {color:#ff9278}
.ahud-reel-tip {color:#cee5ef;font-size:11px;line-height:1.5;margin-top:4px}
.ahud-mobile {display:none}
@media (pointer:coarse) {
  .ahud-mobile {display:inline}
  .ahud-desktop {display:none}
  .ahud-foot .ahud-keys {display:none!important}
  .ahud-root[data-phase="reel"] {left:max(10px,env(safe-area-inset-left));width:108px}
}
@media (max-height:420px){
  .ahud-water {height:calc(100vh - 140px);margin:6px auto}
  .ahud-root[data-phase="reel"] .ahud-panel {padding:6px}
}
/* Caught result card */
.ahud-caught-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ahud-fish-id {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.ahud-swatch {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.75);
  box-shadow: 0 0 8px rgba(92, 224, 196, 0.4);
  flex: 0 0 auto;
}

.ahud-fish-name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #f6fbff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ahud-rare-tag {
  display: none;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #211503;
  background: linear-gradient(180deg, #ffe394 0%, #dda13b 100%);
  flex: 0 0 auto;
}

.ahud-rare-tag.ahud-show {
  display: inline-block;
}

.ahud-caught-stats {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex: 0 0 auto;
}

.ahud-fish-kg {
  font-size: 13px;
  font-weight: 600;
  color: #7eeed7;
}

.ahud-fish-price {
  font-size: 15px;
  font-weight: 700;
  color: #f8cf70;
}

/* Miss result card */
.ahud-miss {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 2px 0;
}

.ahud-miss-tag {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #ff8080;
  padding: 2px 7px;
  border-radius: 5px;
  border: 1px solid rgba(242, 86, 86, 0.45);
  background: rgba(242, 86, 86, 0.14);
  flex: 0 0 auto;
}

.ahud-miss-reason {
  font-size: 13px;
  color: #e6edf7;
  line-height: 1.3;
  flex: 1;
}

/* Footer hints */
.ahud-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 7px;
  padding-top: 6px;
  border-top: 1px solid rgba(214, 178, 106, 0.2);
  font-size: 11px;
  color: #8fa9c7;
}

.ahud-keys {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
}

.ahud-key {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.ahud-kbd {
  display: inline-block;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 3px;
  border: 1px solid rgba(214, 178, 106, 0.48);
  background: rgba(214, 178, 106, 0.12);
  color: #f3dfb3;
  font-size: 10.5px;
  font-weight: 700;
  text-align: center;
  line-height: 1.45;
}

.ahud-foot-note {
  color: #aec5db;
  font-size: 10.5px;
  white-space: nowrap;
}

@keyframes ahud-pop {
  0% { transform: scale(0.95); opacity: 0.7; }
  100% { transform: scale(1); opacity: 1; }
}

@keyframes ahud-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.58; }
}

@media (min-width: 900px) and (min-height:650px) {
  .ahud-root {width:430px;bottom:3vh;zoom:1.12}
}
@media (max-height: 480px) {
  .ahud-root {bottom: 6px;}
  .ahud-panel {padding: 6px 9px;}
  .ahud-foot {margin-top: 4px; padding-top: 4px;}
}
@media (max-width: 560px) {
  .ahud-root {
    width: min(395px, calc(100vw - 22px));
    bottom: max(8px, env(safe-area-inset-bottom, 0px) + 6px);
  }
  .ahud-panel {
    padding: 7px 10px 6px;
  }
  .ahud-head {
    padding-bottom: 5px;
    margin-bottom: 5px;
  }
  .ahud-spot-name,
  .ahud-bag {
    font-size: 10.5px;
  }
  .ahud-status-title,
  .ahud-fish-name {
    font-size: 14px;
  }
  .ahud-status-sub,
  .ahud-reel-tip,
  .ahud-miss-reason {
    font-size: 11px;
  }
  .ahud-bite-title {
    font-size: 14px;
  }
  .ahud-foot {justify-content:center}
}
@media (max-height: 480px) and (min-width: 448px) {
  .ahud-root {width: min(404px, calc(100vw - 216px));}
}
@media (max-width: 600px), (max-height: 480px) {
  .ahud-head, .ahud-bag, .ahud-keys, .ahud-reel-head, .ahud-caught-top {
    flex-wrap: wrap;
    row-gap: 3px;
  }
  .ahud-bag {white-space: normal;}
  .ahud-bag-item {white-space: nowrap;}
}
`;

const STATUS_COPY = {
  cast: {
    title: '抛竿入水',
    sub: '等浮漂落稳，再看水面的动静',
    pill: '抛投中',
  },
  wait: {
    title: '静候鱼讯',
    sub: '等浮漂沉下、听到提示音再提竿',
    pill: '待口',
  },
  nibble: {
    title: '轻口试探',
    sub: '先别动，等浮漂沉下去',
    pill: '勿早提',
  },
};

function ensureStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

export function createAnglingHud() {
  ensureStyles();

  const root = document.createElement('div');
  root.className = 'ahud-root ahud-hidden';
  root.setAttribute('aria-label', '海钓');

  root.innerHTML = `
    <div class="ahud-panel">
      <div class="ahud-head">
        <div class="ahud-spot">
          <span class="ahud-dot"></span>
          <span class="ahud-spot-name" data-el="spot">夜海钓点</span>
        </div>
        <div class="ahud-bag">
          <span class="ahud-bag-item">鱼篓 <strong data-el="bagCount">0尾</strong></span>
          <span class="ahud-bag-item ahud-bag-val"><strong data-el="bagValue">¥0</strong></span>
          <span class="ahud-bag-item">纪录 <strong data-el="bagBest">--</strong></span>
          <span class="ahud-bag-item ahud-bag-cat">图鉴 <strong data-el="bagCat">0/0</strong></span>
        </div>
      </div>

      <div class="ahud-view" data-view="power">
        <div class="ahud-status">
          <div class="ahud-status-main">
            <div class="ahud-status-title ahud-grade" data-el="strength"></div>
            <div class="ahud-status-sub"><span class="ahud-desktop">按住左键 / E 蓄力</span><span class="ahud-mobile">按住右侧蓄力</span> · 松开抛竿</div>
          </div>
          <span class="ahud-status-pill" data-el="distance"></span>
        </div>
        <div class="ahud-power"><i data-el="needle"></i></div>
      </div>
      <div class="ahud-view" data-view="status">
        <div class="ahud-status">
          <div class="ahud-status-main">
            <div class="ahud-status-title" data-el="statusTitle"></div>
            <div class="ahud-status-sub" data-el="statusSub"></div>
          </div>
          <span class="ahud-status-pill ahud-grade" data-el="statusPill"></span>
        </div>
      </div>

      <div class="ahud-view" data-view="bite">
        <div class="ahud-bite-top">
          <div class="ahud-bite-lead">
            <span class="ahud-bite-title" role="alert">快提竿！</span>
            <span class="ahud-bite-keys"><span class="ahud-desktop">按左键 / E</span><span class="ahud-mobile">点「提竿」</span></span>
          </div>
          <span class="ahud-bite-timer" data-el="biteTimer">1.65s</span>
        </div>
        <div class="ahud-bar-track">
          <div class="ahud-bar-fill ahud-bite-fill" data-el="biteBar"></div>
        </div>
      </div>

      <div class="ahud-view" data-view="reel">
        <div class="ahud-reel-head"><b data-el="progVal"></b><span data-el="remaining"></span></div>
        <div class="ahud-water">
          <div class="ahud-zone" data-el="zone"></div>
          <svg class="ahud-target" data-el="target" viewBox="0 0 44 26" aria-hidden="true">
            <path d="M12 11 Q14 7 20 6 L17 2 Q25 1 30 6 Q38 7 42 14 Q36 22 26 21 L21 24 L21 20 Q15 19 12 16 L3 21 L5 13 L3 5 Z" fill="#ffc15b" stroke="#112a3d" stroke-width="2" stroke-linejoin="round"/>
            <path d="M14 15 Q26 19 40 14 Q30 25 14 15" fill="#fff5ce"/>
            <path d="M26 12 L19 10 L22 15 Z" fill="#cf673a"/>
            <circle cx="33" cy="11" r="2.4" fill="#0d2537"/>
          </svg>
          <div class="ahud-land"><i data-el="progBar"></i></div>
        </div>
        <div class="ahud-reel-state" data-el="reelState" aria-live="polite"></div>
        <div class="ahud-reel-tip">绿条跟住鱼标<br>按住升 · 松开降<br><span class="ahud-desktop">左键 / E · F 收线</span><span class="ahud-mobile">点右侧「上提」</span></div>
      </div>

      <div class="ahud-view" data-view="caught" role="status">
        <div class="ahud-caught-top">
          <div class="ahud-fish-id">
            <span class="ahud-swatch" data-el="fishSwatch"></span>
            <span class="ahud-fish-name" data-el="fishName"></span>
            <span class="ahud-rare-tag" data-el="fishRare">稀有</span>
          </div>
          <div class="ahud-caught-stats">
            <span class="ahud-fish-kg" data-el="fishKg"></span>
            <span class="ahud-fish-price" data-el="fishPrice"></span>
          </div>
        </div>
        <div class="ahud-extra"><strong class="ahud-grade" data-el="quality"></strong><span data-el="bonus"></span></div>
      </div>

      <div class="ahud-view" data-view="miss" role="status">
        <div class="ahud-miss">
          <span class="ahud-miss-tag">未中鱼</span>
          <span class="ahud-miss-reason" data-el="missReason">鱼儿溜走了</span>
        </div>
      </div>

      <div class="ahud-foot">
        <div class="ahud-keys" data-el="footPlay">
          <span class="ahud-key"><span class="ahud-kbd">F</span> 收线</span>
        </div>
        <div class="ahud-keys" data-el="footResult" style="display:none">
          <span class="ahud-key"><span class="ahud-kbd">E</span> 再抛</span>
          <span class="ahud-key"><span class="ahud-kbd">R</span> 全部出售</span>
          <span class="ahud-key"><span class="ahud-kbd">F</span> 收线</span>
        </div>
        <span class="ahud-foot-note" data-el="footNote">丰城港 · 海钓</span>
      </div>
    </div>
  `;

  if (typeof document !== 'undefined' && document.body) {
    document.body.appendChild(root);
  }

  const q = (name) => root.querySelector(`[data-el="${name}"]`);
  const views = {
    power: root.querySelector('[data-view="power"]'),
    status: root.querySelector('[data-view="status"]'),
    bite: root.querySelector('[data-view="bite"]'),
    reel: root.querySelector('[data-view="reel"]'),
    caught: root.querySelector('[data-view="caught"]'),
    miss: root.querySelector('[data-view="miss"]'),
  };

  const els = {
    spot: q('spot'),
    bagCount: q('bagCount'),
    bagValue: q('bagValue'),
    bagBest: q('bagBest'),
    bagCat: q('bagCat'),
    statusTitle: q('statusTitle'),
    statusSub: q('statusSub'),
    statusPill: q('statusPill'),
    biteTimer: q('biteTimer'),
    biteBar: q('biteBar'),
    reelState: q('reelState'),
    progBar: q('progBar'),
    progVal: q('progVal'),
    needle: q('needle'), strength: q('strength'), distance: q('distance'),
    target: q('target'), zone: q('zone'), remaining: q('remaining'),
    quality: q('quality'), bonus: q('bonus'),
    fishSwatch: q('fishSwatch'),
    fishName: q('fishName'),
    fishRare: q('fishRare'),
    fishKg: q('fishKg'),
    fishPrice: q('fishPrice'),
    missReason: q('missReason'),
    footPlay: q('footPlay'),
    footResult: q('footResult'),
    footNote: q('footNote'),
  };

  let visible = false;
  let lastPhase = '';
  let lastLine = null, sold = false;
  const label = (el, value) => {
    if(el.textContent !== value) el.textContent = value;
  };
  let lastView = '';
  let lastSpot = '';
  let lastBagKey = '';
  let lastFishKey = '';
  let lastReason = '';

  function setActiveView(name) {
    if (lastView === name) return;
    for (const k in views) {
      views[k].classList.toggle('ahud-active', k === name);
    }
    lastView = name;
  }

  function clearSpeciesDisplay() {
    if (!lastFishKey) return;
    lastFishKey = '';
    els.fishName.textContent = '';
    els.fishKg.textContent = '';
    els.fishPrice.textContent = '';
    els.fishRare.classList.remove('ahud-show');
    root.removeAttribute('data-rare');
  }

  function update(f, bag) {
    if (!f) {
      if (visible) {
        visible = false;
        lastLine = null;
        root.classList.add('ahud-hidden');
        root.removeAttribute('data-danger');
        clearSpeciesDisplay();
      }
      return;
    }

    if (!visible) {
      visible = true;
      root.classList.remove('ahud-hidden');
    }

    // Spot
    const spot = f.site || f.spot || '夜海钓点';
    if (spot !== lastSpot) {
      lastSpot = spot;
      els.spot.textContent = spot;
    }

    // Bag
    const b = bag || {};
    const count = Number.isFinite(b.count) ? b.count : 0;
    const value = Number.isFinite(b.value) ? b.value : 0;
    const best = Number.isFinite(b.best) ? b.best : 0;
    const seen = Number.isFinite(b.seen) ? b.seen : 0;
    const total = Number.isFinite(b.total) ? b.total : 0;
    const bagKey = `${count}|${value}|${best}|${seen}|${total}`;
    if (bagKey !== lastBagKey) {
      lastBagKey = bagKey;
      els.bagCount.textContent = `${count}尾`;
      els.bagValue.textContent = fmtYuan(value);
      els.bagBest.textContent = fmtKg(best);
      els.bagCat.textContent = `${seen}/${total}`;
    }

    const phase = f.phase || 'wait';
    const isResult = phase === 'caught' || phase === 'miss';

    const changed = f !== lastLine || phase !== lastPhase;
    // Ready, waiting and result cards are static until a sale or a new cast.
    if (!changed && phase!=='charge' && phase!=='bite' && phase!=='reel' && sold===f.sold) return;
    sold = f.sold;
    lastLine = f;
    if (changed) {
      lastPhase = phase;
      root.setAttribute('data-phase', phase);
      els.footPlay.style.display = isResult ? 'none' : 'flex';
      els.footResult.style.display = isResult ? 'flex' : 'none';
      els.footNote.textContent = isResult ? '长按再抛，松开出竿' : phase==='ready'||phase==='charge' ?
        (SILVER*100)+'% 银星 · '+(PERFECT*100)+'% 完美金星' :
        f.distance.toFixed(1)+' 米 · '+grades[f.grade]+' ×'+priceRates[f.grade];
      if (phase !== 'reel') root.removeAttribute('data-danger');
      if (phase !== 'caught') clearSpeciesDisplay();
    }

    if(root.dataset.grade!==String(f.grade))root.dataset.grade=String(f.grade);
    if (phase === 'ready'||phase === 'charge') {
      setActiveView('power');
      const percent = Math.floor(f.power*100);
      label(els.strength, phase==='ready' ? '抛竿力度' :
        percent+'% · '+(f.grade===2?'完美！':grades[f.grade]));
      els.needle.style.left = (f.power*100)+'%';
      label(els.distance, f.distance.toFixed(1)+' 米');
      return;
    }

    if (phase === 'cast' || phase === 'wait' || phase === 'nibble') {
      setActiveView('status');
      const copy = STATUS_COPY[phase];
      els.statusTitle.textContent = copy.title;
      els.statusSub.textContent = copy.sub;
      els.statusPill.textContent = f.grade===2 && phase!=='nibble' ? '完美抛竿' : copy.pill;
      return;
    }

    if (phase === 'bite') {
      setActiveView('bite');
      const elapsed = Number.isFinite(f.elapsed) ? f.elapsed : 0;
      const rem = Math.max(0, BITE_WINDOW - elapsed);
      const frac = clamp01(rem / BITE_WINDOW);
      els.biteTimer.textContent = `${rem.toFixed(2)}s`;
      els.biteTimer.classList.toggle('ahud-urgent', rem <= 0.55);
      els.biteBar.style.transform = `scaleX(${frac})`;
      return;
    }

    if (phase === 'reel') {
      setActiveView('reel');
      const prog = clamp01(f.progress);
      const danger = f.strain > .3;
      const track = f.tracking ? '1' : '0';
      if(root.dataset.track!==track)root.dataset.track=track;
      if(danger !== (root.dataset.danger==='1')){
        if(danger)root.dataset.danger='1';
        else root.removeAttribute('data-danger');
      }
      if(changed)els.zone.style.height = (100*f.barSize)+'%';
      els.zone.style.bottom = (100*(f.barY-f.barSize/2))+'%';
      els.target.style.bottom = (100*f.fishY)+'%';
      els.progBar.style.transform = 'scaleY('+prog+')';
      label(els.progVal, Math.floor(100*prog)+'%');
      label(els.remaining, Math.ceil(REEL_TIMEOUT-f.elapsed)+' 秒');
      label(els.reelState, danger ? '快松开！' : f.tracking ? '正在收线' :
        f.fishY>f.barY ? '↑ 按住上提' : '↓ 松开下沉');
      return;
    }

    if (phase === 'caught') {
      setActiveView('caught');
      const fish = f.fish || {};
      const color = toHexColor(fish.color);
      const name = fish.name || '未知海鱼';
      const kg = fmtKg(fish.kg);
      const price = fmtYuan(saleValue(fish));
      const rare = Boolean(fish.rare);
      const fishKey = f.sold+'|'+fish.grade+'|'+(fish.bonus?.name||'')+`${fish.id ?? ''}|${name}|${kg}|${price}|${rare}|${color}`;

      if (fishKey !== lastFishKey) {
        lastFishKey = fishKey;
        els.fishSwatch.style.backgroundColor = color;
        els.fishName.textContent = name;
        els.fishKg.textContent = kg;
        els.fishPrice.textContent = price;
        els.quality.textContent = (fish.grade?'★ ':'')+grades[fish.grade]+' ×'+priceRates[fish.grade]+'　¥'+fish.price;
        const extra = fish.bonus ? fish.bonus.name+' +¥'+fish.bonus.price : '';
        els.bonus.textContent = (extra||'已收入鱼篓');
        if(f.sold)els.bonus.textContent = extra+'　已售出';
        els.fishRare.classList.toggle('ahud-show', rare);
        if (rare) root.setAttribute('data-rare', '1');
        else root.removeAttribute('data-rare');
      }
      return;
    }

    // miss
    setActiveView('miss');
    const reason = f.reason || '鱼儿挣脱溜走了';
    if (reason !== lastReason) {
      lastReason = reason;
      els.missReason.textContent = reason;
    }
  }

  return { update };
}
