const T = window.TRAVEL;
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const CACHE_NAME = 'thai-travel-v2-20261203-25';
const CHECK_KEY = 'thai-trip-2026-v2-checks';
const LEDGER_KEY = 'thai-trip-2026-v2-ledger';
const RATE_KEY = 'thai-trip-2026-v2-rate';
const WEATHER_KEY = 'thai-trip-2026-v2-weather';
const WEATHER_CITIES = {
  bkk: { name: '曼谷', full: '曼谷 Bangkok', lat: 13.7563, lon: 100.5018 },
  pty: { name: '芭達雅', full: '芭達雅 Pattaya', lat: 12.9236, lon: 100.8825 }
};

let checks = {};
let ledger = [];
let currentRate = 0.95;
let rateSourceText = '離線參考匯率：1 THB ≈ 0.95 TWD';
let weatherCity = 'bkk';
let weatherCache = {};
let weatherSelectedDate = '';
let storageOK = true;
let lastDay = 'd1';
let ledgerFilter = 'all';
let offlineReady = false;

try {
  const parsedChecks = JSON.parse(localStorage.getItem(CHECK_KEY) || '{}');
  if (parsedChecks && typeof parsedChecks === 'object' && !Array.isArray(parsedChecks)) checks = parsedChecks;
  const parsedLedger = JSON.parse(localStorage.getItem(LEDGER_KEY) || '[]');
  if (Array.isArray(parsedLedger)) ledger = parsedLedger;
  const parsedWeather = JSON.parse(localStorage.getItem(WEATHER_KEY) || '{}');
  if (parsedWeather && typeof parsedWeather === 'object' && !Array.isArray(parsedWeather)) weatherCache = parsedWeather;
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

const HOTEL_FACILITIES = {
  'Centre Point Sukhumvit 10': [
    { ico: '🛺', name: '免費嘟嘟車接駁', desc: '往返素坤逸 10 巷口（約每 10 分一班，約 07:00～深夜；近 BTS Asok／Terminal 21）' },
    { ico: '🏊', name: '高空戶外海水泳池', desc: '可俯瞰曼谷市景，白天或傍晚皆適合戲水放鬆' },
    { ico: '🧖', name: '三溫暖＆蒸氣室', desc: '逛街走累回飯店可免費使用，舒緩雙腿疲勞' },
    { ico: '🏋️', name: '健身房', desc: '每日 06:00～22:00（跑步機、重訓器材齊全）' },
    { ico: '🧳', name: '大廳服務與寄物', desc: '24 小時櫃檯、行李寄放、大廳迎賓咖啡茶飲（依現場供應）' }
  ],
  'Grande Centre Point Pattaya': [
    { ico: '💦', name: 'F 樓高空水上樂園＆泳池', desc: '每日 07:00～20:00（兒童戲水區 08:00～18:00），有滑水道、倒水桶、按摩池與躺椅' },
    { ico: '🌃', name: '32 樓 The Sky 32 景觀餐廳', desc: '早餐 06:00～10:30｜夜景 17:00～24:00；360 度海景（⚠️ 不賣酒但可自帶，勿穿拖鞋或無袖）' },
    { ico: '🏋️', name: 'F 樓 The Fit Club 健身房', desc: '每日 06:00～22:00（須穿運動鞋）' },
    { ico: '🛍️', name: '直通 Terminal 21 商場', desc: '下樓免曬太陽直接逛街、吃平價 Pier 21 美食街' },
    { ico: '🍦', name: '房客專屬迎賓服務', desc: '大廳迎賓飲品／代幣福利（依入住時櫃檯發放為準）' }
  ],
  'Hotel Tranz': [
    { ico: '🚆', name: '零距離雙捷運出口', desc: '步行 30 公尺即達 BTS Phaya Thai 與 ARL 機場快線，12/10 去機場最輕鬆' },
    { ico: '🍽️', name: '3 樓 Moon Terrace 餐廳', desc: '每日供應早餐 07:00～10:00' },
    { ico: '🧳', name: '24 小時櫃檯＆行李寄放', desc: '12/10 早上 08:30 退房免費寄放行李，逛完水門再回來領取' },
    { ico: '🏪', name: '周邊便利機能', desc: '對面即 7-11、鄰近 Let\'s Relax 按摩與人氣咖啡廳（館內無泳池，主打交通無敵）' }
  ]
};

function hotelFacilitiesHTML(hotelName) {
  const list = HOTEL_FACILITIES[hotelName];
  if (!list) return '';
  return `<div class="fac-grid">${list.map((f) => `<div class="fac-item"><span class="fac-ico" aria-hidden="true">${f.ico}</span><div><strong>${esc(f.name)}</strong><p>${esc(f.desc)}</p></div></div>`).join('')}</div>`;
}

function hotel(h, openFacilities = false) {
  const fac = hotelFacilitiesHTML(h.name);
  const facBlock = !fac
    ? ''
    : openFacilities
      ? `<div class="fac-section"><p class="fac-head">🏨 房客可用公設與服務</p>${fac}</div>`
      : `<details class="fac-fold"><summary>🏨 查看本飯店可用公設</summary><div class="fac-fold-body">${fac}</div></details>`;
  return `<h3>${esc(h.name)}</h3><div class="actions"><a class="primary" target="_blank" rel="noopener" href="${esc(h.map)}">${mapIcon} 回飯店導航</a><button type="button" class="secondary" data-copy="${esc(h.name)}">複製店名</button></div>${facBlock}`;
}

function flightHTML() {
  return T.flights.map((f) => `<div class="flight"><div><small>${esc(f.day)}</small><strong>${esc(f.from)}</strong><strong>${esc(f.to)}</strong></div><div><p>${esc(f.no)}</p><small>${esc(f.note)}</small></div></div>`).join('');
}

function isTransit(s) {
  return /^(前往|返回|回飯店|步行前往|ARL|搭|藍旗|包車前往|包車返回|機場快線|分組前往)/.test(s.name) && !/返回飯店休息/.test(s.name);
}

function foodSection() {
  return `<details class="food-section"><summary>美食與店家與地圖，請點入</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="chula-route-map.svg" data-caption="朱拉隆功美食一條街 × BTS 捷運站 位置示意圖"><img src="chula-route-map.svg" alt="朱拉隆功美食一條街與 BTS 捷運站位置示意圖" loading="lazy" width="680" height="430"><span>捷運站 × 6 家美食相對位置圖 · 點擊放大</span></button></div><div class="food-links"><a href="https://maps.app.goo.gl/T4fBWZBAXPmUpZQS9" target="_blank" rel="noopener">① 松松海鮮店<span>開啟地圖</span></a><a href="https://www.google.com/maps/search/?api=1&query=YOLK+Banthat+Thong&hl=zh-TW" target="_blank" rel="noopener">② YOLK 蛋塔<span>開啟地圖</span></a><a href="https://www.google.com/maps/search/?api=1&query=June+Pang+Banthat+Thong&hl=zh-TW" target="_blank" rel="noopener">③ June Pang 泰式烤麵包<span>開啟地圖</span></a><a href="https://maps.app.goo.gl/iTt8kZcTtYDkv8518" target="_blank" rel="noopener">④ Jim Jum 泰式陶鍋<span>開啟地圖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Jeh+O+Chula+Bangkok&hl=zh-TW" target="_blank" rel="noopener">⑤ Jeh O Chula 媽媽麵<span>開啟地圖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Jae+Wan+Banthat+Thong&hl=zh-TW" target="_blank" rel="noopener">⑥ Jae Wan 泰式甜品<span>開啟地圖</span></a></div><div class="food-images"><button type="button" class="food-img-btn" data-lightbox="chula-food-guide.png" data-caption="朱拉隆功美食一條街店家參考圖"><img src="chula-food-guide.png" alt="朱拉隆功美食一條街店家參考圖" loading="lazy" width="505" height="699"><span>美食店家圖 · 放大</span></button><button type="button" class="food-img-btn" data-lightbox="chula-food-map.jpg" data-caption="朱拉隆功美食一條街餐廳位置圖"><img src="chula-food-map.jpg" alt="朱拉隆功美食一條街餐廳位置圖" loading="lazy" width="493" height="814"><span>美食位置圖 · 放大</span></button></div></div></details>`;
}

function pattayaBeachCafeSection() {
  return `<details class="food-section"><summary>🏖️ 北芭達雅海灘＆海景咖啡推薦（步行 8～10 分）</summary><div class="detail-body"><div class="food-links"><a href="https://www.google.com/maps/search/?api=1&query=Fat+Coco+Beach+Club+Pattaya&hl=zh-TW" target="_blank" rel="noopener">🌴 Fat Coco Beach Club<span>海灘路 A-One 前 · 峇里島風</span></a><a href="https://www.google.com/maps/search/?api=1&query=La+Baguette+French+Bakery+North+Pattaya&hl=zh-TW" target="_blank" rel="noopener">🥐 La Baguette 法式咖啡<span>海豚圓環旁 · 走路 5 分</span></a></div><div class="plan-card"><div class="plan-head"><span class="plan-title">散步動線建議</span><span class="pill-meta">這段用走路最剛好</span></div><ul class="bullet-list"><li><strong>北芭達雅海灘</strong>：飯店出來往西過海豚圓環即達（約 600～800m），沙灘人較少、看夕陽很舒服。</li><li><strong>Fat Coco</strong>：就在北芭達雅海灘路邊，泳池＋海風度假感滿分。</li><li><strong>La Baguette</strong>：芭達雅 20 年人氣甜點名店，招牌杏仁可頌、水果塔與室內冷氣。</li></ul></div></div></details>`;
}

function songthaewGuideHTML() {
  return `<div class="rule-grid"><div class="rule-box ok"><p class="rule-title">⬇️ 去程往南（去步行街）</p><ul><li>站在<strong>靠海的 Beach Road（海灘路）</strong>搭車</li><li>車程約 10～15 分（純走路 3.2km 太遠）</li></ul></div><div class="rule-box no"><p class="rule-title">⬆️ 回程往北（回飯店）</p><ul><li>走到平行內側的 <strong>Second Road（二路）</strong>搭車</li><li>海豚圓環／Terminal 21 前按鈴下車</li></ul></div></div><div class="plan-card"><div class="plan-head"><span class="plan-title">🚙 共乘雙條車 5 步驟（10 銖秘訣）</span><span class="pill-meta">10 銖／人 · 24H 有車</span></div><ol class="step-list"><li><span class="step-num">1</span><div><strong>直接招手上車，千萬不要問價錢！</strong>看到深藍色雙條車（車內已有乘客）揮手攔下，直接從車尾上車坐好；問司機價錢會被當成包車喊 150～200 銖。</div></li><li><span class="step-num">2</span><div>上車後開 <strong>Google Maps</strong> 看即時定位，順著單行道往南開。</div></li><li><span class="step-num">3</span><div>快到步行街口（或目的地）時，按車頂／車柱上的<strong>下車鈴</strong>（嗶一聲）。</div></li><li><span class="step-num">4</span><div>等車停妥下車，走到駕駛座旁窗戶給司機<strong>每人 10 泰銖零錢</strong>（事先備好 10／20 銖，別拿大鈔）。</div></li><li><span class="step-num">5</span><div>若想中途吹冷氣吃飯，可在中段 <strong>Central Pattaya 百貨</strong>先下車，逛完再搭下一班。</div></li></ol></div><p class="boat-note"><strong>🕒 雙條車營業時間</strong>：海灘路 ⇄ 二路主循環線<strong>全天 24 小時皆有車</strong>，白天至 23:00 約 <strong>1～3 分鐘一班</strong>，隨招隨有（深夜 02:00 後班次較少）。</p>`;
}

function bigCListSection() {
  const highValue = [
    { id: 'bigc-1', text: '🔥 Poy-Sian 八仙薄荷鼻通（6 入排裝，約 110～130 銖）' },
    { id: 'bigc-2', text: '🔥 興太太阿婆香皂 Madame Heng（約 35～45 銖）' },
    { id: 'bigc-3', text: '🔥 手標泰奶 ChaTraMue（鐵罐茶葉／3 合 1 即溶包）' },
    { id: 'bigc-4', text: '🔥 皇家蜂蜜（牙膏條狀蜂蜜，約 40～45 銖，須託運）' },
    { id: 'bigc-5', text: '🔥 Lobo 泰式調理包（打拋豬／綠咖哩／冬蔭功，約 18～25 銖）' },
    { id: 'bigc-6', text: '🔥 藍象 Blue Elephant 料理包（約 70～90 銖）' },
    { id: 'bigc-7', text: '🔥 Soffell 防蚊液（粉紅玫瑰／橘子味，須託運）' },
    { id: 'bigc-8', text: '🔥 青草藥膏（臥佛牌／金杯牌）' },
    { id: 'bigc-9', text: '🔥 虎標萬金油／酸痛貼布（紅溫感／藍涼感）' },
    { id: 'bigc-10', text: '🔥 金枕頭凍乾榴槤乾／芒果乾' },
    { id: 'bigc-11', text: '🔥 白蘭氏燕窩／蜂王乳飲（玻璃瓶重，須託運或當地喝）' }
  ];
  const snacks = [
    { id: 'bigc-12', text: 'Taro 鱈魚香絲（泰式辣味／原味／燒烤）' },
    { id: 'bigc-13', text: '小老闆海苔（大片烤海苔／脆海苔捲）' },
    { id: 'bigc-14', text: 'Bento 超味魷魚片（橘辣／紅微辣／藍蒜香）' },
    { id: 'bigc-15', text: '大哥花生豆 Koh-Kae（雞汁／椰漿／芥末／咖啡）' },
    { id: 'bigc-16', text: 'Pocky 泰國限定（香蕉巧克力／芒果）' },
    { id: 'bigc-17', text: 'Pretz 泰國限定（打拋豬／冬蔭功）' },
    { id: 'bigc-18', text: '皇家牛乳片（原味／巧克力）' },
    { id: 'bigc-19', text: 'Lay\'s 泰國限定洋芋片（烤海苔／鹹蛋黃／酸辣檸檬）' },
    { id: 'bigc-20', text: '脆烤椰子片' },
    { id: 'bigc-21', text: 'MAMA 酸辣蝦味泡麵（避開含真實肉塊款）' },
    { id: 'bigc-22', text: '雀巢泰式奶茶即溶包' }
  ];
  return `<details class="food-section"><summary>🛒 Big C 22 樣必買可勾選清單＋退稅＆海關提醒</summary><div class="detail-body"><div class="plan-card"><div class="plan-head"><span class="plan-title">🔥 價差超大區（約半價～6 折最值得扛）</span><span class="pill-meta">共 11 樣</span></div>${checklist(highValue)}</div><div class="plan-card"><div class="plan-head"><span class="plan-title">🍪 人氣零食＆泰國限定區</span><span class="pill-meta">共 11 樣</span></div>${checklist(snacks)}</div><p class="boat-note"><strong>⚠️ 退稅＆海關注意事項</strong>：<br>1. <strong>滿 2,000 銖退稅</strong>：同天單筆滿 2,000 銖，結帳後帶收據＋護照到服務台辦 VAT Refund。<br>2. <strong>嚴禁肉類回台</strong>：任何含豬肉、牛肉、肉鬆、肉乾或真實肉塊調理包皆不可帶回台灣。<br>3. <strong>液體須託運</strong>：防蚊液、皇家蜂蜜、燕窩、藥膏瓶裝超過 100ml 請放託運行李。</p></div></details>`;
}

function t21ShopSection() {
  return `<details class="food-section"><summary>🛍️ Terminal 21 各樓層必逛亮點＆按摩位置圖</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="t21-pattaya-food-map.svg" data-caption="芭達雅 Terminal 21 樓層地圖（含 1F 義大利區 Let's Relax 按摩位置）"><img src="t21-pattaya-food-map.svg" alt="芭達雅 Terminal 21 樓層地圖（含 Let's Relax 按摩位置）" loading="lazy" width="680" height="420"><span>Terminal 21 樓層與 1F 按摩位置圖 · 點擊放大</span></button></div><div class="plan-card"><div class="plan-head"><span class="plan-title">各層主題＆必逛品牌</span><span class="pill-meta">飯店直通 · 11:00～22:00</span></div><ul class="bullet-list"><li><strong>G 樓（巴黎）</strong>：Eveandboy 美妝、Boots、Watsons、Lyn 平價包、Uniqlo、迷你艾菲爾鐵塔。</li><li><strong>M 樓（倫敦）</strong>：Nike、Adidas、JD Sports、Skechers、Foodland 超市、紅雙層巴士。</li><li><strong>1F（義大利）</strong>：Yuedpao 泰牌素 T、ChaTraMue 手標泰奶、<strong>Let's Relax Spa（連通飯店通道旁）</strong>、威尼斯造景。</li><li><strong>2F（東京）</strong>：獨立文創小物、日系街景與伴手禮。</li><li><strong>戶外廣場</strong>：1:1 實體大飛機打卡點（每層廁所皆有不同國家主題，超好拍）。</li></ul></div></div></details>`;
}

function lvBookingSection() {
  return `<details class="food-section"><summary>🎫 12/9 LV 免費展覽預約（官網入口＋5 步驟）</summary><div class="detail-body"><div class="plan-card"><div class="plan-head"><span class="plan-title">LV The Place Bangkok（Visionary Journeys）</span><span class="pill-meta">免費・建議前幾天預約</span></div><ol class="step-list"><li><span class="step-num">1</span><div>點下方按鈕開啟 <strong>LV 官方免費預約網站</strong>（每日 10:00～20:00）。</div></li><li><span class="step-num">2</span><div>選日期 <strong>12/9（三）</strong>，建議選 <strong>15:30 或 16:00</strong> 場次。</div></li><li><span class="step-num">3</span><div>人數選 <strong>4 位</strong>。</div></li><li><span class="step-num">4</span><div>填寫英文姓名、<strong>Email（收票用）</strong>與手機（台灣門號選 +886 去開頭 0）。</div></li><li><span class="step-num">5</span><div>送出後到 Email 收 <strong>QR Code 並截圖存相簿</strong>，當天至 Gaysorn Amarin 1 樓掃碼入場。</div></li></ol><div class="actions"><a class="primary" href="https://lv-the-place-bangkok.seetickets.com/timeslot/louis-vuitton-visionary-journeys" target="_blank" rel="noopener">開啟 LV 官方免費預約網站</a></div></div><p class="boat-note"><strong>💡 提醒</strong>：此連結為預約<strong>免費展覽</strong>（不含 Le Café 咖啡廳內用座位）；12 月旺季下午時段容易額滿，建議出發前幾天就先約好最保險。</p></div></details>`;
}

function letsRelaxMapSection() {
  return `<details class="food-section"><summary>🗺️ Let's Relax 位置樓層圖（1F 義大利區・飯店連通道旁）</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="t21-pattaya-food-map.svg" data-caption="Let's Relax Spa 位置圖（Terminal 21 1F 義大利區・連通飯店通道旁）"><img src="t21-pattaya-food-map.svg" alt="Let's Relax Spa 樓層位置圖" loading="lazy" width="680" height="420"><span>1F 義大利區 Let's Relax 位置圖 · 點擊放大</span></button></div></div></details>`;
}

function runwayMarketSection() {
  return `<details class="food-section"><summary>✈️ 飛機夜市攻略＆回程搭雙條車時間（趕 20:00 按摩）</summary><div class="detail-body"><div class="plan-card"><div class="plan-head"><span class="plan-title">怎麼去＆怎麼逛</span><span class="pill-meta">距飯店約 1 km</span></div><ul class="bullet-list"><li><strong>去程（17:30）</strong>：沿芭達雅二路往南步行約 <strong>12～15 分</strong>（或 Grab 5 分約 70～90 銖）。</li><li><strong>逛法</strong>：先繞大飛機拍照，再找中央座位區分頭買小吃分食（逛＋吃約 1 小時剛好）。</li><li><strong>推薦吃什麼</strong>：泰式炒河粉、炭烤肉串／沙嗲、香蕉煎餅（Roti）、芒果糯米飯、水果冰沙（<strong>按摩前吃七分飽最舒服</strong>，火山排骨份量大又辣建議斟酌）。</li></ul></div><div class="plan-card"><div class="plan-head"><span class="plan-title">🚙 回程趕 19:45 Let's Relax 報到</span><span class="pill-meta">門口雙條車 10 銖直達</span></div><ul class="bullet-list"><li><strong>搭雙條車（最推）</strong>：夜市門口就在二路（單行道往北），招手搭車 <strong>3～5 分直達 Terminal 21</strong>（10 銖／人）→ <strong>最晚 19:25 離開夜市</strong>。</li><li><strong>用走路回程</strong>：須 <strong>19:15 準時離開夜市</strong>（步行 15 分＋進商場找店 10 分）。</li><li><strong>消化提醒</strong>：盡量 <strong>18:30～18:45 前吃完主食</strong>，留 1 小時消化再做 135 分鐘按摩。</li></ul></div></div></details>`;
}

function nakluaPhraseSection() {
  return `<details class="food-section"><summary>🗣️ 海鮮市場指指卡（3 步驟圖卡＋泰文大字｜直接指給攤販看）</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="naklua-order-card.svg" data-caption="納庫阿海鮮市場 3 步驟現場溝通小圖卡（點擊放大給老闆看）"><img src="naklua-order-card.svg" alt="納庫阿海鮮市場 3 步驟現場溝通小圖卡" loading="lazy" width="680" height="390"><span>3 步驟買煮溝通小圖卡 · 點擊放大給老闆看</span></button></div><div class="spicy-grid"><div class="spicy-card"><p class="spicy-label">⚖️ 一公斤（1 KG）</p><p class="spicy-th">1 กิโล</p><p class="spicy-pron">唸法：Nueng Kilo</p></div><div class="spicy-card"><p class="spicy-label">⚖️ 半公斤（500g）</p><p class="spicy-th">ครึ่งกิโล</p><p class="spicy-pron">唸法：Khrueng Kilo</p></div><div class="spicy-card warm"><p class="spicy-label">🔥 炭烤（推蝦／花枝）</p><p class="spicy-th">เผา / ย่าง</p><p class="spicy-pron">唸法：Phao / Yang</p></div><div class="spicy-card mild"><p class="spicy-label">♨️ 清蒸（推螃蟹／貝類）</p><p class="spicy-th">นึ่ง</p><p class="spicy-pron">唸法：Nueng</p></div><div class="spicy-card"><p class="spicy-label">🌶️ 不辣 ／ 微辣</p><p class="spicy-th">ไม่เผ็ด / เผ็ดนิดหน่อย</p><p class="spicy-pron">Mai Phet / Phet Nit Noi</p></div><div class="spicy-card"><p class="spicy-label">💵 總共多少錢？</p><p class="spicy-th">ทั้งหมดเท่าไหร่</p><p class="spicy-pron">唸法：Thang Mot Thao Rai</p></div></div><p class="boat-note"><strong>💡 溝通秘訣</strong>：市場攤販只懂簡單單字英文（多用計算機按價錢），直接把這張卡的<strong>泰文大字指給老闆或代煮阿姨看</strong>最快最準！</p></div></details>`;
}

function nakluaSeafoodSection() {
  return `<details class="food-section"><summary>🦞 納庫阿海鮮市場｜買煮 4 步驟＋4 大高 CP 值選擇</summary><div class="detail-body"><div class="food-links"><a href="https://www.google.com/maps/search/?api=1&query=Lan+Pho+Na+Kluea+Market+Pattaya&hl=zh-TW" target="_blank" rel="noopener">① 出口代煮＋海濱公園<span>CP值最高・350～500銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Talay+Lan+Pho+Seafood+Pattaya&hl=zh-TW" target="_blank" rel="noopener">② Talay Lan Pho 餐廳<span>乾淨代煮・450～650銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Moom+Aroi+Naklua+Pattaya&hl=zh-TW" target="_blank" rel="noopener">③ Moom Aroi 海景名店<span>車程3～5分・500～800銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Lan+Pho+Public+Park+Pattaya&hl=zh-TW" target="_blank" rel="noopener">④ 外圍熱炒＆烤串攤<span>炒飯／椰子・80～150銖</span></a></div><div class="plan-card"><div class="plan-head"><span class="plan-title">🛒 現撈＋代客料理 4 步驟</span><span class="pill-meta">4 人約 1,400～2,000 銖</span></div><ol class="step-list"><li><span class="step-num">1</span><div><strong>生鮮區比價挑選</strong>：參考價（每公斤）大頭蝦 250～450、螃蟹 250～500、花枝 150～250、扇貝 60～150 銖；先問 2～3 攤並盯緊磅秤歸零。</div></li><li><span class="step-num">2</span><div><strong>出口旁代客料理</strong>：清蒸／炭烤 <strong>30～50 銖／kg</strong>、熱炒 60～100 銖／道；大頭蝦推炭烤、螃蟹推清蒸，必沾泰式綠辣椒海鮮醬。</div></li><li><span class="step-num">3</span><div><strong>買齊配菜飲料</strong>：順手買炒飯、青木瓜沙拉、現剖椰子水或芒果糯米飯解膩。</div></li><li><span class="step-num">4</span><div><strong>開吃或轉海景餐廳</strong>：在遮蔭桌椅或旁邊海濱公園野餐；若覺得太熱或怕濕滑，直接叫車 3～5 分去 <strong>③ Moom Aroi</strong> 吹海風吃頂級海鮮！</div></li></ol></div><p class="boat-note"><strong>💡 穿著與現金提醒</strong>：生鮮市場地上有融化冰水較濕滑，建議穿<strong>防滑涼鞋或好清洗的鞋（別穿白鞋）</strong>，並備妥 100／500 銖現金小鈔。</p></div></details>`;
}

function walkingStreetHTML() {
  return `<div class="plan-card"><div class="plan-head"><span class="plan-title">🚶 怎麼逛＆逛多久</span><span class="pill-meta">19:00 亮燈 · 逛 40～60 分</span></div><ol class="step-list"><li><span class="step-num">1</span><div><strong>北端大拱門合照</strong>：雙條車下車即達，先拍發光地標入口。</div></li><li><span class="step-num">2</span><div><strong>沿主街漫步（約 500～700m）</strong>：感受霓虹街景、吃點心。</div></li><li><span class="step-num">3</span><div><strong>走到尾端折返</strong>：往右走 3 分接 <strong>Second Rd</strong> 搭往北雙條車回飯店。</div></li></ol></div><div class="plan-card"><div class="plan-head"><span class="plan-title">✨ 步行街裡面有什麼可逛？</span><span class="pill-meta">19:00～02:00 霓虹街</span></div><ul class="bullet-list"><li><strong>✨ 霓虹燈海＆入口大拱門</strong>：滿街巨型發光招牌，芭達雅經典夜景。</li><li><strong>🎸 開放式現場樂團（Live Band）</strong>：Hot Tuna、The Stones House 等臨街現場演唱。</li><li><strong>🍦 趣味路邊點心</strong>：土耳其冰淇淋、現煎香蕉煎餅（Roti）、水果冰沙與烤串。</li><li><strong>🎭 街頭表演＆泰拳擂台</strong>：偶有魔術、雜耍或臨街泰拳表演。</li><li><strong>🌊 靠海餐廳與小店</strong>：海景餐廳、7-11、按摩店與少量紀念品（標準逛吃夜市排在隔天 12/8 飛機夜市）。</li></ul></div>`;
}

function pattayaWalkingMapSection() {
  return `<details class="food-section"><summary>🗺️ 飯店→海灘步行 × 沿途景點 × 雙條車循環地圖，請點入</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="pattaya-walking-map.svg" data-caption="芭達雅飯店到北芭達雅海灘步行、沿途景點與雙條車單行道循環地圖"><img src="pattaya-walking-map.svg" alt="芭達雅飯店到北芭達雅海灘步行、沿途景點與雙條車單行道循環地圖" loading="lazy" width="680" height="470"><span>飯店→海灘步行 × 沿途景點 × 雙條車循環圖 · 點擊放大</span></button></div><div class="food-links"><a href="https://www.google.com/maps/dir/?api=1&origin=Grande+Centre+Point+Pattaya&destination=Pattaya+Beach+North&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">① 飯店 → 北芭達雅海灘<span>步行 6～8 分 (550m)</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Grande+Centre+Point+Pattaya&destination=Fat+Coco+Pattaya&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">② 飯店 → Fat Coco 海景<span>步行 8～10 分</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Pattaya+Beach+North&destination=Central+Pattaya&travelmode=driving&hl=zh-TW" target="_blank" rel="noopener">③ 海灘 → Central 百貨<span>雙條車往南約 5 分</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Pattaya+Beach+North&destination=Walking+Street+Pattaya&travelmode=driving&hl=zh-TW" target="_blank" rel="noopener">④ 海灘 → 步行街大拱門<span>雙條車往南 10～15 分</span></a></div></div></details>`;
}

function pattayaDinnerSection() {
  return `<details class="food-section"><summary>🍽️ 12/7 晚餐 3 家精選推薦（不吃活海鮮・明碼平價泰菜）</summary><div class="detail-body"><div class="food-links"><a href="https://www.google.com/maps/search/?api=1&query=Pattaya+Beer+Garden+Walking+Street&hl=zh-TW" target="_blank" rel="noopener">① Pattaya Beer Garden<span>步行街口海景・200～350銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Ruen+Thai+Restaurant+Pattaya&hl=zh-TW" target="_blank" rel="noopener">② Ruen Thai 傳統泰屋<span>木造泰菜表演・350～500銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Central+Pattaya&hl=zh-TW" target="_blank" rel="noopener">③ Central Pattaya 百貨<span>冷氣美食／餐廳・150～400銖</span></a></div><div class="plan-card"><div class="plan-head"><span class="plan-title">3 家特色與必點對照</span><span class="pill-meta">活海鮮留給 12/8 海鮮市場</span></div><ul class="bullet-list"><li><strong>① Pattaya Beer Garden（步行街口正旁）</strong>：海景第一排、<strong>免服務費免稅金</strong>；必點<strong>泰式炒河粉、綠咖哩、打拋豬、水果冰沙</strong>（單道約 90～180 銖）。</li><li><strong>② Ruen Thai（近 Central Pattaya）</strong>：傳統木造泰屋＋現場泰式舞蹈，氣氛溫馨、經典泰菜合菜適合全家聚餐。</li><li><strong>③ Central Pattaya 百貨（海灘路中段）</strong>：冷氣強、100% 明碼標價（B1 美食街或樓上餐廳），吃飽搭 5 分雙條車去步行街。</li></ul></div></div></details>`;
}

function t21FoodSection() {
  return `<details class="food-section"><summary>🍽️ Terminal 21 必吃 6 家＋Pier 21 攻略與樓層圖，請點入</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="t21-pattaya-food-map.svg" data-caption="芭達雅 Terminal 21 樓層美食地圖（飯店直通）"><img src="t21-pattaya-food-map.svg" alt="芭達雅 Terminal 21 樓層美食地圖" loading="lazy" width="680" height="420"><span>Terminal 21 樓層美食地圖 · 點擊放大</span></button></div><div class="food-links"><a href="https://www.google.com/maps/search/?api=1&query=Pier+21+Terminal+21+Pattaya&hl=zh-TW" target="_blank" rel="noopener">① Pier 21 美食街<span>3F · 60～120銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Savoey+Terminal+21+Pattaya&hl=zh-TW" target="_blank" rel="noopener">② Savoey 上味泰餐館<span>3F · 400～600銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Kub+Kao+Kub+Pla+Terminal+21+Pattaya&hl=zh-TW" target="_blank" rel="noopener">③ Kub Kao' Kub Pla<span>3F · 350～500銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=Laem+Charoen+Seafood+Terminal+21+Pattaya&hl=zh-TW" target="_blank" rel="noopener">④ Laem Charoen 光海鮮<span>3F · 400～600銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=MK+Restaurant+Terminal+21+Pattaya&hl=zh-TW" target="_blank" rel="noopener">⑤ MK 泰式火鍋<span>3F · 300～450銖</span></a><a href="https://www.google.com/maps/search/?api=1&query=After+You+Terminal+21+Pattaya&hl=zh-TW" target="_blank" rel="noopener">⑥ After You 刨冰<span>G/1F · 180～280銖</span></a></div><div class="plan-card"><div class="plan-head"><span class="plan-title">🏆 Pier 21 美食街 必吃 6 大推薦</span><span class="pill-meta">3F 舊金山 · 35～80 銖</span></div><ul class="bullet-list"><li><strong>🥭 芒果糯米飯</strong>（50～65 銖）：每桌必點，比夜市便宜一半。</li><li><strong>🦆 燒鴨飯／脆皮燒肉飯</strong>（45～60 銖）：皮脆肉嫩、完全不辣。</li><li><strong>🍜 泰式炒河粉／蚵仔煎</strong>（45～65 銖）：現點大火快炒。</li><li><strong>🍖 豬腳飯／泰式船麵</strong>（40～55 銖）：滷到軟爛、很合台灣口味。</li><li><strong>🥗 青木瓜沙拉＋炭烤雞腿</strong>（45～65 銖）：怕辣記得說 Mai Phet。</li><li><strong>🥤 現打水果冰沙／椰子冰</strong>（30～45 銖）：西瓜、芒果冰沙超消暑。</li></ul></div><div class="plan-card"><div class="plan-head"><span class="plan-title">💳 Pier 21 點餐 4 步驟</span><span class="pill-meta">免押金・餘額全退</span></div><ol class="step-list"><li><span class="step-num">1</span><div><strong>先佔位</strong>：12:00～13:00 人較多，先留 1 人找好位子。</div></li><li><span class="step-num">2</span><div><strong>櫃檯儲值</strong>：入口 <strong>Cash Card</strong> 櫃檯用現金儲值（4 人先存 <strong>400～500 銖</strong>）。</div></li><li><span class="step-num">3</span><div><strong>看圖逼卡</strong>：攤位不收現金，指圖點餐直接刷卡取餐。</div></li><li><span class="step-num">4</span><div><strong>退回餘額</strong>：吃完把卡交回櫃檯，<strong>沒花完 100% 退還現金</strong>（限當日）。</div></li></ol></div></div></details>`;
}

function massageGentleCardSection() {
  return `<details class="food-section"><summary>💆 怕痛按摩挑選指南（溫和 6 招）＋泰文／英文指指卡</summary><div class="detail-body"><div class="plan-card"><div class="plan-head"><span class="plan-title">✅ 怕痛首選 6 種溫和按摩（不折身體）</span><span class="pill-meta">避開 Traditional Thai</span></div><ul class="bullet-list"><li><strong>腳底＋小腿按摩（Foot Massage）</strong>：坐沙發躺椅、免脫衣不折身，平價約 250～350 銖/時，逛街完最推。</li><li><strong>精油芳療按摩（Aroma / Oil Massage）</strong>：抹精油長推滑壓、力道最溫柔幾乎不痛（約 400～600 銖/時）。</li><li><strong>頭肩頸背按摩（Back, Neck &amp; Shoulder）</strong>：專攻肩頸僵硬、不拉筋折四肢（約 250～350 銖/時）。</li><li><strong>泰式熱草藥球（Herbal Compress）</strong>：蒸熱香草球溫熱輕壓，暖呼呼超放鬆（約 450～700 銖）。</li><li><strong>熱石按摩（Hot Stone Massage）</strong>：溫熱光滑熱石配精油滑推（連鎖店約 800～1,200 銖）。</li><li><strong>蘆薈曬後舒緩（Aloe Vera Massage）</strong>：冰涼蘆薈凝膠輕推，<strong>芭達雅曬後</strong>最舒服（約 400～600 銖）。</li></ul></div><div class="spicy-grid"><div class="spicy-card mild"><p class="spicy-label">🟢 輕一點／小力一點</p><p class="spicy-th">เบาๆ หน่อย</p><p class="spicy-en">Softer, please.</p><p class="spicy-pron">唸法：Bao Bao Noi</p></div><div class="spicy-card warm"><p class="spicy-label">🔴 會痛！太大力了</p><p class="spicy-th">เจ็บ</p><p class="spicy-en">It hurts / Too strong.</p><p class="spicy-pron">唸法：Jep</p></div><div class="spicy-card"><p class="spicy-label">🙅 不要折身體／不拉筋</p><p class="spicy-th">ไม่ดัดตัว</p><p class="spicy-en">No stretching, please.</p><p class="spicy-pron">唸法：Mai Dat Tua</p></div><div class="spicy-card mild"><p class="spicy-label">👍 這個力道剛剛好</p><p class="spicy-th">พอดี</p><p class="spicy-en">Good / Just right.</p><p class="spicy-pron">唸法：Pho Di</p></div></div><p class="boat-note"><strong>💡 現場使用方式</strong>：按到一半覺得太大力千萬別忍，直接把上面<strong>泰文大字指給師傅看</strong>或唸 <strong>Bao Bao Noi</strong>，師傅會立刻放輕！</p></div></details>`;
}

function sukhumvitMassageSection() {
  return `<details class="food-section"><summary>💆 12/5・12/6 旅館周遭按摩步行地圖＆一鍵導航（4 間實測核對）</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="massage-sukhumvit10-map.svg" data-caption="12/5・12/6 Centre Point Sukhumvit 10 周遭按摩店步行距離地圖"><img src="massage-sukhumvit10-map.svg" alt="Centre Point Sukhumvit 10 周遭按摩店步行距離地圖" loading="lazy" width="680" height="420"><span>Sukhumvit 10 巷按摩步行地圖 · 點擊放大</span></button></div><div class="food-links"><a href="https://www.google.com/maps/dir/?api=1&origin=Centre+Point+Hotel+Sukhumvit+10&destination=Health+Land+Asok+55%2F5+Sukhumvit+21+Bangkok&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">① Health Land Asok<span>步行10-12分(850m)·2h約650銖</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Centre+Point+Hotel+Sukhumvit+10&destination=Nature+Thai+Massage+Sukhumvit+11+Bangkok&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">② Nature Thai (Soi 11)<span>步行5-6分(400m)·約550銖</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Centre+Point+Hotel+Sukhumvit+10&destination=Lek+Massage+BTS+Asok+390+Sukhumvit+Bangkok&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">③ Lek Massage Asok<span>步行6分(450m)·開到24:00</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Centre+Point+Hotel+Sukhumvit+10&destination=Metamorphosis+21+Sukhumvit+Soi+6+Bangkok&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">④ Metamorphosis (Soi 6)<span>步行7-8分(550m)·約300銖</span></a></div><div class="plan-card"><div class="plan-head"><span class="plan-title">💡 從 Centre Point Sukhumvit 10 出發（已核實地址）</span><span class="pill-meta">先搭免費嘟嘟車到巷口</span></div><ul class="bullet-list"><li><strong>① Health Land Asok</strong>（55/5 Sukhumvit 21 Rd）：巷口步行 <strong>10～12 分（850m）</strong>，09:00～23:00，2 小時約 650～700 銖，獨棟連鎖 CP 值最高。</li><li><strong>② Nature Thai Massage（Soi 11 分店）</strong>（171 Soi Sukhumvit 11）：步行 <strong>5～6 分（400m）</strong>，開到 23:00，約 550～590 銖/時，環境乾淨溫馨。</li><li><strong>③ Lek Massage（BTS Asok 站旁）</strong>（390/4-5 Sukhumvit Rd）：往東步行 <strong>6 分（450m）</strong>，<strong>10:00～24:00</strong>，腳底／泰式約 500～550 銖，評價極穩。</li><li><strong>④ Metamorphosis（Soi 6）</strong>（21 Soi Sukhumvit 6, Dynasty Grand Inn）：往西步行 <strong>7～8 分（550m）</strong>，09:00～22:30，平價約 <strong>300 銖/時</strong>，獨立包廂可沖澡。</li></ul></div></div></details>`;
}

function pattayaMassageSection() {
  return `<details class="food-section"><summary>💆 12/7・12/8 芭達雅飯店周遭按摩步行地圖＆一鍵導航（已核實）</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="massage-pattaya-map.svg" data-caption="12/7・12/8 Grande Centre Point Pattaya 周遭按摩店步行距離地圖"><img src="massage-pattaya-map.svg" alt="Grande Centre Point Pattaya 周遭按摩店步行距離地圖" loading="lazy" width="680" height="420"><span>芭達雅飯店按摩步行地圖 · 點擊放大</span></button></div><div class="food-links"><a href="https://www.google.com/maps/dir/?api=1&origin=Grande+Centre+Point+Pattaya&destination=Let%27s+Relax+Spa+Terminal+21+Pattaya&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">① Let's Relax (T21 1F)<span>館內1分(50m)·12/8已預約</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Grande+Centre+Point+Pattaya&destination=Let%27s+Relax+Onsen+and+Spa+Pattaya&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">② Let's Relax Onsen<span>步行3分(220m)·溫泉Spa</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Grande+Centre+Point+Pattaya&destination=Makkha+Health+and+Spa+Again+Pattaya&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">③ Makkha Spa (Again館)<span>T21對面2-3分(150m)</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Grande+Centre+Point+Pattaya&destination=Health+Land+159%2F555+North+Pattaya+Rd&travelmode=driving&hl=zh-TW" target="_blank" rel="noopener">④ Health Land 北芭達雅<span>建議搭車5分(1.8km)·2h650銖</span></a></div><div class="plan-card"><div class="plan-head"><span class="plan-title">💡 Grande Centre Point Pattaya 周邊按摩（已核實距離）</span><span class="pill-meta">12/8 20:00 已預約 ①</span></div><ul class="bullet-list"><li><strong>① Let's Relax Spa（Terminal 21 1 樓）</strong>：<strong>館內直通 1 分（50m）</strong>，12/8 20:00 已預約，19:45 前報到。</li><li><strong>② Let's Relax Onsen（Space 館）</strong>：相鄰步行 <strong>3 分（220m）</strong>，日式溫泉泡湯＋質感 Spa。</li><li><strong>③ Makkha Health &amp; Spa（Again Pattaya 館）</strong>：就在 <strong>Terminal 21 正對面步行 2～3 分（150m）</strong>，洞穴風精品 Spa 附芒果糯米飯。</li><li><strong>④ Health Land 北芭達雅館</strong>（159/555 North Pattaya Rd）：距飯店約 <strong>1.8km</strong>，純走較遠（約 22 分），<strong>建議搭雙條車或叫車 5 分</strong>，2 小時約 650 銖超值；找平價街邊按摩（250～350 銖/時）可往北走 Soi Naklua（5～8 分）。</li></ul></div></div></details>`;
}

function hotelTranzMassageSection() {
  return `<details class="food-section"><summary>💆 12/9・12/10 旅館周遭按摩步行地圖＆一鍵導航（平價 3 間＋同棟 1 間）</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="massage-hoteltranz-map.svg" data-caption="12/9・12/10 Hotel Tranz 周遭按摩店步行距離地圖"><img src="massage-hoteltranz-map.svg" alt="Hotel Tranz 周遭按摩店步行距離地圖" loading="lazy" width="680" height="420"><span>Hotel Tranz 周遭按摩步行地圖 · 點擊放大</span></button></div><div class="food-links"><a href="https://www.google.com/maps/dir/?api=1&origin=Hotel+Tranz+Bangkok&destination=Let%27s+Relax+Spa+Phaya+Thai&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">① Let's Relax (同棟)<span>步行0分(0m)·10:00-24:00</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Hotel+Tranz+Bangkok&destination=Nikko+Thai+Massage+3%2F1+Rang+Nam+Alley+Bangkok&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">② Nikko / No.1 Rangnam<span>步行10分(750m)·09:00開·300銖</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Hotel+Tranz+Bangkok&destination=Natural+Touch+Massage+L+Building+Ratchathewi+Bangkok&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">③ Natural Touch (L棟)<span>步行8分(650m)·11:00開·350銖</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Hotel+Tranz+Bangkok&destination=Arunda+Oriental+Massage+14+Soi+Phetchaburi+15+Bangkok&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">④ Arunda Oriental<span>步行12分(900m)·10:00開·250銖</span></a></div><div class="plan-card"><div class="plan-head"><span class="plan-title">💡 Hotel Tranz 周邊按摩（已核實門牌與營業時間）</span><span class="pill-meta">12/9 晚上＆12/10 早上共用</span></div><ul class="bullet-list"><li><strong>① Let's Relax Spa（同棟 1～4 樓）</strong>：<strong>步行 0 分（0m）</strong>，<strong>10:00～24:00</strong>，約 600～750 銖/時（可問飯店櫃檯房客 9 折）。</li><li><strong>② Nikko / Thai Massage No.1 @ Rangnam</strong>（3/1 Rang Nam Alley）：往北步行 <strong>10 分（750m）</strong>，<strong>09:00～24:00</strong>（12/10 早上 9 點就能按！），平價約 <strong>300 銖/時</strong>。</li><li><strong>③ Natural Touch Massage（@ L Building）</strong>（BTS Ratchathewi 1 號口）：往南步行 <strong>8 分（650m）</strong>，<strong>11:00～23:00</strong>（適合 12/9 晚上），約 350～400 銖/時。</li><li><strong>④ Arunda Oriental Massage</strong>（14 Soi Phetchaburi 15）：往東南步行 <strong>12 分（900m）</strong>，<strong>10:00～01:00</strong>（開到半夜 1 點！），平價約 <strong>250～300 銖/時</strong>，12/10 早上按完順路往水門會合。</li></ul></div></div></details>`;
}

function siamDualRouteSection() {
  return `<details class="food-section" open><summary>🔀 12/9 雙路線規劃（路線 1 無人機 vs 路線 2 好好逛商圈）</summary><div class="detail-body"><div class="table-scroll"><table class="route-compare dual-route-table"><thead><tr><th>時段</th><th>路線 1｜有無人機去看無人機</th><th>路線 2｜把暹羅商圈好好逛完</th></tr></thead><tbody><tr><td><strong>15:30～16:00</strong></td><td data-label="✨ 路線 1（無人機）">奇隆站 → 四面佛／LV 展覽（擇一）</td><td data-label="🛍️ 路線 2（暹羅商圈）">奇隆站 → 四面佛 → LV 展覽（須預約）</td></tr><tr><td><strong>16:00～17:00</strong></td><td data-label="✨ 路線 1（無人機）">CentralWorld 吃晚午餐＋拍聖誕造景</td><td data-label="🛍️ 路線 2（暹羅商圈）">CentralWorld 用餐、逛街、看象神／愛神</td></tr><tr><td><strong>17:00～17:45</strong></td><td data-label="✨ 路線 1（無人機）">17:00 看飄雪 → <strong>17:40 前提早離開出發</strong></td><td data-label="🛍️ 路線 2（暹羅商圈）">17:00 看聖誕飄雪點燈 → 走空橋往 Siam</td></tr><tr><td><strong>17:45～19:00</strong></td><td data-label="✨ 路線 1（無人機）">BTS 轉 MRT 到 Sanam Chai → 那伽拉披隆公園河岸</td><td data-label="🛍️ 路線 2（暹羅商圈）">Siam Paragon → Siam Center → Siam Discovery</td></tr><tr><td><strong>19:00～19:50</strong></td><td data-label="✨ 路線 1（無人機）">免費正面河岸卡位＋賞河岸光雕</td><td data-label="🛍️ 路線 2（暹羅商圈）">BACC 美術館（到 20:00）或 Siam Square 街區</td></tr><tr><td><strong>19:50～20:30</strong></td><td data-label="✨ 路線 1（無人機）"><strong>19:50 鄭王廟無人機燈光秀</strong></td><td data-label="🛍️ 路線 2（暹羅商圈）">Siam 商圈晚餐＋拍各大百貨聖誕樹</td></tr><tr><td><strong>20:30 以後</strong></td><td data-label="✨ 路線 1（無人機）">散場搭 MRT 轉 BTS 回飯店（估 60～90 分）</td><td data-label="🛍️ 路線 2（暹羅商圈）">BTS Siam 往北 2 站直達 Phaya Thai 回飯店</td></tr></tbody></table></div><div class="plan-card"><div class="plan-head"><span class="plan-title">✨ 路線 1｜無人機免費正面觀賞動線</span><span class="pill-meta">17:40 分流出發</span></div><ul class="bullet-list"><li><strong>搭車</strong>：BTS Siam（往 Bang Wa 2 站）→ Sala Daeng 轉 MRT Si Lom（往 Lak Song 5 站）→ <strong>Sanam Chai 1 號出口</strong>。</li><li><strong>免費觀賞點（步行 8～10 分）</strong>：出 1 號口經<strong>暹羅博物館（Museum Siam）</strong>直走到<strong>那伽拉披隆公園（Nagaraphirom Park）</strong>／<strong>Tha Tien 碼頭</strong>河岸，免過河、正對鄭王廟無遮蔽。</li></ul><div class="food-links"><a href="https://www.google.com/maps/dir/?api=1&origin=Siam+BTS+Station+Bangkok&destination=Sanam+Chai+MRT+Station+Bangkok&travelmode=transit&hl=zh-TW" target="_blank" rel="noopener">① BTS Siam → Sanam Chai<span>搭車轉乘導航</span></a><a href="https://www.google.com/maps/dir/?api=1&origin=Sanam+Chai+MRT+Station+Exit+1+Bangkok&destination=Nagaraphirom+Park+Bangkok&travelmode=walking&hl=zh-TW" target="_blank" rel="noopener">② 1 號口 → 那伽拉披隆公園<span>步行 8～10 分·無遮蔽</span></a></div></div><div class="plan-card"><div class="plan-head"><span class="plan-title">🛍️ 路線 2｜留在暹羅商圈好好逛</span><span class="pill-meta">全程空橋不塞車</span></div><ul class="bullet-list"><li><strong>聖誕限定</strong>：CentralWorld 戶外廣場迪士尼／皮克斯聖誕燈海，<strong>每日 17:00～20:00 有限定人造飄雪</strong>；Siam Paragon／Center 亦有精品聖誕樹。</li><li><strong>回程超快</strong>：逛完直接從 BTS Siam 往 Khu Khot 搭 <strong>2 站</strong>即達 Phaya Thai，步行回 Hotel Tranz 整理隔天行李最輕鬆。</li></ul></div></div></details>`;
}

function siamMapAndSpotsSection() {
  return `<details class="food-section"><summary>🗺️ 暹羅商圈全景點地圖（核心＋備用）＆一鍵導航，請點入</summary><div class="detail-body"><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="siam-route-map.svg" data-caption="12/9 暹羅商圈（東 → 西）空中步道全景點與雙路線地圖"><img src="siam-route-map.svg" alt="暹羅商圈由東往西空中步道全景點與雙路線地圖" loading="lazy" width="680" height="480"><span>暹羅商圈實景位置 × ①→⑥順路動線圖 · 點擊放大</span></button></div><div class="food-links"><a href="https://www.google.com/maps/search/?api=1&query=LV+The+Place+Bangkok+Gaysorn+Amarin&hl=zh-TW" target="_blank" rel="noopener">① LV 展覽館<span>免費須預約·到20:00</span></a><a href="https://www.google.com/maps/search/?api=1&query=Erawan+Shrine+Bangkok&hl=zh-TW" target="_blank" rel="noopener">② 四面佛<span>奇隆路口·免票</span></a><a href="https://www.google.com/maps/search/?api=1&query=CentralWorld+Bangkok&hl=zh-TW" target="_blank" rel="noopener">③ CentralWorld<span>用餐·17:00飄雪</span></a><a href="https://www.google.com/maps/search/?api=1&query=Siam+Paragon&hl=zh-TW" target="_blank" rel="noopener">④ Siam Paragon<span>百麗宮·聖誕樹</span></a><a href="https://www.google.com/maps/search/?api=1&query=Siam+Discovery&hl=zh-TW" target="_blank" rel="noopener">⑤ Center/Discovery<span>設計連通百貨</span></a><a href="https://www.google.com/maps/search/?api=1&query=Bangkok+Art+and+Culture+Centre&hl=zh-TW" target="_blank" rel="noopener">⑥ BACC 美術館<span>免費·到20:00</span></a><a class="backup-spot" href="https://www.google.com/maps/search/?api=1&query=Siam+Square+Bangkok&hl=zh-TW" target="_blank" rel="noopener">備｜Siam Square<span>潮流步行街</span></a><a class="backup-spot" href="https://www.google.com/maps/search/?api=1&query=MBK+Center+Bangkok&hl=zh-TW" target="_blank" rel="noopener">備｜MBK Center<span>平價伴手禮</span></a><a class="backup-spot" href="https://www.google.com/maps/search/?api=1&query=Central+Embassy+Bangkok&hl=zh-TW" target="_blank" rel="noopener">備｜Central Embassy<span>貴婦百貨·書店</span></a><a class="backup-spot" href="https://www.google.com/maps/search/?api=1&query=Big+C+Supercenter+Ratchadamri&hl=zh-TW" target="_blank" rel="noopener">備｜Big C 拉差丹利<span>採買補貨·對面</span></a></div><div class="plan-card"><div class="plan-head"><span class="plan-title">✅ 核心順路景點（東 → 西不走回頭路）</span><span class="pill-meta">全程空中步道</span></div><ul class="bullet-list"><li><strong>① LV The Place Bangkok（Gaysorn Amarin）</strong>：奇隆站空橋直達，Visionary Journeys 展覽<strong>免費但建議官網預約</strong>（10:00～20:00）。</li><li><strong>② 四面佛（Erawan Shrine）</strong>：奇隆路口轉角，參拜約 15～20 分鐘。</li><li><strong>③ CentralWorld</strong>：巨型商場、象神／愛神廣場，17:00～20:00 戶外聖誕飄雪與巨型聖誕樹。</li><li><strong>④ Siam Paragon → ⑤ Siam Center → Siam Discovery</strong>：空橋與室內天橋一路往西連通，好逛免曬太陽。</li><li><strong>⑥ BACC 曼谷藝術文化中心</strong>：免費當代美術館與文創小店，12/9 週三開到 <strong>20:00</strong>。</li></ul></div><div class="plan-card"><div class="plan-head"><span class="plan-title">📌 備用景點（時間多／有興趣再插入）</span><span class="pill-meta">依體力彈性取捨</span></div><ul class="bullet-list"><li><strong>Siam Square 街區</strong>：Paragon 正對面潮流步行街、泰國設計師品牌與美妝小店。</li><li><strong>MBK Center</strong>：BACC 對面空橋直達，平價伴手禮與 3C 商場（開到 22:00）。</li><li><strong>Central Embassy（貴婦百貨）</strong>：奇隆東側空橋可達，內有絕美 Open House 書店與聖誕光廊。</li><li><strong>Big C 拉差丹利／Gaysorn Village</strong>：就在 CentralWorld 對面與奇隆路口空橋範圍內，若需補買伴手禮再順去。</li></ul></div></div></details>`;
}

function chatuchakSection() {
  return `<details class="food-section"><summary>🗺️ 恰圖恰 2～3 小時精華動線與方向圖，請點入</summary><div class="detail-body"><p><strong>① 進場（MRT 甘帕安碧站 Kamphaeng Phet，BL12・2 號出口）</strong><br>一出來正對 <strong>Section 2</strong>，全程靠<strong>東側（靠 Phahon Yothin 大馬路那一側）</strong>順向往北逛最省體力。</p><p><strong>主力精華區：Section 2 → 3 → 4</strong><br>集中泰國設計師服飾、編織包、香氛精油、文創小物與椰子冰（10:00 後開最齊）；有餘力可往內切進 <strong>Section 7・8</strong>（藝術家飾），西側寵物／園藝／二手家具區可略過。太熱可躲進西側 <strong>Mixt Chatuchak</strong> 吹冷氣；分頭逛可約在<strong>鐘樓</strong>或 <strong>Gate 3</strong> 集合。</p><p><strong>📍 現場防迷路 4 標示</strong><br>① 抬頭看<strong>綠底白字掛牌</strong>：數字順著 <strong>SECTION 2 → 3 → 4</strong> 往大跳就走對方向（看到 1/26/27 是往南反方向）。<br>② 柱子看 <strong>Soi 巷號</strong>：走散或想回頭買，拍下 <strong>SECTION＋Soi 牌</strong> 傳 LINE 最快會合。<br>③ 轉暈就往<strong>寬敞看得到天空的大走道</strong>走 30 秒，抬頭即見中央最高<strong>鐘樓</strong>。<br>④ 看到 <strong>GATE 3 門牌＋綠色 KBank 亭</strong> 就代表到出口，點上方 <strong>往 BTS Mo Chit 站</strong> 按鈕跟著走 5 分即達！</p><p><strong>② 離開 → ③ 去 Lay Lao 吃午餐</strong><br>逛到 <strong>12:15～12:25 左右</strong>，剛好從東北角 <strong>Gate 3（3 號門）</strong>出來，步行約 5 分鐘就是 <strong>BTS Mo Chit 站（N8）</strong>，搭往 <strong>Kheha</strong> 方向只要 <strong>2 站</strong>（約 5 分鐘）到 <strong>BTS Ari 站（N5）</strong>，走 3 號出口進 Soi Ari 約 5 分鐘即達（若訂 Silom 分店則搭旁側 MRT Chatuchak Park，BL13）。</p><div class="food-images single"><button type="button" class="food-img-btn" data-lightbox="chatuchak-route-map.svg" data-caption="恰圖恰 2～3 小時精華動線與方向圖（MRT 進 → BTS 出往 Lay Lao）"><img src="chatuchak-route-map.svg" alt="恰圖恰 2～3 小時精華動線與方向圖" loading="lazy" width="680" height="370"><span>恰圖恰精華方向圖 · 點擊放大</span></button></div></div></details>`;
}

function exchangeDepositSection() {
  return `<details class="food-section"><summary>💱 B1 換匯、兔子卡規則＆飯店押金提醒</summary><div class="detail-body"><div class="plan-card"><div class="plan-head"><span class="plan-title">換匯、刷卡與現金準備</span><span class="pill-meta">B1 機場快線旁</span></div><ul class="bullet-list"><li><strong>推薦櫃檯</strong>：<strong>SuperRich（橘標）</strong>、<strong>Happy Rich</strong> 都在 B1 機場快線旁，換匯須出示<strong>實體護照</strong>，台幣鈔票需乾淨平整。</li><li><strong>順手換 100 銖小鈔</strong>：路邊攤、美食街與藍旗船大多收現金，1,000 銖大鈔常找不開。</li><li><strong>交通卡規則</strong>：<strong>兔子卡</strong>僅限刷 BTS（與商場消費）；<strong>ARL 機場快線</strong>與 <strong>MRT 藍線</strong>可刷 Visa／Mastercard 實體感應卡（一人一張）或買代幣；<strong>藍旗觀光船</strong>碼頭現金買票（30 銖）。</li><li><strong>預留飯店入住押金</strong>：曼谷中高階飯店（含 Centre Point Sukhumvit 10）Check-in 通常會收押金（常見每房 <strong>1,000～2,000 銖現金</strong>，或刷信用卡預授權），退房無額外消費即全額退還。</li></ul></div></div></details>`;
}

function spicyCardSection() {
  return `<details class="food-section"><summary>🌶️ 點餐辣度卡（泰文＋英文｜可直接給店員看）</summary><div class="detail-body"><div class="spicy-grid"><div class="spicy-card mild"><p class="spicy-label">🟢 不辣</p><p class="spicy-th">ไม่เผ็ด</p><p class="spicy-en">Not spicy, please.</p><p class="spicy-pron">唸法：Mai Phet</p></div><div class="spicy-card warm"><p class="spicy-label">🟠 微辣（一點點辣）</p><p class="spicy-th">เผ็ดนิดหน่อย</p><p class="spicy-en">A little spicy, please.</p><p class="spicy-pron">唸法：Phet Nit Noi</p></div><div class="spicy-card"><p class="spicy-label">🌿 不要香菜</p><p class="spicy-th">ไม่ใส่ผักชี</p><p class="spicy-en">No coriander, please.</p><p class="spicy-pron">唸法：Mai Sai Phak Chi</p></div><div class="spicy-card"><p class="spicy-label">🧾 買單結帳</p><p class="spicy-th">เก็บเงินด้วย</p><p class="spicy-en">Check bill, please.</p><p class="spicy-pron">唸法：Kep Ngoen Duai</p></div></div><p class="boat-note"><strong>💡 使用方式</strong>：點餐時可直接唸英文，或直接把泰文大字指給店員看，最不容易聽錯辣度！</p></div></details>`;
}

function tuktukPhraseSection() {
  return `<details class="food-section"><summary>🛺 飯店嘟嘟車｜英文小抄（叫車／一鍵複製）</summary><div class="detail-body"><div class="phrase-card"><p class="phrase-tag">① 入住時先問櫃檯</p><p class="phrase-en">How do we call the tuk-tuk to pick us up? What time is the last one?</p><p class="phrase-zh">請問怎麼叫嘟嘟車來接？最後一班是幾點？</p></div><div class="phrase-card"><p class="phrase-tag">② 從飯店大廳搭去巷口</p><p class="phrase-en">Excuse me, can we take the tuk-tuk? Four people.</p><p class="phrase-zh">不好意思，我們要搭嘟嘟車，四個人。</p></div><div class="phrase-card highlight"><p class="phrase-tag">③ 在 10 巷口叫車來接（電話／傳 LINE）</p><p class="phrase-en">Hi, please send the tuk-tuk to Sukhumvit Soi 10 entrance. Four people, room [房號]. Thank you!</p><p class="phrase-zh">哈囉，請派嘟嘟車到素坤逸 10 巷口接我們，四個人，房號 [XXX]，謝謝！</p><p class="phrase-short"><strong>簡短口說版</strong>：Pick up at Soi 10 entrance, please. Four people.</p><div class="actions"><button type="button" class="secondary" data-copy="Hi, please send the tuk-tuk to Sukhumvit Soi 10 entrance. Four people, room [房號]. Thank you!">複製叫車英文</button></div></div><p class="boat-note"><strong>💡 小秘訣</strong>：入住時順便問櫃檯有沒有 <strong>LINE 或 WhatsApp</strong>，晚上走到巷口直接貼上傳訊，連打電話都省了！</p></div></details>`;
}

function watArunTransitHTML() {
  return `<table class="route-compare"><thead><tr><th>方案</th><th>預估時間</th><th>預估費用</th></tr></thead><tbody><tr><td><strong>A｜BTS＋藍旗船</strong></td><td>55～65 分</td><td><strong>77 銖／人</strong><br><small>4 人共 308 銖</small></td></tr><tr><td><strong>B｜Grab／Bolt</strong></td><td>25～40 分</td><td><strong>200～280 銖／車</strong><br><small>4 人分攤更省力</small></td></tr></tbody></table><div class="plan-card"><div class="plan-head"><span class="plan-title">🚇 方案 A｜4 步極簡版</span><span class="pill-meta">共約 1 小時 · 77 銖／人</span></div><ol class="step-list"><li><span class="step-num">1</span><div>走 5 分到 <strong>BTS Ari</strong>（刷兔子卡 <strong>47 銖</strong>）。</div></li><li><span class="step-num">2</span><div>往 <strong>Kheha</strong> 搭 5 站到 <strong>Siam</strong>，對面直接轉深綠線（免出站）。</div></li><li><span class="step-num">3</span><div>往 <strong>Bang Wa</strong> 搭 6 站到 <strong>Saphan Taksin</strong>，走 <strong>2 號出口</strong>到碼頭。</div></li><li><span class="step-num">4</span><div>藍色櫃檯買票說 <strong>Wat Arun</strong>（<strong>30 銖現金</strong>），搭<strong>往北</strong>船直達。</div></li></ol></div><div class="plan-card"><div class="plan-head"><span class="plan-title">🚕 方案 B｜Grab／Bolt 直達（4 人最省力）</span><span class="pill-meta">25～40 分 · 200～280 銖／車</span></div><ul class="bullet-list"><li><strong>上車點</strong>：Lay Lao（Ari）餐廳門口直接叫車上車</li><li><strong>目的地</strong>：Wat Arun Ratchawararam（下方已附泰文＋英文司機卡）</li><li><strong>週日路況判斷</strong>：叫車前先看 App 預估時間，若塞車逾 <strong>50 分</strong>改搭方案 A</li></ul></div>`;
}

function blueFlagBoatHTML() {
  return `<div class="boat-meta"><span>💵 單程 30 銖／人（現金）</span><span>⏱️ 船程約 10～15 分</span><span>🔔 約 20～30 分一班</span><span>🔊 有英文廣播</span></div><div class="plan-card"><div class="plan-head"><span class="plan-title">⛵ 鄭王廟 → ICONSIAM 搭船 3 步驟</span><span class="pill-meta">南下方向</span></div><ol class="step-list"><li><span class="step-num">1</span><div>走出鄭王廟門口到 <strong>鄭王廟碼頭（Wat Arun Pier）</strong>，找寫著 <strong>Chao Phraya Tourist Boat</strong> 的<strong>藍色櫃檯</strong>。</div></li><li><span class="step-num">2</span><div>跟櫃檯說 <strong>「ICONSIAM」</strong>，以現金購票（<strong>30 泰銖／人</strong>）。</div></li><li><span class="step-num">3</span><div>排在 <strong>南下（Southbound，往 ICONSIAM／Sathorn）</strong>隊伍；上船前把票給工作人員看並問 <strong>「ICONSIAM?」</strong> 即可確認方向，下船即達 ICONSIAM 河岸廣場。</div></li></ol></div><p class="boat-note"><strong>💡 避開人潮提醒</strong>：17:00 後夕陽散場排隊人多，建議最晚 <strong>16:40</strong> 往碼頭移動；下船後即可銜接晚上 ICONSIAM 4 號碼頭遊船晚餐。</p>`;
}

function watArunDriverSection() {
  return `<details class="food-section"><summary>🚕 給 Grab 司機看｜鄭王廟（泰文＋英文卡）</summary><div class="detail-body"><div class="driver-card"><p class="driver-eyebrow">SHOW TO DRIVER · 請給司機看</p><p class="driver-th">วัดอรุณราชวราราม (วัดอรุณ)</p><p class="driver-en">Wat Arun Ratchawararam (Main Entrance)</p><p class="driver-note">ไปวัดอรุณ ฝั่งธนบุรี ทางเข้าหลักครับ/ค่ะ<br><small>請送我們到鄭王廟正門入口（吞武里側），謝謝</small></p><p class="driver-addr">158 Thanon Wang Doem, Wat Arun, Bangkok Yai, Bangkok 10600</p><div class="actions"><button type="button" class="secondary" data-copy="วัดอรุณราชวราราม Wat Arun Ratchawararam, 158 Thanon Wang Doem, Bangkok Yai, Bangkok 10600">複製泰文＋英文地址</button></div></div><p><small>上車點：Lay Lao（Ari）門口直接候車，請核對車牌上車。</small></p></div></details>`;
}

function centrePointDriverSection() {
  return `<details class="food-section"><summary>🚕 給司機看｜回飯店（泰文＋英文卡）</summary><div class="detail-body"><div class="driver-card"><p class="driver-eyebrow">SHOW TO DRIVER · 請給司機看</p><p class="driver-th">โรงแรมเซนเตอร์ พอยต์ สุขุมวิท 10</p><p class="driver-en">Centre Point Hotel Sukhumvit 10</p><p class="driver-note">ไปโรงแรมเซนเตอร์ พอยต์ ซอยสุขุมวิท 10 ครับ/ค่ะ<br><small>請送我們回素坤逸 10 巷 Centre Point 飯店，謝謝</small></p><p class="driver-addr">39 ซอยสุขุมวิท 10 ถนนสุขุมวิท คลองเตย กรุงเทพฯ 10110<br>39 Soi Sukhumvit 10, Sukhumvit Rd, Khlong Toei, Bangkok 10110</p><div class="actions"><button type="button" class="secondary" data-copy="โรงแรมเซนเตอร์ พอยต์ สุขุมวิท 10 Centre Point Hotel Sukhumvit 10, 39 Soi Sukhumvit 10, Khlong Toei, Bangkok 10110">複製泰文＋英文地址</button></div></div><p><small>上車點：ICONSIAM 商場一樓叫車區（Gate 5 附近），請核對車牌上車。</small></p></div></details>`;
}

function cruiseSections() {
  return `<details class="food-section"><summary>🎫 現場取票與登船怎麼走</summary><div class="detail-body"><p><strong>1. 走到 4 號碼頭櫃檯（18:30～20:00，建議 19:30 前）</strong><br>從 ICONSIAM 商場 G 樓（SookSiam 同層）往靠河側走出戶外廣場（River Park），沿河濱指標找 4 號碼頭（Pier 4）旁的「The Luxury White」專屬櫃檯。</p><p><strong>2. 派 1 人持憑證換票</strong><br>出示手機 Klook 電子憑證 QR Code（建議先截圖）與訂購人護照／護照照片，一次領取全組實體登船票與桌號貼紙。</p><p><strong>3. 20:00 回 Pier 4 排隊登船</strong><br>換票後可先在商場或河畔拍照，約 20:00 回到 Pier 4 跟著「The Luxury White」牌子上船，由服務員依桌號帶位至上層甲板。</p></div></details><details class="food-section"><summary>🚢 船上餐點、表演與夜景</summary><div class="detail-body"><p><strong>座位與航程</strong>：三層樓白色遊船，上層露天甲板享 360 度昭披耶河夜景（晚風偏涼建議帶薄外套）；20:15 開航、22:15 返回 ICONSIAM 4 號碼頭下船。</p><p><strong>餐飲特色</strong>：泰式與國際豪華自助晚餐（烤大蝦、淡菜、鮭魚生魚片、熱菜與甜點）及飲料（是否含啤酒暢飲依 Klook 方案）。</p><p><strong>表演與地標</strong>：現場樂團演唱、泰國傳統舞、卡巴萊歌舞秀；沿途賞鄭王廟、大皇宮、玉佛寺、拉瑪八世橋與河岸燈光。</p></div></details>`;
}

function stop(s) {
  const transit = isTransit(s);
  const book = s.status === '已預約';
  const pending = s.status === '待確認';
  const link = s.map ? `<a class="primary" target="_blank" rel="noopener" href="${esc(s.map)}">${mapIcon} ${esc(s.mapLabel || 'Google 地圖導航')}</a>` : '';
  const link2 = s.map2 ? `<a class="primary" target="_blank" rel="noopener" href="${esc(s.map2)}">${mapIcon} ${esc(s.map2Label || '第二段導航')}</a>` : '';
  const body = s.id === 'd2-5'
    ? watArunTransitHTML()
    : s.id === 'd2-7'
      ? blueFlagBoatHTML()
      : s.id === 'd3-6'
        ? songthaewGuideHTML()
        : s.id === 'd3-8'
          ? walkingStreetHTML()
          : `<p>${esc(s.detail)}</p>${s.extra.map((x) => `<p>${esc(x)}</p>`).join('')}`;
  const nav = link ? `<div class="actions">${link}${link2}<button type="button" class="secondary" data-copy="${esc(s.place)}" aria-label="複製${esc(s.place)}">複製地點</button></div>` : '';
  return `<article class="stop ${transit ? 'transit' : ''}" id="${s.id}"><details class="stop-detail"><summary><div class="time">${esc(s.time)}</div><h3>${esc(s.name)}</h3><div class="tags">${pending ? '<span class="tag pending">待確認</span>' : book ? '<span class="tag booked">已預約</span>' : ''}${s.modes.slice(0, 3).map((m) => `<span class="tag">${esc(m)}</span>`).join('')}</div><span class="expand-hint">${s.name.includes('Big C') ? '購物提醒與細節' : '點開交通與提醒'}</span></summary><div class="detail-body">${body}</div></details>${s.critical ? `<div class="critical">${esc(s.critical)}</div>` : ''}${s.tip ? `<div class="tip"><span aria-hidden="true">💡</span><span>${esc(s.tip)}</span></div>` : ''}${nav}${s.id === 'd1-5' ? exchangeDepositSection() : ''}${s.id === 'd1-7' ? tuktukPhraseSection() : ''}${s.id === 'd1-9' ? foodSection() + spicyCardSection() : ''}${s.id === 'd1-11' ? sukhumvitMassageSection() + massageGentleCardSection() : ''}${s.id === 'd2-2' ? chatuchakSection() : ''}${s.id === 'd2-4' ? spicyCardSection() : ''}${s.id === 'd2-5' ? watArunDriverSection() : ''}${s.id === 'd2-10' ? cruiseSections() : ''}${s.id === 'd2-11' ? centrePointDriverSection() : ''}${s.id === 'd3-3' ? t21FoodSection() : ''}${s.id === 'd3-5' ? pattayaWalkingMapSection() + pattayaBeachCafeSection() : ''}${s.id === 'd3-7' ? pattayaDinnerSection() : ''}${s.id === 'd3-11' ? pattayaMassageSection() + massageGentleCardSection() : ''}${s.id === 'd4-4' ? nakluaSeafoodSection() + nakluaPhraseSection() : ''}${s.id === 'd4-8' ? bigCListSection() : ''}${s.id === 'd4-10' ? t21ShopSection() : ''}${s.id === 'd4-12' ? runwayMarketSection() : ''}${s.id === 'd4-14' ? pattayaMassageSection() + massageGentleCardSection() : ''}${s.id === 'd4-15' ? letsRelaxMapSection() : ''}${s.id === 'd4-16' ? lvBookingSection() : ''}${s.id === 'd5-5' ? siamDualRouteSection() + siamMapAndSpotsSection() : ''}${s.id === 'd5-13' ? hotelTranzMassageSection() + massageGentleCardSection() : ''}${s.id === 'd6-2' ? hotelTranzMassageSection() + massageGentleCardSection() : ''}</article>`;
}

function dayPagerHTML(d) {
  const idx = T.days.findIndex((x) => x.id === d.id);
  const prev = idx > 0 ? T.days[idx - 1] : null;
  const next = idx < T.days.length - 1 ? T.days[idx + 1] : null;
  return `<nav class="day-pager" aria-label="切換前後一天">${
    prev
      ? `<a href="#${prev.id}"><small>← 前一天 · ${prev.label}</small><strong>${esc(prev.title)}</strong></a>`
      : `<a class="home-fallback" href="#overview"><small>← 返回</small><strong>六日行程總覽</strong></a>`
  }${
    next
      ? `<a class="next" href="#${next.id}"><small>${next.label} · 下一天 →</small><strong>${esc(next.title)}</strong></a>`
      : `<a class="next" href="#tools"><small>前往工具 →</small><strong>匯率換算與記帳</strong></a>`
  }</nav>`;
}

function dayHTML(d) {
  const backupPart = d.backup ? fold('今天的備用方案', `<p>${esc(d.backup)}</p>${d.id === 'd1' ? '<a class="primary" href="https://www.google.com/maps/dir/?api=1&destination=Erawan+Shrine+Bangkok&travelmode=transit&hl=zh-TW" target="_blank" rel="noopener">四面佛 Google 導航</a>' : ''}`) : '';
  const dronePart = d.drone ? fold('無人機備案 19:50', d.drone.map(([time, content]) => `<p><strong>${esc(time)}</strong><br>${esc(content)}</p>`).join('') + '<a target="_blank" rel="noopener" href="https://www.tourismthailand.org/Articles/vijit-chao-phraya-2026-en">查看官方活動資訊</a>') : '';
  const fallbackPart = d.fallback ? fold('如果今天晚出發或累了', `<p>${esc(d.fallback)}</p>`) : '';
  const adjustSection = (backupPart || dronePart || fallbackPart) ? `<section class="subsection"><h2>備案與調整</h2>${backupPart}${dronePart}${fallbackPart}</section>` : '';
  return `<section class="hero"><p class="eyebrow">DAY ${d.id.slice(1)} · ${d.label} 星期${d.weekday} · ${d.id === 'd1' ? '抵達前台灣時間／抵達後泰國時間' : '泰國時間'}</p><h1>${esc(d.title)}</h1><p class="route">${esc(d.route)}</p></section><div class="alert"><strong>${esc(d.alert[0])}</strong>${esc(d.alert[1])}</div><div class="mobile-hotel">${fold(d.id === 'd6' ? '出發飯店與導航' : '今晚住宿與回程導航', hotel(d.hotel))}</div>${fold('今天記得帶', checklist(d.bring.map((text, i) => ({ id: `${d.id}-bring-${i}`, text }))))}<div class="section-head"><h2>今天這樣走</h2><button type="button" class="toggle-all-btn" id="toggle-all" data-expanded="false">全部展開</button></div><div class="timeline">${d.stops.map(stop).join('')}</div>${adjustSection}${dayPagerHTML(d)}`;
}

function wmoInfo(code) {
  if (code === 0) return { icon: '☀️', text: '晴朗無雲' };
  if (code === 1 || code === 2) return { icon: '⛅', text: '多雲時晴' };
  if (code === 3) return { icon: '☁️', text: '陰天多雲' };
  if (code === 45 || code === 48) return { icon: '🌫️', text: '有霧' };
  if (code >= 51 && code <= 57) return { icon: '🌦️', text: '毛毛細雨' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { icon: '🌧️', text: '短暫陣雨' };
  if (code >= 95) return { icon: '⛈️', text: '雷陣雨' };
  return { icon: '🌤️', text: '晴時多雲' };
}

function weatherSlotHTML(rec, isoDate) {
  const hourly = rec.hourly;
  if (!hourly || !Array.isArray(hourly.time)) {
    return '<div class="weather-slot-empty">正在載入早／中／晚降雨預報…</div>';
  }
  const periods = [
    { label: '🌅 早上', range: '06–11', start: 6, end: 11 },
    { label: '☀️ 中午', range: '12–17', start: 12, end: 17 },
    { label: '🌙 晚上', range: '18–23', start: 18, end: 23 }
  ];
  const dt = new Date(`${isoDate}T12:00:00+07:00`);
  const wk = ['日', '一', '二', '三', '四', '五', '六'];
  const titleDate = `${dt.getMonth() + 1}/${dt.getDate()}（${wk[dt.getDay()]}）`;

  const cards = periods.map((p) => {
    const temps = [];
    const rains = [];
    const codes = [];
    hourly.time.forEach((t, idx) => {
      if (!t.startsWith(isoDate + 'T')) return;
      const h = parseInt(t.slice(11, 13), 10);
      if (h >= p.start && h <= p.end) {
        if (hourly.temperature_2m?.[idx] != null) temps.push(hourly.temperature_2m[idx]);
        if (hourly.precipitation_probability?.[idx] != null) rains.push(hourly.precipitation_probability[idx]);
        if (hourly.weather_code?.[idx] != null) codes.push(hourly.weather_code[idx]);
      }
    });
    const maxRain = rains.length ? Math.round(Math.max(...rains)) : 0;
    const minT = temps.length ? Math.round(Math.min(...temps)) : '--';
    const maxT = temps.length ? Math.round(Math.max(...temps)) : '--';
    const worstCode = codes.length ? Math.max(...codes) : 0;
    const wi = wmoInfo(worstCode);
    const rainClass = maxRain >= 50 ? 'rain-high' : maxRain >= 20 ? 'rain-mid' : 'rain-low';
    const rainVerdict = maxRain >= 50 ? '容易下雨・必帶傘' : maxRain >= 20 ? '偶有陣雨・備折疊傘' : '不太會下雨';
    return `<div class="weather-slot ${rainClass}"><div class="ws-head"><strong>${p.label}</strong><small>${p.range}</small></div><div class="ws-main"><span aria-hidden="true">${wi.icon}</span><span>${minT}°～${maxT}°C</span></div><div class="ws-rain">💧 ${maxRain}% · ${rainVerdict}</div></div>`;
  }).join('');

  return `<div class="weather-detail-box"><div class="wd-detail-head"><strong>📅 ${titleDate} 早・中・晚會不會下雨</strong><small>點上方其他日期可切換</small></div><div class="weather-slots">${cards}</div></div>`;
}

function weatherBodyHTML(cityKey) {
  const rec = weatherCache[cityKey];
  if (!rec || !rec.current || !rec.daily) {
    return '<div class="weather-loading">正在取得當地即時天氣預報...</div>';
  }
  const cur = rec.current;
  const daily = rec.daily;
  const info = wmoInfo(cur.weather_code);
  const todayMax = Math.round(daily.temperature_2m_max?.[0] ?? cur.temperature_2m);
  const todayMin = Math.round(daily.temperature_2m_min?.[0] ?? cur.temperature_2m);
  const todayRain = Math.round(daily.precipitation_probability_max?.[0] ?? 0);
  const wk = ['日', '一', '二', '三', '四', '五', '六'];
  const tripDates = new Set(T.days.map((d) => d.date));
  const dates = (daily.time || []).slice(0, 6);
  if (!weatherSelectedDate || !dates.includes(weatherSelectedDate)) {
    weatherSelectedDate = dates[0] || '';
  }

  const daysHTML = dates.map((iso, i) => {
    const dt = new Date(`${iso}T12:00:00+07:00`);
    const md = `${dt.getMonth() + 1}/${dt.getDate()}`;
    const wd = wk[dt.getDay()];
    const di = wmoInfo(daily.weather_code?.[i]);
    const hi = Math.round(daily.temperature_2m_max?.[i] ?? 0);
    const lo = Math.round(daily.temperature_2m_min?.[i] ?? 0);
    const rain = Math.round(daily.precipitation_probability_max?.[i] ?? 0);
    const isTrip = tripDates.has(iso);
    const isSel = iso === weatherSelectedDate;
    return `<button type="button" class="weather-day ${isTrip ? 'trip-day' : ''} ${isSel ? 'active' : ''}" data-weather-day="${iso}" aria-pressed="${isSel}"><span class="wd-date">${md} <small>(${wd})</small></span><span class="wd-ico" aria-hidden="true">${di.icon}</span><span class="wd-temp">${hi}° <small>/ ${lo}°</small></span><span class="wd-rain">💧${rain}%</span></button>`;
  }).join('');

  const slotHTML = weatherSelectedDate ? weatherSlotHTML(rec, weatherSelectedDate) : '';

  const advice = todayRain >= 50
    ? '☂️ 今日降雨機率偏高，建議隨身攜帶折疊傘與防滑好走的鞋。'
    : '🕶️ 戶外炎熱防曬不可少，捷運與百貨冷氣強，建議帶件輕薄外套。';

  return `<div class="weather-now"><div class="weather-main"><span class="weather-ico" aria-hidden="true">${info.icon}</span><div><div class="weather-temp">${Math.round(cur.temperature_2m)}°C</div><div class="weather-desc">${esc(WEATHER_CITIES[cityKey].full)} · ${info.text}</div></div></div><div class="weather-stats"><span>體感 ${Math.round(cur.apparent_temperature)}°C</span><span>今日 ${todayMin}°～${todayMax}°C</span><span>降雨 ${todayRain}%</span><span>濕度 ${Math.round(cur.relative_humidity_2m)}%</span></div></div><p class="weather-tap-hint">👇 點下方任一天，查看<strong>早上／中午／晚上</strong>會不會下雨</p><div class="weather-days">${daysHTML}</div>${slotHTML}<div class="weather-foot"><span>${advice}</span><small>更新：${esc(rec.updatedAt || '剛剛')}（泰國即時預報）</small></div>`;
}

function weatherWidgetHTML() {
  return `<section class="weather-card" aria-label="當地即時天氣"><div class="weather-head"><h3>🌤️ 當地即時天氣</h3><div class="weather-controls"><button type="button" class="w-tab ${weatherCity === 'bkk' ? 'active' : ''}" data-weather-city="bkk">曼谷</button><button type="button" class="w-tab ${weatherCity === 'pty' ? 'active' : ''}" data-weather-city="pty">芭達雅</button><button type="button" class="w-refresh" id="btn-refresh-weather" aria-label="更新天氣">↻ 更新</button></div></div><div id="weather-body">${weatherBodyHTML(weatherCity)}</div></section>`;
}

function overview() {
  const pdfFold = fold(
    '📄 曼谷・芭達雅六日家庭之旅 PDF（2 頁精華版）',
    '<p>2 頁精裝版（801 KB），含三間飯店早餐樓層、重點行程、12/9 雙方案與關鍵預約總覽，適合離線隨身看或雙面列印 1 張。</p><div class="actions"><a class="primary" href="family-itinerary-2026.pdf?v=20261203-25" target="_blank" rel="noopener">📄 開啟 PDF 檢視</a><a class="secondary" href="family-itinerary-2026.pdf?v=20261203-25" download="曼谷芭達雅六日家庭之旅.pdf">⬇️ 下載 PDF</a></div>'
  );
  return `<section class="hero"><p class="eyebrow">2026.12.05 — 12.10 · 六日旅行</p><h1>一起去泰國</h1><p class="route">曼谷與芭達雅六日行程</p>${railMapButtonHTML('overview')}</section>${weatherWidgetHTML()}<div class="day-grid">${T.days.map((d) => `<a class="day-tile" href="#${d.id}"><span class="eyebrow">${d.label} 星期${d.weekday} · DAY ${d.id.slice(1)}</span><h3>${esc(d.title)}</h3><p>${esc(d.route)}</p></a>`).join('')}</div><section class="subsection"><h2>出發與返台</h2><div class="panel">${flightHTML()}</div></section><section class="subsection">${pdfFold}</section>`;
}

function info() {
  return `<section class="hero"><p class="eyebrow">航班與飯店</p><h1>航班與住宿</h1><p class="route">起降時間皆為當地時間，泰國比台灣慢 1 小時。</p></section><div class="panel">${flightHTML()}</div><h2>三間飯店與可用公設</h2>${T.hotels.map((h, i) => `<div class="panel"><p class="eyebrow">${['12／5、12／6 · 曼谷', '12／7、12／8 · 芭達雅', '12／9 · 曼谷'][i]}</p>${hotel(h, true)}</div>`).join('')}${fold('機場交通與付款提醒', '<p>去程：1968 新店站 05:40 發車，東森廣場 05:55 上車；建議 05:45～05:50 候車。</p><p>曼谷入城：ARL 至 Makkasan，步行轉 MRT Phetchaburi 至 Sukhumvit。</p><p>返台：13:15 前離開 Hotel Tranz 往 ARL Phaya Thai，直達 Suvarnabhumi。ARL、BTS、MRT 為不同系統，購票與付款依現場標示；備泰銖現金。</p>')}`;
}

function todo() {
  const all = T.checks.flatMap((g) => g.items);
  const n = all.filter((i) => checks[i.id]).length;
  return `<section class="hero"><p class="eyebrow">出發前準備</p><h1>行前待辦</h1><p class="route" id="progress">已完成 ${n}／${all.length} 項</p></section>${T.checks.map((g) => fold(g.name, checklist(g.items))).join('')}<div class="panel"><h3>官方入境卡入口</h3><a class="primary" href="https://tdac.immigration.go.th/arrival-card/#/home" target="_blank" rel="noopener">開啟 TDAC 官方網站</a></div><div class="panel"><h3>12/9 LV 免費展覽官方預約（建議前幾天先約）</h3><p style="margin:0 0 10px;font-size:13.5px;color:var(--muted);line-height:1.6;">選 <strong>12/9（三）15:30 或 16:00</strong>、<strong>4 位</strong> → 填英文名、Email 與 +886 手機 → 收 Email <strong>QR Code 截圖存相簿</strong>，當天 Gaysorn Amarin 1 樓掃碼免費入場。</p><a class="primary" href="https://lv-the-place-bangkok.seetickets.com/timeslot/louis-vuitton-visionary-journeys" target="_blank" rel="noopener">開啟 LV 官方免費預約網站</a></div>`;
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
        <small>累計總花費（台幣）</small>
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

async function fetchWeather(cityKey = weatherCity, silent = true) {
  const c = WEATHER_CITIES[cityKey];
  if (!c) return;
  const body = $('#weather-body');
  if (body && !silent && cityKey === weatherCity) {
    body.innerHTML = '<div class="weather-loading">正在更新最新天氣預報...</div>';
  }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FBangkok&forecast_days=6`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data?.current && data?.daily) {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        weatherCache[cityKey] = {
          current: data.current,
          daily: data.daily,
          hourly: data.hourly || null,
          updatedAt: `${now.getMonth() + 1}/${now.getDate()} ${hh}:${mm}`
        };
        try { localStorage.setItem(WEATHER_KEY, JSON.stringify(weatherCache)); } catch {}
        if ($('#weather-body') && cityKey === weatherCity) {
          $('#weather-body').innerHTML = weatherBodyHTML(weatherCity);
        }
        if (!silent) toast(`已更新${c.name}即時天氣`);
        return;
      }
    }
  } catch {}
  if ($('#weather-body') && cityKey === weatherCity) {
    $('#weather-body').innerHTML = weatherCache[cityKey]
      ? weatherBodyHTML(weatherCity)
      : '<div class="weather-loading">目前離線，連網後將自動更新即時天氣。</div>';
  }
  if (!silent) toast('目前無法連線更新天氣，顯示上次快取資料');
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

  const backHomeHTML = view !== 'overview'
    ? '<div class="mobile-back-home"><a class="back-home-btn" href="#overview"><span aria-hidden="true">⌂</span> 返回首頁（總覽）</a></div>'
    : '';
  const mainHTML = (day ? dayHTML(day).replace('</section>', railMapButtonHTML(day.id) + '</section>') : view === 'info' ? info() : view === 'todo' ? todo() : view === 'tools' ? toolsView() : overview()) + backHomeHTML;
  $('#main').innerHTML = mainHTML;

  const selected = day || T.days.find((d) => d.id === lastDay);
  $('#rail').innerHTML = `<div class="panel"><p class="eyebrow">${day ? day.label + ' 住宿' : '住宿資訊'}</p>${hotel(selected.hotel)}</div><div class="panel"><h3>${esc(selected.alert[0])}</h3><p>${esc(selected.alert[1])}</p></div><div class="panel"><h3>旅途小工具</h3><div class="actions"><a class="secondary" href="#tools">換算與記帳</a><a class="secondary" href="#todo">行前待辦</a></div></div>`;

  document.title = (day ? `${day.label} ${day.title}` : view === 'info' ? '航班與住宿' : view === 'todo' ? '行前待辦' : view === 'tools' ? '匯率換算與記帳' : '曼谷・芭達雅六日之旅') + '｜一起去泰國';
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  if (view === 'tools') bindToolsEvents();
}

function offlineLabel() {
  const el = $('#offline-state');
  if (el) {
    el.textContent = offlineReady
      ? '✓ 本版行程已完成離線快取，沒網路也能閱讀與記帳（地圖導航需連網）'
      : '連網使用中；首次載入後會自動快取。';
  }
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
  if (e.target.closest('.lightbox-close, .lightbox-back') || e.target.id === 'lightbox') {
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

  // 天氣城市切換、點日期看早中晚與更新
  const wDay = e.target.closest('[data-weather-day]');
  if (wDay) {
    weatherSelectedDate = wDay.dataset.weatherDay;
    const wb = $('#weather-body');
    if (wb) wb.innerHTML = weatherBodyHTML(weatherCity);
    if (!weatherCache[weatherCity]?.hourly) fetchWeather(weatherCity, true);
    return;
  }
  const wTab = e.target.closest('[data-weather-city]');
  if (wTab) {
    weatherCity = wTab.dataset.weatherCity;
    document.querySelectorAll('.w-tab').forEach((b) => b.classList.toggle('active', b === wTab));
    const wb = $('#weather-body');
    if (wb) wb.innerHTML = weatherBodyHTML(weatherCity);
    if (!weatherCache[weatherCity]?.hourly) fetchWeather(weatherCity, true);
    return;
  }
  if (e.target.closest('#btn-refresh-weather')) {
    fetchWeather(weatherCity, false);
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
fetchWeather('bkk', true);
fetchWeather('pty', true);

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
