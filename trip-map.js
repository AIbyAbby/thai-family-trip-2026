const railMapButton = '<button type="button" class="primary" data-rail-map><img src="bangkok-rail.svg" alt="" width="68" height="48"> 曼谷捷運圖</button>';
document.addEventListener('click', event => {
  if (event.target.closest('[data-rail-map]')) document.querySelector('#rail-map').showModal();
});
