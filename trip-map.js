function tripMap(day) {
  const lines = [
    ['機場快線 ARL', '#943952', ['Suvarnabhumi', 'Makkasan', 'Phaya Thai']],
    ['BTS 素坤逸線', '#447530', ['Mo Chit', 'Ari', 'Phaya Thai', 'Siam', 'Chit Lom', 'Nana', 'Asok']],
    ['BTS 是隆線', '#006656', ['National Stadium', 'Siam', 'Sala Daeng', 'Saphan Taksin', 'Krung Thon Buri']],
    ['MRT 藍線', '#295ca0', ['Kamphaeng Phet', 'Chatuchak Park', 'Phetchaburi', 'Sukhumvit', 'Si Lom', 'Sanam Chai']]
  ];
  const stationMap = lines.map(([name, color, stations]) => {
    const nodes = stations.map(station => {
      const query = station + ' ' + name.split(' ').find(part => ['BTS','MRT','ARL'].includes(part)) + ' station Bangkok';
      return '<a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query) + '" target="_blank" rel="noopener">' + station + '</a>';
    }).join('');
    return '<section class="track" style="--line:' + color + '"><h3>' + name + '</h3><div>' + nodes + '</div></section>';
  }).join('');
  const source = document.createElement('template');
  source.innerHTML = dayHTML(day);
  const destinations = new Map();
  for (const link of source.content.querySelectorAll('a[href]')) {
    if (/^https:\/\/(www\.google\.com\/maps\/|maps\.app\.goo\.gl\/)/.test(link.href)) {
      const label = link.textContent.replace(/⌖|開啟地圖/g, '').trim();
      destinations.set(link.href, label || '開啟導航');
    }
  }
  const days = T.days.map(d => '<a class="secondary" href="#map-' + d.id + '"' + (d.id === day.id ? ' aria-current="date"' : '') + '>' + d.label + '</a>').join('');
  const places = [...destinations].map(([url,label]) => '<li><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + '</a></li>').join('');
  return '<section class="hero"><p class="eyebrow">曼谷 · 芭達雅</p><h1>六日互動地圖</h1><a href="#overview">回行程總覽</a></section><h2>每日景點動線</h2><nav class="actions" aria-label="地圖日期">' + days + '</nav><h3>' + esc(day.title) + '</h3><ol class="map-stops">' + places + '</ol><h2>曼谷交通示意圖</h2><p>顯示行程相關車站，中途站已省略。點站名開啟 Google Maps。</p>' + stationMap + '<p><a href="https://www.threads.com/share/ELdLklfmy" target="_blank" rel="noopener">查看 Threads 參考原帖</a></p>';
}
