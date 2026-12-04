const RAIL_VER = '20261203-25';
function railMapButtonHTML(fromView = 'overview') {
  const from = encodeURIComponent(fromView || 'overview');
  return `<a class="primary rail-map-link" href="rail-map.html?from=${from}&v=${RAIL_VER}"><img src="bangkok-rail.svg?v=${RAIL_VER}" alt="" width="68" height="48"><span class="rail-map-text"><strong>曼谷捷運圖</strong><small>📍 一點站名／景點即可導航</small></span></a>`;
}
const railMapButton = railMapButtonHTML('overview');
