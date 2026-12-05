/* Tab Chi duong toi du an (04/12/2026).
   - Nhap noi di (tim dia chi bang Nominatim/OpenStreetMap, du phong Photon) hoac bam "Vi tri cua toi" (chi xin vi tri khi nguoi xem bam nut).
   - Ve duong o to bang OSRM (may chu cong khai), hien quang duong va so phut tinh tu quang duong:
     30 km/gio cho 20 km dau, 50 km/gio cho phan con lai, lam tron len, chua tinh ket xe (cung cong thuc voi cong-cu/tinh-phut.py).
   - Nut "Mo Google Maps" dan toi toa do du an (kem noi di neu da chon).
   Noi di duoc gui toi dich vu tim dia chi va tim duong de ve duong; trang khong luu lai. Khong dung khoa API. */
export function phutTuKm(km) { return Math.ceil(Math.min(km, 20) / 30 * 60 + Math.max(km - 20, 0) / 50 * 60 - 1e-9); }

export function initChiDuong(o) {
  var map = o.map, ml = o.maplibregl, body = o.body, GHIM = o.GHIM, narrow = o.narrow;
  var orgMk = null, destMk = null, on = false, gen = 0;
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function vn1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  var $ = function (id) { return document.getElementById(id); };

  function ensure() {
    if (map.getSource('cd-duong')) return;
    map.addSource('cd-duong', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    var before = map.getLayer('dem-tint') ? 'dem-tint' : undefined;
    map.addLayer({ id: 'cd-duong-vien', type: 'line', source: 'cd-duong', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 8.5, 'line-opacity': 0.95 } }, before);
    map.addLayer({ id: 'cd-duong', type: 'line', source: 'cd-duong', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#8e1b2e', 'line-width': 4.5 } }, before);
  }
  function setVis(v) { ['cd-duong-vien', 'cd-duong'].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v); }); }
  function xoaDuong() { if (map.getSource('cd-duong')) map.getSource('cd-duong').setData({ type: 'FeatureCollection', features: [] }); }
  function dot(cls, txt) { var e = document.createElement('div'); e.className = cls; e.innerHTML = '<i></i><span>' + esc(txt) + '</span>'; return e; }

  function html() {
    return '<h3>Chỉ đường tới dự án</h3><p class="sub">Nhập nơi đi hoặc dùng vị trí của bạn để xem đường ô tô tới Happy One Elite.</p>' +
      '<form id="cd-form" class="cd-form" autocomplete="off"><input id="cd-in" type="text" placeholder="Nơi đi, ví dụ Sân bay Tân Sơn Nhất" aria-label="Nơi đi" spellcheck="false"><button type="submit" class="btn pri">Tìm</button></form>' +
      '<button type="button" id="cd-loc" class="btn cd-loc">Vị trí của tôi</button>' +
      '<div id="cd-kq" class="cd-kq" aria-live="polite"></div>' +
      '<p class="foot gd"><b>Giả định:</b> số phút tính từ quãng đường ô tô, 30 km/giờ cho 20 km đầu, 50 km/giờ cho phần còn lại, làm tròn lên, chưa tính kẹt xe.</p>' +
      '<p class="foot">Nơi đi bạn nhập được gửi tới dịch vụ tìm địa chỉ (Nominatim, OpenStreetMap) và dịch vụ tìm đường (OSRM) để vẽ đường. Trang này không lưu lại. Vị trí của bạn chỉ được hỏi khi bạn bấm nút "Vị trí của tôi".</p>';
  }
  function msg(t, cls) { $('cd-kq').innerHTML = '<p class="cd-msg ' + (cls || '') + '">' + esc(t) + '</p>'; }

  // ---- tim dia chi: Nominatim, du phong Photon ----
  function timDiaChi(q) {
    var vb = 'viewbox=' + (GHIM[0] - 0.6) + ',' + (GHIM[1] + 0.5) + ',' + (GHIM[0] + 0.6) + ',' + (GHIM[1] - 0.5);
    return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=vn&accept-language=vi&' + vb + '&q=' + encodeURIComponent(q)).then(function (r) { if (!r.ok) throw new Error('nominatim ' + r.status); return r.json(); })
      .then(function (a) { return a.map(function (x) { return { ten: x.display_name, lat: parseFloat(x.lat), lon: parseFloat(x.lon) }; }); })
      .catch(function () {
        return fetch('https://photon.komoot.io/api/?limit=5&lat=' + GHIM[1] + '&lon=' + GHIM[0] + '&q=' + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (j) {
          return (j.features || []).filter(function (f) { return f.properties && f.properties.countrycode === 'VN'; }).map(function (f) {
            var p = f.properties; return { ten: [p.name, p.street, p.district, p.city || p.county, p.state].filter(Boolean).join(', '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
          });
        });
      });
  }
  function goiY(list) {
    if (!list.length) { msg('Không tìm thấy nơi này ở Việt Nam. Thử thêm tên phường hoặc quận.'); return; }
    var h = '<p class="cd-h">Chọn đúng nơi đi</p>';
    list.forEach(function (x, i) { h += '<button type="button" class="nk-row cd-sg" data-i="' + i + '"><span>' + esc(x.ten) + '</span></button>'; });
    $('cd-kq').innerHTML = h;
    $('cd-kq').querySelectorAll('.cd-sg').forEach(function (b) { b.addEventListener('click', function () { var x = list[parseInt(b.dataset.i, 10)]; $('cd-in').value = x.ten.split(',').slice(0, 2).join(','); veDuong(x.lon, x.lat, x.ten.split(',')[0]); }); });
  }

  // ---- ve duong ----
  function veDuong(lon, lat, ten) {
    var my = ++gen; msg('Đang tìm đường...');
    fetch('https://router.project-osrm.org/route/v1/driving/' + lon + ',' + lat + ';' + GHIM[0] + ',' + GHIM[1] + '?overview=full&geometries=geojson').then(function (r) { if (!r.ok) throw new Error('osrm ' + r.status); return r.json(); }).then(function (j) {
      if (my !== gen) return;
      if (!j.routes || !j.routes.length) { msg('Chưa tìm được đường ô tô từ nơi này tới dự án.'); return; }
      var r = j.routes[0], km = r.distance / 1000, ph = phutTuKm(km);
      ensure(); setVis('visible');
      map.getSource('cd-duong').setData({ type: 'Feature', properties: {}, geometry: r.geometry });
      if (orgMk) orgMk.remove(); orgMk = new ml.Marker({ element: dot('cd-mk', ten || 'Nơi đi'), anchor: 'bottom' }).setLngLat([lon, lat]).addTo(map);
      var gm = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=' + lat.toFixed(6) + ',' + lon.toFixed(6) + '&destination=' + GHIM[1].toFixed(6) + ',' + GHIM[0].toFixed(6);
      $('cd-kq').innerHTML = '<div class="cd-res"><p class="cd-h">' + esc(ten || 'Nơi đi') + ' tới Happy One Elite</p><dl><div><dt>Quãng đường</dt><dd>' + vn1(km) + ' km</dd></div><div><dt>Thời gian ước tính</dt><dd>' + ph + ' phút</dd></div></dl><p class="cd-n">Ô tô, chưa tính kẹt xe.</p><a class="btn pri cd-gm" href="' + gm + '" target="_blank" rel="noopener">Mở Google Maps</a></div>';
      var b = new ml.LngLatBounds([GHIM[0], GHIM[1]], [GHIM[0], GHIM[1]]); r.geometry.coordinates.forEach(function (q) { b.extend(q); });
      map.stop();
      map.fitBounds(b, { padding: narrow() ? { top: 150, bottom: 380, left: 40, right: 40 } : { top: 110, bottom: 140, left: 390, right: 120 }, pitch: 0, bearing: 0, duration: 1300, maxZoom: 16 });
    }).catch(function () { if (my === gen) msg('Không vẽ được đường lúc này (dịch vụ tìm đường không phản hồi). Bạn vẫn có thể mở Google Maps.'); linkDuPhong(lat, lon); });
  }
  function linkDuPhong(lat, lon) {
    var gm = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=' + lat.toFixed(6) + ',' + lon.toFixed(6) + '&destination=' + GHIM[1].toFixed(6) + ',' + GHIM[0].toFixed(6);
    $('cd-kq').insertAdjacentHTML('beforeend', '<a class="btn pri cd-gm" href="' + gm + '" target="_blank" rel="noopener">Mở Google Maps</a>');
  }

  function bind() {
    $('cd-form').addEventListener('submit', function (e) {
      e.preventDefault(); var q = $('cd-in').value.trim(); if (!q) { msg('Gõ nơi đi vào ô trên.'); return; }
      msg('Đang tìm địa chỉ...'); timDiaChi(q).then(goiY).catch(function () { msg('Không tìm được địa chỉ lúc này. Thử lại sau hoặc dùng "Vị trí của tôi".'); });
    });
    $('cd-loc').addEventListener('click', function () {
      if (!navigator.geolocation) { msg('Trình duyệt này không hỗ trợ lấy vị trí.'); return; }
      msg('Đang lấy vị trí của bạn...');
      navigator.geolocation.getCurrentPosition(function (p) { veDuong(p.coords.longitude, p.coords.latitude, 'Vị trí của bạn'); },
        function () { msg('Không lấy được vị trí. Hãy cho phép truy cập vị trí trong trình duyệt, hoặc nhập nơi đi vào ô trên.'); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
    });
  }
  return {
    vao: function () {
      on = true; body.innerHTML = html(); bind(); ensure(); setVis('visible'); xoaDuong();
      if (!destMk) destMk = new ml.Marker({ element: dot('cd-mk cd-dest', 'Happy One Elite'), anchor: 'bottom' }).setLngLat(GHIM);
      destMk.addTo(map);
      map.stop();
      map.easeTo({ center: GHIM, zoom: narrow() ? 14.2 : 14.8, pitch: 0, bearing: 0, padding: narrow() ? { top: 150, bottom: 340, left: 0, right: 0 } : { top: 0, bottom: 60, left: 330, right: 0 }, duration: 1200, essential: true });
    },
    thoat: function () {
      on = false; gen++; setVis('none'); xoaDuong();
      if (orgMk) { orgMk.remove(); orgMk = null; } if (destMk) destMk.remove();
    }
  };
}
