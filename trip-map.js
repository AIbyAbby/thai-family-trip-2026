const RAIL_VER = '20261203-17';
const railMapButton = `<button type="button" class="primary" data-rail-map><img src="bangkok-rail.svg?v=${RAIL_VER}" alt="" width="68" height="48"> 曼谷捷運圖</button>`;
let railZoom = 100;
let railDay = 'all';
let railSvgLoaded = false;

const RAIL_DAY_DESC = {
  all: '點站名、碼頭或飯店直接開 Google Maps；點上方天數可只高亮當天會搭的站。',
  d1: '12/5 Day 1：機場 A1 → 披耶泰 A8／N2 → 阿索克 E4（飯店）⇄ 暹羅 CEN → 國立體育館 W1（朱拉美食街）',
  d2: '12/6 Day 2：蘇坤蔚 BL22 → 甘帕安碧 BL12（恰圖恰）→ 蒙奇 N8 → 阿黎 N5（Lay Lao）→ 沙潘塔克辛 S6 搭船（鄭王廟 N8 → ICONSIAM 遊船 Pier 4）',
  d5: '12/9 Day 5：披耶泰 N2（Hotel Tranz）⇄ 奇隆 E1（四面佛／LV展）→ 暹羅 CEN（百貨群）；無人機備案走沙南猜 BL31',
  d6: '12/10 Day 6：披耶泰 A8（Hotel Tranz 旁）搭機場快線 ARL 直達素萬那普機場 A1 返台'
};

function getRailSvg() {
  return document.querySelector('#rail-svg-host svg');
}

function applyRailZoom(next) {
  railZoom = Math.min(180, Math.max(60, next));
  const svg = getRailSvg();
  const lbl = document.querySelector('#rail-zoom-label');
  if (svg) svg.style.width = Math.round(960 * (railZoom / 100)) + 'px';
  if (lbl) lbl.textContent = railZoom + '%';
}

function applyRailDay(day) {
  railDay = RAIL_DAY_DESC[day] ? day : 'all';
  document.querySelectorAll('[data-rail-day]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.railDay === railDay);
  });
  const sum = document.querySelector('#rail-summary');
  if (sum) sum.textContent = RAIL_DAY_DESC[railDay];

  const svgRoot = getRailSvg();
  if (!svgRoot) return;

  if (railDay === 'all') {
    svgRoot.classList.remove('is-filtered');
    svgRoot.querySelectorAll('[data-days]').forEach((el) => el.classList.remove('is-match'));
  } else {
    svgRoot.classList.add('is-filtered');
    svgRoot.querySelectorAll('[data-days]').forEach((el) => {
      const days = (el.getAttribute('data-days') || '').split(/\s+/);
      el.classList.toggle('is-match', days.includes(railDay));
    });
  }
}

async function ensureRailSvgLoaded() {
  if (railSvgLoaded && getRailSvg()) return;
  const host = document.querySelector('#rail-svg-host');
  if (!host) return;
  try {
    const res = await fetch(`bangkok-rail.svg?v=${RAIL_VER}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    host.innerHTML = await res.text();
    railSvgLoaded = true;
    applyRailZoom(railZoom);
    applyRailDay(railDay);
  } catch {
    host.innerHTML = `<p style="padding:16px">地圖載入失敗，請點下方連結開啟全尺寸地圖。</p>`;
  }
}

document.addEventListener('click', (event) => {
  if (event.target.closest('[data-rail-map]')) {
    const dlg = document.querySelector('#rail-map');
    if (dlg) {
      applyRailZoom(100);
      applyRailDay('all');
      dlg.showModal();
      ensureRailSvgLoaded();
    }
    return;
  }
  const dayBtn = event.target.closest('[data-rail-day]');
  if (dayBtn) {
    applyRailDay(dayBtn.dataset.railDay);
    return;
  }
  const zoomBtn = event.target.closest('[data-rail-zoom]');
  if (zoomBtn) {
    const dir = Number(zoomBtn.dataset.railZoom);
    applyRailZoom(dir === 0 ? 100 : railZoom + dir * 20);
  }
});
