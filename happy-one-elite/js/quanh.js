/* Lop quanh du an, lay tu vector tile OpenFreeMap (OpenStreetMap): diem tien ich (lop poi), icon tu ve bang canvas theo nhom, chi hien tu zoom 15, re hoac bam thi hien ten.
   Khong ve nha khoi 3D nao quanh du an (Nhung khong muon, 04/12/2026). */
var NHOM = {
  'giao-duc': { mau: '#4a86bd', ten: 'Trường học', lop: ['school', 'college', 'kindergarten', 'library'] },
  'y-te': { mau: '#d0608f', ten: 'Y tế', lop: ['hospital', 'doctors', 'dentist', 'pharmacy'] },
  'tai-chinh': { mau: '#3a8f84', ten: 'Ngân hàng, ATM', lop: ['bank', 'atm'] },
  'cho': { mau: '#d29a2e', ten: 'Chợ, siêu thị, cửa hàng', lop: ['grocery'] },
  'an-uong': { mau: '#d4763c', ten: 'Ăn uống, cà phê', lop: ['restaurant', 'cafe', 'fast_food', 'bakery'] },
  'cong-vien': { mau: '#5a9a62', ten: 'Công viên, thể thao', lop: ['park', 'playground', 'garden', 'pitch', 'swimming_pool', 'sports_centre'] },
  'tho-tu': { mau: '#8068a8', ten: 'Nơi thờ tự', lop: ['place_of_worship'] },
  'hanh-chinh': { mau: '#6b7a93', ten: 'Hành chính, công an, bưu điện', lop: ['town_hall', 'police', 'post', 'fire_station'] }
};

function glyph(ctx, k) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  if (k === 'y-te') { ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke(); }
  else if (k === 'giao-duc') { ctx.moveTo(-10, -2); ctx.lineTo(0, -8); ctx.lineTo(10, -2); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(-5, 2); ctx.lineTo(-5, 7); ctx.quadraticCurveTo(0, 10, 5, 7); ctx.lineTo(5, 2); ctx.stroke(); }
  else if (k === 'tai-chinh') { ctx.moveTo(-9, -3); ctx.lineTo(0, -9); ctx.lineTo(9, -3); ctx.closePath(); ctx.fill(); ctx.beginPath(); [-6, 0, 6].forEach(function (x) { ctx.moveTo(x, -1); ctx.lineTo(x, 6); }); ctx.moveTo(-9, 9); ctx.lineTo(9, 9); ctx.stroke(); }
  else if (k === 'cho') { ctx.rect(-8, -3, 16, 12); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -3, 4.5, Math.PI, 0); ctx.stroke(); }
  else if (k === 'an-uong') { ctx.moveTo(-5, -9); ctx.lineTo(-5, 9); ctx.moveTo(-9, -9); ctx.lineTo(-9, -2); ctx.quadraticCurveTo(-9, 1, -5, 1); ctx.quadraticCurveTo(-1, 1, -1, -2); ctx.lineTo(-1, -9); ctx.moveTo(6, 9); ctx.lineTo(6, -9); ctx.quadraticCurveTo(10, -6, 9, 2); ctx.lineTo(6, 2); ctx.stroke(); }
  else if (k === 'cong-vien') { ctx.arc(0, -3, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 9); ctx.stroke(); }
  else if (k === 'tho-tu') { ctx.moveTo(0, -10); ctx.lineTo(8, -2); ctx.lineTo(-8, -2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.rect(-6, -1, 12, 9); ctx.stroke(); }
  else if (k === 'hanh-chinh') { ctx.moveTo(-8, 8); ctx.lineTo(-8, -6); ctx.lineTo(8, -6); ctx.lineTo(8, 8); ctx.moveTo(-8, 8); ctx.lineTo(8, 8); ctx.moveTo(-3, 0); ctx.lineTo(3, 0); ctx.moveTo(0, -3); ctx.lineTo(0, 3); ctx.stroke(); }
  else { ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill(); }
}
function icon(k) {
  var S = 96, c = document.createElement('canvas'); c.width = c.height = S;
  var x = c.getContext('2d'); x.translate(S / 2, S / 2);
  x.shadowColor = 'rgba(40,20,26,.45)'; x.shadowBlur = 10; x.shadowOffsetY = 4;
  x.beginPath(); x.arc(0, 0, 38, 0, Math.PI * 2); x.fillStyle = NHOM[k].mau; x.fill();
  x.shadowColor = 'transparent'; x.lineWidth = 5; x.strokeStyle = '#fff'; x.stroke();
  x.save(); x.scale(2.35, 2.35); glyph(x, k); x.restore();
  return x.getImageData(0, 0, S, S);
}

export function initQuanh(o) {
  var MOB = window.innerWidth < 720 ? 0.86 : 1; // dien thoai nho hon, khoang 24 px
  var map = o.map, ml = o.maplibregl;
  var before = map.getLayer('tang') ? 'tang' : undefined;

  // Nha khoi 3D quanh du an da bo (Nhung khong muon, 04/12/2026): ban do quanh du an de phang, chi toa Happy One Elite la 3D.

  // ---- poi ----
  var keys = Object.keys(NHOM);
  keys.forEach(function (k) { map.addImage('poi-' + k, icon(k), { pixelRatio: 2 }); });
  var cls = ['get', 'class'];
  var grp = ['case'];
  keys.forEach(function (k) { grp.push(['in', cls, ['literal', NHOM[k].lop]]); grp.push(k); });
  grp.push(['all', ['==', cls, 'shop'], ['in', ['get', 'subclass'], ['literal', ['mall', 'convenience', 'supermarket']]]]); grp.push('cho');
  grp.push(['all', ['==', cls, 'office'], ['==', ['get', 'subclass'], 'government']]); grp.push('hanh-chinh');
  grp.push('');
  var ranhGeom = null;
  var sortKey = ['match', grp, 'y-te', 0, 'giao-duc', 1, 'tai-chinh', 2, 'cho', 3, 'tho-tu', 4, 'hanh-chinh', 5, 'cong-vien', 6, 7];
  function addPoi() {
    var flt = ['!=', grp, ''];
    if (ranhGeom) flt = ['all', flt, ['!', ['within', { type: 'Feature', properties: {}, geometry: ranhGeom }]]];
    map.addLayer({
      id: 'quanh-poi', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 13, filter: flt,
      layout: {
        'icon-image': ['concat', 'poi-', grp], 'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.74 * MOB, 16, 0.86 * MOB, 19, 1.02 * MOB],
        'icon-allow-overlap': false, 'icon-padding': 4, 'symbol-sort-key': sortKey
      },
      paint: { 'icon-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 13.4, 1] }
    });
    map.addLayer({
      id: 'quanh-poi-hover', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 13, filter: ['==', ['get', 'class'], '__none__'],
      layout: { 'icon-image': ['concat', 'poi-', grp], 'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.92 * MOB, 16, 1.08 * MOB, 19, 1.28 * MOB], 'icon-allow-overlap': true, 'icon-ignore-placement': true }
    });
    bind();
  }
  fetch('data/ranh-dat.geojson').then(function (r) { return r.json(); }).then(function (r) { ranhGeom = (r.features ? r.features[0].geometry : r.geometry); }).catch(function () {}).then(addPoi);

  function bind() {
    var tip = document.createElement('div'); tip.className = 'q-tip'; tip.hidden = true; document.body.appendChild(tip);
    var pop = null, hov = null;
    function nameOf(f) { var p = f.properties; return p.name || p['name:vi'] || p['name:latin'] || ''; }
    function groupOf(f) {
      var c = f.properties['class'];
      for (var i = 0; i < keys.length; i++) if (NHOM[keys[i]].lop.indexOf(c) >= 0) return keys[i];
      if (c === 'shop') return 'cho'; if (c === 'office') return 'hanh-chinh'; return '';
    }
    function km(ll) {
      var g = o.GHIM, la = g[1] * Math.PI / 180, dx = (ll[0] - g[0]) * 111320 * Math.cos(la), dy = (ll[1] - g[1]) * 111320, d = Math.hypot(dx, dy);
      return d < 1000 ? 'Cách dự án khoảng ' + Math.round(d / 10) * 10 + ' m (đường chim bay)' : 'Cách dự án khoảng ' + (d / 1000).toFixed(1).replace('.', ',') + ' km (đường chim bay)';
    }
    function setHover(f) {
      var key = f ? f.properties['class'] + '|' + nameOf(f) : null;
      if (key === hov) return; hov = key;
      map.setFilter('quanh-poi-hover', f ? ['all', ['==', ['get', 'class'], f.properties['class']], ['==', ['coalesce', ['get', 'name'], ''], nameOf(f)]] : ['==', ['get', 'class'], '__none__']);
    }
    map.on('mousemove', 'quanh-poi', function (e) {
      if (document.body.classList.contains('poi-off')) return;
      var f = e.features && e.features[0]; if (!f) return;
      var g = NHOM[groupOf(f)], n = nameOf(f);
      tip.textContent = '';
      var b = document.createElement('b'); b.textContent = n || (g ? g.ten : 'Tiện ích'); tip.appendChild(b);
      if (n && g) { var sp = document.createElement('span'); sp.textContent = g.ten; tip.appendChild(sp); }
      tip.hidden = false; tip.style.left = e.originalEvent.clientX + 'px'; tip.style.top = e.originalEvent.clientY + 'px';
      setHover(f); map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'quanh-poi', function () { tip.hidden = true; setHover(null); });
    map.on('click', 'quanh-poi', function (e) {
      if (document.body.classList.contains('poi-off')) return;
      var f = e.features && e.features[0]; if (!f) return;
      var g = NHOM[groupOf(f)], n = nameOf(f);
      if (pop) pop.remove();
      var h = document.createElement('div'); h.className = 'q-pop';
      var b = document.createElement('b'); b.textContent = n || (g ? g.ten : 'Tiện ích'); h.appendChild(b);
      if (g) { var sp = document.createElement('span'); sp.textContent = g.ten; h.appendChild(sp); }
      var d = document.createElement('small'); d.textContent = km(f.geometry.coordinates); h.appendChild(d);
      pop = new ml.Popup({ closeButton: false, offset: 22, maxWidth: '260px' }).setLngLat(f.geometry.coordinates).setDOMContent(h).addTo(map);
    });
    function tabOpa() {
      var t = document.body.dataset.tab, v = t === 'toa-nha' || t === 'nang' || t === 'thong-tin' ? 1 : (t === 'tien-ich' ? 0.3 : 0);
      ['quanh-poi', 'quanh-poi-hover'].forEach(function (id) { if (map.getLayer(id)) map.setPaintProperty(id, 'icon-opacity', id === 'quanh-poi' ? ['interpolate', ['linear'], ['zoom'], 13, 0, 13.4, v] : v); });
      if (v < 1) { tip.hidden = true; if (pop) { pop.remove(); pop = null; } }
      document.body.classList.toggle('poi-off', v < 1);
    }
    new MutationObserver(tabOpa).observe(document.body, { attributes: true, attributeFilter: ['data-tab'] });
  }
}
