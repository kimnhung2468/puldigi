/* Tab Ha tang: hien trang va quy hoach quanh du an, moi muc co nguon.
   Du lieu: data/ha-tang.json. Net duong lay tu OSRM (OpenStreetMap), diem tu OpenStreetMap.
   Rieng Vanh dai 2 doan 3 chua thong xe: thu to sang tuyen co san tren ban do nen (OpenFreeMap) theo ten duong. */
export function initHaTang(ctx) {
  var map = ctx.map, ml = ctx.maplibregl, body = ctx.body, GHIM = ctx.GHIM;
  var narrow = function () { return window.innerWidth < 720; };
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function vn1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  var data = null, open = false, mk = [], sel = null;

  // khoang cach duong chim bay (km) tu ghim toi duong gap khuc, kem diem gan nhat
  function ganNhat(line) {
    var k = Math.cos(GHIM[1] * Math.PI / 180), best = null;
    for (var i = 0; i < line.length - 1; i++) {
      var ax = (line[i][0] - GHIM[0]) * k, ay = line[i][1] - GHIM[1], bx = (line[i + 1][0] - GHIM[0]) * k, by = line[i + 1][1] - GHIM[1];
      var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-18, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L));
      var px = ax + t * dx, py = ay + t * dy, d = Math.hypot(px, py) * 111.32;
      if (!best || d < best.km) best = { km: d, ll: [GHIM[0] + px / k, GHIM[1] + py] };
    }
    return best;
  }
  function kmDiem(p) { var k = Math.cos(GHIM[1] * Math.PI / 180); return Math.hypot((p[0] - GHIM[0]) * k, p[1] - GHIM[1]) * 111.32; }

  function veBanDo() {
    var TT = data.trang_thai, feats = [];
    data.muc.forEach(function (m) {
      if (m.net) feats.push({ type: 'Feature', properties: { id: m.id, mau: TT[m.tt][1], dut: m.tt === 'khai-thac' ? 0 : 1 }, geometry: { type: 'LineString', coordinates: m.net } });
    });
    map.addSource('ht-net', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
    map.addLayer({ id: 'ht-net-vien', type: 'line', source: 'ht-net', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['case', ['==', ['get', 'id'], sel || ''], 13, 9], 'line-opacity': 0.9 } });
    map.addLayer({ id: 'ht-net', type: 'line', source: 'ht-net', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'mau'], 'line-width': ['case', ['==', ['get', 'id'], sel || ''], 8, 5] } });
    // Vanh dai 2 doan 3: thu lay net tu ban do nen theo ten (neu ban do nen co ve tuyen dang xay)
    var vd = data.muc.filter(function (m) { return m.nen_ten; })[0];
    if (vd && map.getSource('openmaptiles')) {
      var f = ['any'].concat(vd.nen_ten.map(function (t) { return ['in', t, ['coalesce', ['get', 'name'], ['get', 'name:latin'], '']]; }));
      try {
        map.addLayer({ id: 'ht-nen', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation_name', filter: f, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': data.trang_thai[vd.tt][1], 'line-width': 6, 'line-dasharray': [1.2, 0.8], 'line-opacity': 0.95 } });
      } catch (e) { /* ban do nen khong co lop nay */ }
    }
    map.on('click', 'ht-net', onLineClick); map.on('move', askDc); setTimeout(askDc, 1500);
    map.on('mouseenter', 'ht-net', cur1); map.on('mouseleave', 'ht-net', cur0);
    // nhan khoang cach va diem
    data.muc.forEach(function (m) {
      var ll = null, km = null;
      if (m.net) { var g = ganNhat(m.net); ll = g.ll; km = g.km; }
      else if (m.diem) { ll = m.diem; km = kmDiem(m.diem); }
      if (!ll || !m.gan) return;
      var mau = data.trang_thai[m.tt][1];
      var e = document.createElement('button'); e.type = 'button'; e.className = 'ht-mk'; e.dataset.id = m.id;
      e.innerHTML = '<span style="border-color:' + mau + '"><b>' + esc(m.diem_nhan || m.ten.split(',')[0].replace('Mở rộng ', '')) + '</b><em>' + vn1(km) + ' km chim bay</em></span>';
      e.addEventListener('click', function (ev) { ev.stopPropagation(); chon(m.id, true); });
      var an = m.nhan_neo || (m.diem ? 'left' : 'bottom');
      var off = { 'left': [12, 0], 'bottom': [0, -4], 'bottom-right': [-6, -6], 'top-right': [-6, 6] }[an] || [0, 0];
      if (m.diem) {
        var dEl = document.createElement('i'); dEl.className = 'ht-dot'; dEl.style.borderColor = mau;
        mk.push(new ml.Marker({ element: dEl, anchor: 'center' }).setLngLat(ll).addTo(map));
      }
      mk.push(new ml.Marker({ element: e, anchor: an, offset: off }).setLngLat(ll).addTo(map));
    });
    var s = document.createElement('div'); s.className = 'nk-self'; s.innerHTML = '<i></i><span>Happy One Elite</span>';
    mk.push(new ml.Marker({ element: s, anchor: 'bottom' }).setLngLat(GHIM).addTo(map));
  }
  var dcRaf = 0;
  function declutter() {
    dcRaf = 0; if (!open) return;
    var kept = [], self = document.querySelector('.nk-self span'); if (self) kept.push(self.getBoundingClientRect());
    var els = mk.map(function (m) { return m.getElement(); }).filter(function (e) { return e.classList.contains('ht-mk'); });
    els.sort(function (a, b) { return (b.dataset.id === sel) - (a.dataset.id === sel); });
    els.forEach(function (e) {
      e.classList.remove('nolab'); var r = e.getBoundingClientRect(), hit = false;
      for (var i = 0; i < kept.length; i++) { var q = kept[i]; if (r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 1 && r.bottom > q.top - 1) { hit = true; break; } }
      if (hit) e.classList.add('nolab'); else kept.push(r);
    });
  }
  function askDc() { if (!dcRaf) dcRaf = requestAnimationFrame(declutter); }
  function cur1() { map.getCanvas().style.cursor = 'pointer'; }
  function cur0() { map.getCanvas().style.cursor = ''; }
  function onLineClick(e) { var f = e.features && e.features[0]; if (f) chon(f.properties.id, false); }
  function boBanDo() {
    map.off('click', 'ht-net', onLineClick); map.off('move', askDc); map.off('mouseenter', 'ht-net', cur1); map.off('mouseleave', 'ht-net', cur0);
    ['ht-nen', 'ht-net', 'ht-net-vien'].forEach(function (id) { if (map.getLayer(id)) map.removeLayer(id); });
    if (map.getSource('ht-net')) map.removeSource('ht-net');
    mk.forEach(function (m) { m.remove(); }); mk = [];
  }
  function khung(m) {
    var b = new ml.LngLatBounds(GHIM, GHIM);
    if (m) { (m.net || []).forEach(function (q) { b.extend(q); }); if (m.diem) b.extend(m.diem); }
    else data.muc.forEach(function (x) { if (!x.gan) return; (x.net || []).forEach(function (q) { b.extend(q); }); if (x.diem) b.extend(x.diem); });
    return b;
  }
  function fit(m, dur) {
    map.fitBounds(khung(m), { padding: narrow() ? { top: 120, bottom: 330, left: 40, right: 40 } : { top: 90, bottom: 100, left: 400, right: 120 }, pitch: 0, bearing: 0, duration: dur, maxZoom: 16 });
  }
  function chon(id, bay) {
    sel = sel === id ? null : id;
    var m = data.muc.filter(function (x) { return x.id === sel; })[0];
    if (map.getLayer('ht-net')) { map.setPaintProperty('ht-net', 'line-width', ['case', ['==', ['get', 'id'], sel || ''], 8, 5]); map.setPaintProperty('ht-net-vien', 'line-width', ['case', ['==', ['get', 'id'], sel || ''], 13, 9]); }
    mk.forEach(function (x) { var e = x.getElement(); if (e.dataset.id) e.classList.toggle('on', e.dataset.id === sel); });
    body.querySelectorAll('.ht-it').forEach(function (it) {
      var on = it.dataset.id === sel; it.classList.toggle('on', on);
      if (on && it.scrollIntoView) it.scrollIntoView({ block: 'nearest' });
    });
    askDc();
    if (m && (m.net || m.diem) && m.gan) fit(m, 1000);
    else if (!m) fit(null, 900);
  }
  function render() {
    var TT = data.trang_thai;
    var h = '<h3>Hạ tầng</h3><p class="sub">Hiện trạng và quy hoạch quanh dự án. Mỗi mục ghi quy mô, tiến độ và nguồn báo chí. Bấm một mục để xem trên bản đồ.</p>';
    h += '<div class="ht-leg">' + Object.keys(TT).map(function (k) { return '<span><i style="background:' + TT[k][1] + '"></i>' + esc(TT[k][0]) + '</span>'; }).join('') + '</div>';
    var nhom = [['Sát dự án', true], ['Kết nối vùng', false]];
    nhom.forEach(function (g) {
      h += '<h4 class="ht-h">' + g[0] + '</h4>';
      data.muc.filter(function (m) { return !!m.gan === g[1]; }).forEach(function (m) {
        var km = m.net ? ganNhat(m.net).km : (m.diem ? kmDiem(m.diem) : null);
        h += '<div class="ht-it" data-id="' + m.id + '"><button type="button" class="ht-hd"><span class="ht-tt" style="background:' + TT[m.tt][1] + '">' + esc(TT[m.tt][0]) + '</span><b>' + esc(m.ten) + '</b>' +
          (km !== null && m.gan ? '<em>Cách dự án ' + vn1(km) + ' km chim bay</em>' : '') + '</button><div class="ht-bd">' +
          '<dl><div><dt>Quy mô</dt><dd>' + esc(m.quy_mo) + '</dd></div><div><dt>Tiến độ</dt><dd>' + esc(m.tien_do) + '</dd></div><div><dt>Với dự án</dt><dd>' + esc(m.y_nghia) + '</dd></div></dl>' +
          '<p class="ht-ng">Nguồn</p><ul class="ht-src">' + m.nguon.map(function (s) { return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.ten) + '</a>' + (s.ngay ? ' <small>' + esc(s.ngay) + '</small>' : '') + '</li>'; }).join('') + '</ul>' +
          (m.nguon_net ? '<p class="ht-note">' + esc(m.nguon_net) + '</p>' : '') + (m.nguon_diem ? '<p class="ht-note">Điểm trên bản đồ: ' + esc(m.nguon_diem) + '</p>' : '') +
          '</div></div>';
      });
    });
    h += '<p class="foot">' + esc(data.cdt) + ' ' + esc(data.ghi_chu) + ' Khoảng cách tính theo đường chim bay từ ghim dự án.</p>';
    body.innerHTML = h;
    body.querySelectorAll('.ht-hd').forEach(function (b) { b.addEventListener('click', function () { chon(b.parentNode.dataset.id, true); }); });
  }
  return {
    vao: function () {
      open = true; ctx.closeCard(); ctx.resetXem();
      (data ? Promise.resolve(data) : fetch('data/ha-tang.json').then(function (r) { return r.json(); })).then(function (d) {
        data = d; if (!open) return; sel = null; render(); veBanDo(); fit(null, 1300);
      });
    },
    thoat: function () { open = false; sel = null; boBanDo(); }
  };
}
