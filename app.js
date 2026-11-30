const T = window.TRAVEL;
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const CACHE_NAME = 'thai-travel-v2-20261130-14';
const CHECK_KEY = 'thai-trip-2026-v2-checks';
const LEDGER_KEY = 'thai-trip-2026-v2-ledger';
const RATE_KEY = 'thai-trip-2026-v2-rate';

let checks = {};
let ledger = [];
let currentRate = 0.95;
let rateSourceText = '離線參考匯率：1 THB ≈ 0.95 TWD';
let storageOK = true;
let lastDay = 'd1';
let ledgerFilter = 'all';
let offlineReady = false;

try {
  const parsedChecks = JSON.parse(localStorage.getItem(CHECK_KEY) || '{}');
  if (parsedChecks && typeof parsedChecks === 'object' && !Array.isArray(parsedChecks)) checks = parsedChecks;
  const parsedLedger = JSON.parse(localStorage.getItem(LEDGER_KEY) || '[]');
  if (Array.isArray(parsedLedger)) ledger = parsedLedger;
  const savedRate = parseFloat(localStorage.getItem(RATE_KEY));
  if (savedRate > 0 && savedRate < 10) {
    currentRate = savedRate;
    rateSourceText = `上次更新匯率：1 THB ≈ ${currentRate.toFixed(3)} TWD`;
  }
} catch {
  storageOK = false;
}

const mapIcon = '<span aria-hidden="true">⌖</span>';

function toast(s) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = s;
  el.classList.add('visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('visible'), 3600);
}

function fold(label, body, id = '') {
  return `<details class="fold" ${id ? `id="${id}"` : ''}><summary>${esc(label)}</summary><div class="detail-body">${body}</div></details>`;
}

function checklist(items) {
  return items.map((i) => `<label class="check"><input type="checkbox" data-check="${esc(i.id)}" ${checks[i.id] ? 'checked' : ''}><span>${esc(i.text)}</span></label>`).join('');
}

function hotel(h) {
  return `<h3>${esc(h.name)}</h3><div class="actions"><a class="primary" target="_blank" rel="noopener" href="${esc(h.map)}">${mapIcon} 回飯店導航</a><button type="button" class="secondary" data-copy="${esc(h.name)}">複製店名</button></div>`;
}

function flightHTML() {
  return T.flights.map((f) => `<div class="flight"><div><small>${esc(f.day)}</small><strong>${esc(f.from)}</strong><strong>${esc(f.to)}</strong></div><div><p>${esc(f.no)}</p><small>${esc(f.note)}</small></div></div>`).join('');
}

function isTransit(s) {
  return /^(前往|返回|回飯店|步行前往|ARL|搭|藍旗|包車前往|包車返回|機場快線|分組前往)/.test(s.name) && !/返回飯店休息/.test(s.name);
}

function foodSection() {
  return `<details class="food-section"><summary>美食店家與地圖</summary><div class="detail-body"><div class="food-links"><a href="https://maps.app.goo.gl/T4fBWZBAXPmUpZQS9" target="_blank" rel="noopener">松松海鮮店<span>開啟地圖</span></a><a href="https://maps.app.goo.gl/iTt8kZcTtYDkv8518" target="_blank" rel="noopener">Jim Jum 泰式陶鍋<span>開啟地圖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Jeh+O+Chula+Bangkok&hl=zh-TW" target="_blank" rel="noopener">Jeh O Chula 媽媽麵<span>開啟地圖</span></a><a href="https://www.google.com/maps/search/?api=1&query=June+Pang+Banthat+Thong&hl=zh-TW" target="_blank" rel="noopener">June Pang 泰式烤麵包<span>開啟地圖</span></a><a href="https://www.google.com/maps/search/?api=1&query=YOLK+Banthat+Thong&hl=zh-TW" target="_blank" rel="noopener">YOLK 蛋塔<span>開啟地圖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Jae+Wan+Banthat+Thong&hl=zh-TW" target="_blank" rel="noopener">Jae Wan 泰式甜品<span>開啟地圖</span></a></div><div class="food-images"><button type="button" class="food-img-btn" data-lightbox="chula-food-guide.png" data-caption="朱拉隆功美食一條街店家參考圖"><img src="chula-food-guide.png" alt="朱拉隆功美食一條街店家參考圖" loading="lazy" width="505" height="699"><span>美食店家圖 · 放大</span></button><button type="button" class="food-img-btn" data-lightbox="chula-food-map.jpg" data-caption="朱拉隆功美食一條街餐廳位置圖"><img src="chula-food-map.jpg" alt="朱拉隆功美食一條街餐廳位置圖" loading="lazy" width="493" height="814"><span>美食位置圖 · 放大</span></button></div></div></details>`;
}

function cruiseSections() {
  return `<details class="food-section"><summary>🎫 現場取票與登船怎麼走</summary><div class="detail-body"><p><strong>1. 走到 4 號碼頭櫃檯（18:30～20:00，建議 19:30 前）</strong><br>從 ICONSIAM 商場 G 樓（SookSiam 同層）往靠河側走出戶外廣場（River Park），沿河濱指標找 4 號碼頭（Pier 4）旁的「The Luxury White」專屬櫃檯。</p><p><strong>2. 派 1 人持憑證換票</strong><br>出示手機 Klook 電子憑證 QR Code（建議先截圖）與訂購人護照／護照照片，一次領取全組實體登船票與桌號貼紙。</p><p><strong>3. 20:00 回 Pier 4 排隊登船</strong><br>換票後可先在商場或河畔拍照，約 20:00 回到 Pier 4 跟著「The Luxury White」牌子上船，由服務員依桌號帶位至上層甲板。</p></div></details><details class="food-section"><summary>🚢 船上餐點、表演與夜景</summary><div class="detail-body"><p><strong>座位與航程</strong>：三層樓白色遊船，上層露天甲板享 360 度昭披耶河夜景（晚風偏涼建議帶薄外套）；20:15 開航、22:15 返回 ICONSIAM 4 號碼頭下船。</p><p><strong>餐飲特色</strong>：泰式與國際豪華自助晚餐（烤大蝦、淡菜、鮭魚生魚片、熱菜與甜點）及飲料（是否含啤酒暢飲依 Klook 方案）。</p><p><strong>表演與地標</strong>：現場樂團演唱、泰國傳統舞、卡巴萊歌舞秀；沿途賞鄭王廟、大皇宮、玉佛寺、拉瑪八世橋與河岸燈光。</p></div></details>`;
}

function stop(s) {
  const transit = isTransit(s);
  const book = s.status === '已預約';
  const pending = s.status === '待確認';
  const link = s.map ? `<a class="primary" target="_blank" rel="noopener" href="${esc(s.map)}">${mapIcon} ${esc(s.mapLabel || 'Google 地圖導航')}</a>` : '';
  const body = `<p>${esc(s.detail)}</p>${s.extra.map((x) => `<p>${esc(x)}</p>`).join('')}`;
  const nav = link ? `<div class="actions">${link}<button type="button" class="secondary" data-copy="${esc(s.place)}" aria-label="複製${esc(s.place)}">複製地點</button></div>` : '';
  return `<article class="stop ${transit ? 'transit' : ''}" id="${s.id}"><details class="stop-detail"><summary><div class="time">${esc(s.time)}</div><h3>${esc(s.name)}</h3><div class="tags">${pending ? '<span class="tag pending">待確認</span>' : book ? '<span class="tag booked">已預約</span>' : ''}${s.modes.slice(0, 3).map((m) => `<span class="tag">${esc(m)}</span>`).join('')}</div><span class="expand-hint">${s.name.includes('Big C') ? '購物提醒與細節' : '點開交通與提醒'}</span></summary><div class="detail-body">${body}</div></details>${s.critical ? `<div class="critical">${esc(s.critical)}</div>` : ''}${nav}${s.id === 'd1-9' ? foodSection() : ''}${s.id === 'd2-10' ? cruiseSections() : ''}</article>`;
}

function dayPagerHTML(d) {
  const idx = T.days.findIndex((x) => x.id === d.id);
  const prev = idx > 0 ? T.days[idx - 1] : null;
  const next = idx < T.days.length - 1 ? T.days[idx + 1] : null;
  return `<nav class="day-pager" aria-label="切換前後一天">${
    prev
      ? `<a href="#${prev.id}"><small>← 前一天</small><strong>${prev.label} ${esc(prev.title)}</strong></a>`
      : `<a href="#overview"><small>← 返回</small><strong>六日行程總覽</strong></a>`
  }${
    next
      ? `<a class="next" href="#${next.id}"><small>下一天 →</small><strong>${next.label} ${esc(next.title)}</strong></a>`
      : `<a class="next" href="#tools"><small>前往工具 →</small><strong>匯率換算與記帳</strong></a>`
  }</nav>`;
}

function dayHTML(d) {
  return `<section class="hero"><p class="eyebrow">DAY ${d.id.slice(1)} · ${d.label} 星期${d.weekday} · ${d.id === 'd1' ? '抵達前台灣時間／抵達後泰國時間' : '泰國時間'}</p><h1>${esc(d.title)}</h1><p class="route">${esc(d.route)}</p></section><div class="alert"><strong>${esc(d.alert[0])}</strong>${esc(d.alert[1])}</div><div class="mobile-hotel">${fold(d.id === 'd6' ? '出發飯店與導航' : '今晚住宿與回程導航', hotel(d.hotel))}</div>${fold('今天記得帶', checklist(d.bring.map((text, i) => ({ id: `${d.id}-bring-${i}`, text }))))}<div class="section-head"><h2>今天這樣走</h2><button type="button" class="toggle-all-btn" id="toggle-all" data-expanded="false">全部展開</button></div><div class="timeline">${d.stops.map(stop).join('')}</div><section class="subsection"><h2>備案與調整</h2>${fold('今天的備用方案', `<p>${esc(d.backup)}</p>${d.id === 'd1' ? '<a class="primary" href="https://www.google.com/maps/dir/?api=1&destination=Erawan+Shrine+Bangkok&travelmode=transit&hl=zh-TW" target="_blank" rel="noopener">四面佛 Google 導航</a>' : ''}`)}${d.drone ? fold('無人機備案 19:50', d.drone.map(([time, content]) => `<p><strong>${esc(time)}</strong><br>${esc(content)}</p>`).join('') + '<a target="_blank" rel="noopener" href="https://www.tourismthailand.org/Articles/vijit-chao-phraya-2026-en">查看官方活動資訊</a>') : ''}${fold('如果今天晚出發或累了', `<p>${esc(d.fallback)}</p>`)}</section>${dayPagerHTML(d)}`;
}

function overview() {
  return `<section class="hero"><p class="eyebrow">2026.12.05 — 12.10 · 六日旅行</p><h1>一起去泰國</h1><p class="route">曼谷與芭達雅六日行程</p></section><div class="day-grid">${T.days.map((d) => `<a class="day-tile" href="#${d.id}"><span class="eyebrow">${d.label} 星期${d.weekday} · DAY ${d.id.slice(1)}</span><h3>${esc(d.title)}</h3><p>${esc(d.route)}</p></a>`).join('')}</div><section class="subsection"><h2>出發與返台</h2><div class="panel">${flightHTML()}</div></section>`;
}

function info() {
  return `<section class="hero"><p class="eyebrow">航班與飯店</p><h1>航班與住宿</h1><p class="route">起降時間皆為當地時間，泰國比台灣慢 1 小時。</p></section><div class="panel">${flightHTML()}</div><h2>三間飯店</h2>${T.hotels.map((h, i) => `<div class="panel"><p class="eyebrow">${['12／5、12／6 · 曼谷', '12／7、12／8 · 芭達雅', '12／9 · 曼谷'][i]}</p>${hotel(h)}</div>`).join('')}${fold('機場交通與付款提醒', '<p>去程：1968 新店站 05:40 發車，東森廣場 05:55 上車；建議 05:45～05:50 候車。</p><p>曼谷入城：ARL 至 Makkasan，步行轉 MRT Phetchaburi 至 Sukhumvit。</p><p>返台：13:15 前離開 Hotel Tranz 往 ARL Phaya Thai，直達 Suvarnabhumi。ARL、BTS、MRT 為不同系統，購票與付款依現場標示；備泰銖現金。</p>')}`;
}

function todo() {
  const all = T.checks.flatMap((g) => g.items);
  const n = all.filter((i) => checks[i.id]).length;
  return `<section class="hero"><p class="eyebrow">出發前準備</p><h1>行前待辦</h1><p class="route" id="progress">已完成 ${n}／${all.length} 項</p></section>${T.checks.map((g) => fold(g.name, checklist(g.items))).join('')}<div class="panel"><h3>官方入境卡入口</h3><a class="primary" href="https://tdac.immigration.go.th/arrival-card/#/home" target="_blank" rel="noopener">開啟 TDAC 官方網站</a></div>`;
}

function expenseListHTML() {
  const filtered = ledger.filter((item) => ledgerFilter === 'all' || (item.day && item.day.startsWith(ledgerFilter)));
  if (!filtered.length) {
    return '<div class="empty-box">目前尚無符合條件的花費紀錄，可用上方表單記下第一筆！</div>';
  }
  return filtered.map((item) => {
    const icon = (item.category || '📌').split(' ')[0];
    const isTHB = item.currency === 'THB';
    const mainAmt = isTHB ? `฿ ${Number(item.amount).toLocaleString()}` : `NT$ ${Number(item.amount).toLocaleString()}`;
    const subAmt = isTHB ? `約 NT$ ${Number(item.twd).toLocaleString()}` : `約 ฿ ${Number(item.thb).toLocaleString()}`;
    return `<div class="expense-item"><div class="expense-left"><div class="expense-ico">${esc(icon)}</div><div class="expense-info"><div class="expense-title">${esc(item.name)}</div><div class="expense-meta">${esc(item.day)} · ${esc(item.category)} · ${esc(item.payment)}</div></div></div><div class="expense-right"><div class="expense-main-amt">${mainAmt}</div><div class="expense-sub-amt">${subAmt}</div></div><button type="button" class="del-exp-btn" data-del-exp="${esc(item.id)}" aria-label="刪除此筆紀錄" title="刪除">✕</button></div>`;
  }).join('');
}

function toolsView() {
  const sumTWD = ledger.reduce((acc, i) => acc + (Number(i.twd) || 0), 0);
  const sumTHB = ledger.reduce((acc, i) => acc + (Number(i.thb) || 0), 0);
  const defaultDayOption = T.days.find((d) => d.id === lastDay);
  const defaultDayVal = defaultDayOption ? `DAY ${defaultDayOption.id.slice(1)} (${defaultDayOption.label})` : 'DAY 1 (12/5)';

  return `<section class="hero"><p class="eyebrow">旅途工具</p><h1>匯率換算與旅遊記帳</h1></section>

  <div class="panel">
    <h3>泰銖 ↔ 台幣 雙向匯率換算</h3>
    <div class="calc-grid">
      <div class="field">
        <label for="calc-thb">泰銖 THB (฿)</label>
        <input id="calc-thb" class="calc-input" type="number" inputmode="decimal" value="1000" placeholder="輸入泰銖">
      </div>
      <div class="field">
        <label for="calc-twd">台幣 TWD (NT$)</label>
        <input id="calc-twd" class="calc-input" type="number" inputmode="decimal" value="${Math.round(1000 * currentRate)}" placeholder="換算台幣">
      </div>
    </div>
    <div class="quick-chips">
      <button type="button" class="chip-btn" data-quick-thb="50">฿50 泰奶</button>
      <button type="button" class="chip-btn" data-quick-thb="100">฿100 小吃</button>
      <button type="button" class="chip-btn" data-quick-thb="350">฿350 按摩</button>
      <button type="button" class="chip-btn" data-quick-thb="800">฿800 聚餐</button>
      <button type="button" class="chip-btn" data-quick-thb="2000">฿2000 採買</button>
    </div>
    <button type="button" class="primary" id="btn-fill-ledger" style="width:100%">＋ 帶入這筆金額到下方記帳表</button>
    <div class="rate-bar">
      <span id="rate-label">${esc(rateSourceText)}</span>
      <button type="button" class="link-btn" id="btn-refresh-rate">更新即時匯率</button>
    </div>
  </div>

  <div class="panel" id="ledger-panel">
    <h3>家庭旅遊記帳本</h3>
    <div class="ledger-summary">
      <div class="sum-card">
        <small>累計總花費（折合台幣）</small>
        <strong id="sum-twd">NT$ ${sumTWD.toLocaleString()}</strong>
        <div class="sub">家庭全體總支出</div>
      </div>
      <div class="sum-card">
        <small>折合泰銖總計</small>
        <strong id="sum-thb">฿ ${sumTHB.toLocaleString()}</strong>
        <div class="sub" id="sum-count">共 ${ledger.length} 筆紀錄</div>
      </div>
    </div>

    <form class="ledger-form" id="ledger-form">
      <div class="form-2col">
        <div class="field">
          <label for="exp-day">日期／天數</label>
          <select id="exp-day">
            ${T.days.map((d) => {
              const val = `DAY ${d.id.slice(1)} (${d.label})`;
              return `<option value="${val}" ${val === defaultDayVal ? 'selected' : ''}>${val} ${esc(d.title)}</option>`;
            }).join('')}
            <option value="行前支出">行前準備／機加酒</option>
          </select>
        </div>
        <div class="field">
          <label for="exp-cat">類別</label>
          <select id="exp-cat">
            <option value="🍲 飲食餐飲">🍲 飲食餐飲</option>
            <option value="🚕 交通車資">🚕 交通車資</option>
            <option value="🎟️ 景點門票">🎟️ 景點門票</option>
            <option value="🛍️ 購物採買">🛍️ 購物採買</option>
            <option value="💆 按摩放鬆">💆 按摩放鬆</option>
            <option value="🏨 住宿費用">🏨 住宿費用</option>
            <option value="📌 其他雜支">📌 其他雜支</option>
          </select>
        </div>
      </div>

      <div class="form-2col">
        <div class="field">
          <label for="exp-name">項目名稱／備註</label>
          <input id="exp-name" type="text" placeholder="例：朱拉美食街、包車、Big C 伴手禮">
        </div>
        <div class="field">
          <label for="exp-amt">金額與幣別</label>
          <div class="amount-combo">
            <select id="exp-cur" aria-label="幣別">
              <option value="THB">泰銖 ฿</option>
              <option value="TWD">台幣 NT$</option>
            </select>
            <input id="exp-amt" type="number" inputmode="decimal" min="0" step="any" placeholder="輸入金額">
          </div>
        </div>
      </div>

      <div class="form-2col">
        <div class="field">
          <label for="exp-pay">支付方式</label>
          <select id="exp-pay">
            <option value="💵 現金">💵 現金</option>
            <option value="💳 信用卡">💳 信用卡</option>
            <option value="📱 掃碼支付">📱 掃碼支付</option>
            <option value="🌐 網路預付">🌐 網路預付</option>
          </select>
        </div>
        <div class="field" style="justify-content:flex-end">
          <button type="submit" class="primary" style="width:100%">新增這筆花費</button>
        </div>
      </div>
    </form>

    <div class="filter-bar">
      <div class="filter-chips">
        ${['all', 'DAY 1', 'DAY 2', 'DAY 3', 'DAY 4', 'DAY 5', 'DAY 6', '行前'].map((f) => `<button type="button" class="filter-chip ${ledgerFilter === f ? 'active' : ''}" data-filter="${f}">${f === 'all' ? '全部' : f}</button>`).join('')}
      </div>
      <div class="ledger-tools">
        <button type="button" class="btn-mini" id="btn-export-csv">匯出 CSV</button>
        <button type="button" class="btn-mini danger" id="btn-clear-ledger">清空</button>
      </div>
    </div>

    <div class="expense-list" id="expense-list">${expenseListHTML()}</div>
  </div>`;
}

function saveLedger() {
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
  } catch {
    toast('瀏覽器空間不足或無法寫入，建議先匯出 CSV 備份。');
  }
}

function refreshLedgerUI() {
  const listEl = $('#expense-list');
  if (!listEl) return;
  const sumTWD = ledger.reduce((acc, i) => acc + (Number(i.twd) || 0), 0);
  const sumTHB = ledger.reduce((acc, i) => acc + (Number(i.thb) || 0), 0);
  $('#sum-twd').textContent = `NT$ ${sumTWD.toLocaleString()}`;
  $('#sum-thb').textContent = `฿ ${sumTHB.toLocaleString()}`;
  $('#sum-count').textContent = `共 ${ledger.length} 筆紀錄`;
  listEl.innerHTML = expenseListHTML();
}

async function fetchLiveRate(silent = false) {
  const label = $('#rate-label');
  if (label && !silent) label.textContent = '正在更新即時匯率...';
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/THB');
    if (res.ok) {
      const data = await res.json();
      if (data?.rates?.TWD) {
        currentRate = parseFloat(data.rates.TWD);
        rateSourceText = `即時匯率：1 THB ≈ ${currentRate.toFixed(3)} TWD`;
        try { localStorage.setItem(RATE_KEY, String(currentRate)); } catch {}
        if (label) label.textContent = rateSourceText;
        const thbEl = $('#calc-thb');
        const twdEl = $('#calc-twd');
        if (thbEl && twdEl && thbEl.value) {
          twdEl.value = Math.round((parseFloat(thbEl.value) || 0) * currentRate) || '';
        }
        if (!silent) toast('已更新最新泰銖匯率');
        return;
      }
    }
  } catch {}
  if (label) label.textContent = `離線參考匯率：1 THB ≈ ${currentRate.toFixed(3)} TWD`;
  if (!silent) toast('目前無法連線匯率服務，先使用參考匯率');
}

function exportLedgerCSV() {
  if (!ledger.length) {
    toast('目前沒有花費紀錄可匯出');
    return;
  }
  let csv = '\uFEFF天數,類別,項目名稱,輸入幣別,原幣金額,折合泰銖,折合台幣,支付方式,登記時間\n';
  ledger.forEach((i) => {
    csv += `"${i.day}","${i.category}","${String(i.name).replace(/"/g, '""')}","${i.currency}","${i.amount}","${i.thb}","${i.twd}","${i.payment}","${i.time || ''}"\n`;
  });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `泰國家庭旅遊記帳_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('已下載 CSV 記帳明細');
}

function bindToolsEvents() {
  const thbEl = $('#calc-thb');
  const twdEl = $('#calc-twd');
  if (thbEl && twdEl) {
    thbEl.addEventListener('input', () => {
      const v = parseFloat(thbEl.value) || 0;
      twdEl.value = v ? Math.round(v * currentRate) : '';
    });
    twdEl.addEventListener('input', () => {
      const v = parseFloat(twdEl.value) || 0;
      thbEl.value = v ? Math.round(v / currentRate) : '';
    });
  }

  const form = $('#ledger-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const amtInput = $('#exp-amt');
      const amt = parseFloat(amtInput.value);
      if (!amt || amt <= 0) {
        toast('請輸入大於 0 的金額');
        amtInput.focus();
        return;
      }
      const cur = $('#exp-cur').value;
      const thb = cur === 'THB' ? amt : Math.round(amt / currentRate);
      const twd = cur === 'TWD' ? amt : Math.round(amt * currentRate);
      const nameInput = $('#exp-name');
      ledger.unshift({
        id: 'exp_' + Date.now(),
        day: $('#exp-day').value,
        category: $('#exp-cat').value,
        name: nameInput.value.trim() || '日常花費',
        currency: cur,
        amount: amt,
        thb,
        twd,
        payment: $('#exp-pay').value,
        time: new Date().toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      });
      saveLedger();
      refreshLedgerUI();
      nameInput.value = '';
      amtInput.value = '';
      toast('已新增一筆花費紀錄');
    });
  }
}

function render() {
  const hash = location.hash.slice(1);
  const day = T.days.find((d) => d.id === hash);
  const view = day ? 'day' : ['info', 'todo', 'tools'].includes(hash) ? hash : 'overview';
  if (day) lastDay = day.id;

  $('#dates').innerHTML = T.days.map((d) => `<a href="#${d.id}" ${day?.id === d.id ? 'aria-current="page"' : ''}><strong>${d.label}</strong><small>星期${d.weekday}</small></a>`).join('');

  // 桌機左側捷徑高亮
  ['tools', 'info', 'todo'].forEach((v) => {
    const el = $(`#side-${v}-link`);
    if (el) {
      if (view === v) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    }
  });

  $('#daily-link').href = '#' + lastDay;
  document.querySelectorAll('.bottom a').forEach((a) => {
    a.removeAttribute('aria-current');
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page');
  });

  const mainHTML = day ? dayHTML(day) : view === 'info' ? info() : view === 'todo' ? todo() : view === 'tools' ? toolsView() : overview();
  $('#main').innerHTML = mainHTML + `<footer class="footnote"><div class="actions"><button type="button" class="secondary" id="download">下載六天文字備份</button></div></footer>`;

  const selected = day || T.days.find((d) => d.id === lastDay);
  $('#rail').innerHTML = `<div class="panel"><p class="eyebrow">${day ? day.label + ' 住宿' : '住宿資訊'}</p>${hotel(selected.hotel)}</div><div class="panel"><h3>${esc(selected.alert[0])}</h3><p>${esc(selected.alert[1])}</p></div><div class="panel"><h3>旅途小工具</h3><div class="actions"><a class="secondary" href="#tools">換算與記帳</a><a class="secondary" href="#todo">行前待辦</a></div></div>`;

  document.title = (day ? `${day.label} ${day.title}` : view === 'info' ? '航班與住宿' : view === 'todo' ? '行前待辦' : view === 'tools' ? '匯率換算與記帳' : '六日隨身手冊') + '｜一起去泰國';
  window.scrollTo(0, 0);
  if (view === 'tools') bindToolsEvents();
}

function offlineLabel() {
  const el = $('#offline-state');
  if (el) {
    el.textContent = offlineReady
      ? '✓ 本版行程已完成離線快取，沒網路也能閱讀與記帳（地圖導航需連網）'
      : '連網使用中；首次載入後會自動快取，亦可下載文字備份。';
  }
}

function download() {
  const text = [
    '曼谷與芭達雅六日行程',
    T.version,
    ...T.flights.map((f) => `${f.day} ${f.no} ${f.from} → ${f.to} ${f.note}`),
    ...T.days.map((d) => `${d.label} 星期${d.weekday} ${d.title}\n住宿：${d.stay}\n${d.alert.join('｜')}\n必帶：${d.bring.join('、')}\n\n${d.stops.map((s) => `${s.time} ${s.name}\n${s.detail}\n${s.extra.join('\n')}${s.map ? '\n' + s.map : ''}`).join('\n\n')}\n備案：${d.backup}\n調整：${d.fallback}${d.drone ? '\n無人機備案\n' + d.drone.map((r) => r.join(' ')).join('\n') : ''}`),
    ...T.checks.map((g) => g.name + '\n' + g.items.map((i) => '□ ' + i.text).join('\n'))
  ].join('\n\n');
  const u = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = u;
  a.download = '泰國六日旅遊行程_20261130.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

// 頁內圖片燈箱控制
function openLightbox(src, caption) {
  const lb = $('#lightbox');
  const img = $('#lightbox-img');
  const cap = $('#lightbox-cap');
  if (!lb || !img) return;
  img.src = src;
  img.alt = caption || '';
  cap.textContent = caption || '';
  lb.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  const lb = $('#lightbox');
  if (!lb || lb.hidden) return;
  lb.hidden = true;
  document.body.style.overflow = '';
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeLightbox();
});

document.addEventListener('change', (e) => {
  if (!e.target.matches('[data-check]')) return;
  checks[e.target.dataset.check] = e.target.checked;
  try {
    localStorage.setItem(CHECK_KEY, JSON.stringify(checks));
  } catch {
    storageOK = false;
    toast('無法保存勾選紀錄，請自行備份。');
  }
  const p = $('#progress');
  if (p) {
    const all = T.checks.flatMap((g) => g.items);
    p.textContent = `已完成 ${all.filter((i) => checks[i.id]).length}／${all.length} 項`;
  }
});

document.addEventListener('click', async (e) => {
  if (e.target.closest('.skip')) {
    e.preventDefault();
    $('#main').focus();
    $('#main').scrollIntoView();
    return;
  }

  // 燈箱開啟與關閉
  const imgBtn = e.target.closest('[data-lightbox]');
  if (imgBtn) {
    openLightbox(imgBtn.dataset.lightbox, imgBtn.dataset.caption);
    return;
  }
  if (e.target.closest('.lightbox-close') || e.target.id === 'lightbox') {
    closeLightbox();
    return;
  }

  // 全部展開／收合
  const toggleBtn = e.target.closest('#toggle-all');
  if (toggleBtn) {
    const expanded = toggleBtn.dataset.expanded === 'true';
    const next = !expanded;
    document.querySelectorAll('.timeline details.stop-detail').forEach((d) => { d.open = next; });
    toggleBtn.dataset.expanded = String(next);
    toggleBtn.textContent = next ? '全部收合' : '全部展開';
    return;
  }

  // 快捷金額按鈕
  const quickBtn = e.target.closest('[data-quick-thb]');
  if (quickBtn) {
    const v = parseFloat(quickBtn.dataset.quickThb) || 0;
    const thbEl = $('#calc-thb');
    const twdEl = $('#calc-twd');
    if (thbEl && twdEl) {
      thbEl.value = v;
      twdEl.value = Math.round(v * currentRate);
    }
    return;
  }

  // 帶入金額到記帳表
  if (e.target.closest('#btn-fill-ledger')) {
    const thbVal = parseFloat($('#calc-thb')?.value);
    if (!thbVal || thbVal <= 0) {
      toast('請先輸入要帶入的金額');
      return;
    }
    $('#exp-cur').value = 'THB';
    $('#exp-amt').value = thbVal;
    $('#ledger-panel')?.scrollIntoView({ behavior: 'smooth' });
    $('#exp-name')?.focus();
    toast(`已帶入 ฿${thbVal}，填寫項目名稱即可記帳`);
    return;
  }

  if (e.target.closest('#btn-refresh-rate')) {
    fetchLiveRate(false);
    return;
  }

  // 記帳篩選
  const filterBtn = e.target.closest('[data-filter]');
  if (filterBtn) {
    ledgerFilter = filterBtn.dataset.filter;
    document.querySelectorAll('.filter-chip').forEach((c) => c.classList.toggle('active', c === filterBtn));
    refreshLedgerUI();
    return;
  }

  // 刪除單筆記帳
  const delBtn = e.target.closest('[data-del-exp]');
  if (delBtn) {
    if (confirm('確定要刪除這筆花費紀錄嗎？')) {
      ledger = ledger.filter((i) => i.id !== delBtn.dataset.delExp);
      saveLedger();
      refreshLedgerUI();
      toast('已刪除該筆紀錄');
    }
    return;
  }

  if (e.target.closest('#btn-export-csv')) {
    exportLedgerCSV();
    return;
  }

  if (e.target.closest('#btn-clear-ledger')) {
    if (!ledger.length) {
      toast('目前沒有花費紀錄');
      return;
    }
    if (confirm('確定要清空全部記帳紀錄嗎？建議先點「匯出 CSV」備份。')) {
      ledger = [];
      saveLedger();
      refreshLedgerUI();
      toast('已清空全部記帳紀錄');
    }
    return;
  }

  // 複製地點
  const copyBtn = e.target.closest('[data-copy]');
  if (copyBtn) {
    try {
      await navigator.clipboard.writeText(copyBtn.dataset.copy);
      toast('已複製地點名稱');
    } catch {
      toast('此瀏覽器無法複製，請長按地點名稱選取。');
    }
    return;
  }

  if (e.target.closest('#download')) {
    download();
    return;
  }

  if (e.target.closest('#back-top')) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

// 浮動回頂端顯示控制
window.addEventListener('scroll', () => {
  const btn = $('#back-top');
  if (btn) btn.classList.toggle('show', window.scrollY > 350);
}, { passive: true });

window.addEventListener('hashchange', render);

function online() {
  const c = $('#connection');
  if (c) c.textContent = navigator.onLine ? '' : '目前離線';
}
window.addEventListener('online', online);
window.addEventListener('offline', online);

// 依泰國當地日期決定預設頁
const date = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
const today = T.days.find((d) => d.date === date);
if (today) lastDay = today.id;
if (!location.hash) history.replaceState(null, '', '#' + (today ? today.id : 'overview'));

render();
online();
fetchLiveRate(true);

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(async () => {
      const c = await caches.open(CACHE_NAME);
      offlineReady = !!(await c.match(new URL('./data.js', location.href).href));
      offlineLabel();
    })
    .catch(() => offlineLabel());
}
