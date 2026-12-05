/* Tab Tien ich: noi khu (so dung e-leaflet CDT, ghim 3D dung do cao tang) va ngoai khu 5 km (6 nhom).
   Du lieu: data/tien-ich.json (noi khu), data/ngoai-khu.json (ngoai khu), data/ket-noi.json (net duong OSRM). */
import { createGhim3D } from './ghim-3d.js';

export function initTienIch(ctx) {
  var map = ctx.map, ml = ctx.maplibregl, floors = ctx.floors, body = ctx.body, GHIM = ctx.GHIM;
  var $ = function (id) { return document.getElementById(id); };
  var narrow = function () { return window.innerWidth < 720; };
  function getJSON(u) { return fetch(u).then(function (r) { return r.json(); }); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function vn1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  var SLAB = 0.3;

  var ghim = createGhim3D({ map: map, maplibregl: ml, id: 'ti-g3' });
  var tip = document.createElement('div'); tip.className = 'q-tip'; tip.hidden = true; document.body.appendChild(tip);
  ghim.onHover(function (d, e) {
    if (!d) { tip.hidden = true; return; }
    var r = e.currentTarget.getBoundingClientRect();
    tip.textContent = d.so + '. ' + d.ten; tip.hidden = false; tip.style.left = (r.left + r.width / 2) + 'px'; tip.style.top = (r.top - 4) + 'px';
  });

  var noi = null, ngoai = null, kn = null, che = 'noi', tangSel = 0, soSel = null, open = false;
  var nkMk = [], nkSel = null;

  function tam() { var f = ctx.facade(); return f ? [f.info.lon0, f.info.lat0] : GHIM; }
  function enToLL(x, y) { var c = tam(), k = 111320; return [c[0] + x / (k * Math.cos(c[1] * Math.PI / 180)), c[1] + y / k]; }
  function nhomMau(id) { return (noi.nhom_mau[id] || ['', '#8e1b2e'])[1]; }

  // ---------------- khung chinh ----------------
  function render() {
    var h = '<h3>Tiện ích</h3><div class="sub-tabs ti-che">' +
      '<button type="button" data-c="noi" class="' + (che === 'noi' ? 'on' : '') + '">Nội khu</button>' +
      '<button type="button" data-c="ngoai" class="' + (che === 'ngoai' ? 'on' : '') + '">Ngoại khu 5 km</button></div><div id="ti-body"></div>';
    body.innerHTML = h;
    body.querySelectorAll('.ti-che button').forEach(function (b) {
      b.addEventListener('click', function () { if (che === b.dataset.c) return; che = b.dataset.c; donDep(); render(); });
    });
    document.body.classList.toggle('ti-ngoai', che === 'ngoai');
    if (che === 'noi') veNoi(); else veNgoai();
  }
  function donDep() {
    if (ctx.xemTang) ctx.xemTang(null);
    ghim.clear(); tip.hidden = true; soSel = null;
    nkMk.forEach(function (m) { m.remove(); }); nkMk = []; nkSel = null; map.off('move', askDc);
    ['nk-duong', 'nk-vong'].forEach(function (s) { if (map.getLayer(s)) map.removeLayer(s); });
    ['nk-duong-vien'].forEach(function (s) { if (map.getLayer(s)) map.removeLayer(s); });
    ['nk-duong', 'nk-vong'].forEach(function (s) { if (map.getSource(s)) map.removeSource(s); });
    var lb = $('ti-lb'); if (lb) lb.hidden = true;
  }

  // ---------------- noi khu ----------------
  function veNoi() {
    var tb = $('ti-body');
    var h = '<p class="sub">Số và tên đúng theo e-leaflet chủ đầu tư. Chọn tầng để bóc toà tới đó, bấm số trên mô hình hoặc trong danh sách để xem chi tiết.</p><div class="ti-tang">';
    noi.nhom.forEach(function (g, i) {
      var n = g.muc.length, gh = g.muc.filter(function (m) { return m.x !== undefined; }).length;
      h += '<button type="button" data-g="' + i + '" class="' + (i === tangSel ? 'on' : '') + '"><b>' + esc(g.ten) + '</b><span>' + esc(g.mo_ta) + '</span><em>' + n + ' mục · ' + gh + ' ghim</em></button>';
    });
    h += '</div><div class="ti-leg">' + Object.keys(noi.nhom_mau).map(function (k) { return '<span><i style="background:' + noi.nhom_mau[k][1] + '"></i>' + esc(noi.nhom_mau[k][0]) + '</span>'; }).join('') + '</div>';
    h += '<div id="ti-chi" class="ti-chi" hidden></div><ul class="ti2" id="ti-ds"></ul>' +
      '<p class="foot">' + esc(noi.nguon) + ' Vị trí ghim đọc từ ảnh mặt bằng tiện ích và khớp vào mặt bằng điển hình, sai số vài mét. Một số mục e-leaflet không đánh số trên mặt bằng nên chỉ có trong danh sách.</p>';
    tb.innerHTML = h;
    tb.querySelectorAll('.ti-tang button').forEach(function (b) { b.addEventListener('click', function () { chonTang(+b.dataset.g, true); }); });
    chonTang(tangSel, true);
  }
  function chonTang(i, bay) {
    tangSel = i; soSel = null;
    var g = noi.nhom[i];
    body.querySelectorAll('.ti-tang button').forEach(function (b) { b.classList.toggle('on', +b.dataset.g === i); });
    var fl = floors.filter(function (f) { return f.ten === g.tang; })[0];
    // tang 1: khong cat toa (mat cat phu xam len nen), an khoi thap, hien tang 1 dung 3D theo mat bang
    // tang 12A, 26: cat toa toi tang do roi trai mat bang CDT dung 3D len mat cat (thay san xam)
    if (ctx.xemTang) ctx.xemTang(null);
    var t1 = g.tang === '1' && ctx.xemTang && ctx.xemTang('1', 0);
    if (!t1) { if (fl) ctx.selectFloor(fl.i, { silent: true, both: true }); if ((g.tang === '12A' || g.tang === '26') && ctx.xemTang && fl) ctx.xemTang(g.tang, fl.base + SLAB); }
    // danh sach: muc chinh, muc con thut vao
    var l = '';
    g.muc.forEach(function (m) {
      var co = m.x !== undefined;
      l += '<li data-so="' + esc(m.so) + '" class="' + (m.cha ? 'con ' : '') + (co ? 'pin' : 'nopin') + '"><i style="background:' + nhomMau(m.nhom) + '">' + esc(m.so) + '</i><span>' + esc(m.ten) + '</span>' + (co ? '' : '<em>chưa ghim</em>') + '</li>';
    });
    $('ti-ds').innerHTML = l;
    $('ti-ds').querySelectorAll('li').forEach(function (li) { li.addEventListener('click', function () { chonMuc(li.dataset.so, true); }); });
    $('ti-chi').hidden = true;
    var san = t1 ? 0 : (fl ? fl.base + SLAB : 0);
    var list = [];
    var da = [];
    g.muc.forEach(function (m) {
      if (m.x === undefined) return;
      // ghim sat nhau (duoi 6 m) thi xep tang que cao dan de so khong chong len nhau
      var gan = da.filter(function (q) { return Math.hypot(q[0] - m.x, q[1] - m.y) < 6; }).length; da.push([m.x, m.y]);
      list.push({ so: m.so, ten: m.ten, ll: enToLL(m.x, m.y), san: san, que: (m.cha ? g.cao_ghim * 0.75 : g.cao_ghim + 1.4) + gan * 3, mau: nhomMau(m.nhom), con: !!m.cha });
    });
    // hai mui ten huong nhu tren mat bang CDT, dat cach tam hai thap 78 m o cao do san
    // (gan: diem cach 12 m cung huong, de tinh chieu mui ten tren man hinh khi diem 78 m lot ra ngoai khung)
    var c0 = tam();
    (noi.huong || []).forEach(function (h) {
      var r = h.az * Math.PI / 180, sn = Math.sin(r), cs = Math.cos(r);
      list.push({ kieu: 'huong', so: 'h' + h.az, ten: h.ten, ll: enToLL(78 * sn, 78 * cs), gan: enToLL(12 * sn, 12 * cs), goc: c0, san: san, que: 0 });
    });
    ghim.set(list);
    if (bay) {
      var t = g.tang === '1', pitch = t ? 48 : 55, br = map.getBearing(), sh = san * Math.tan(pitch * Math.PI / 180);
      // dua tam camera ra phia truoc mot doan bang do cao san x tan(pitch) de mat san dang xem nam giua man hinh
      var c = enToLL(sh * Math.sin(br * Math.PI / 180), sh * Math.cos(br * Math.PI / 180));
      map.easeTo({ center: c, zoom: narrow() ? (t ? 16.7 : 17.4) : (t ? 17.55 : (g.tang === '12A' ? 18.7 : 18.25)), pitch: pitch, bearing: br, padding: narrow() ? { top: 0, bottom: 300, left: 0, right: 60 } : { top: 0, bottom: 0, left: 340, right: 70 }, duration: 1100 });
    }
  }
  function chonMuc(so, bay) {
    var g = noi.nhom[tangSel], m = g.muc.filter(function (x) { return x.so === so; })[0]; if (!m) return;
    soSel = so; ghim.select(m.x !== undefined ? so : (m.cha || null));
    body.querySelectorAll('#ti-ds li').forEach(function (li) { li.classList.toggle('on', li.dataset.so === so); });
    var cha = m.cha ? g.muc.filter(function (x) { return x.so === m.cha; })[0] : null;
    var con = g.muc.filter(function (x) { return x.cha === so; });
    var ten = noi.nhom_mau[m.nhom] ? noi.nhom_mau[m.nhom][0] : '';
    var pxm = m.px || (cha && cha.px);
    var h = '<button type="button" class="ti-chi-x" aria-label="Đóng">×</button>' +
      '<p class="ti-chi-n"><b style="background:' + nhomMau(m.nhom) + '">' + esc(m.so) + '</b><span>' + esc(g.ten) + ' · ' + esc(ten) + '</span></p>' +
      '<h4>' + esc(m.ten) + '</h4>' +
      '<dl><div><dt>Vị trí</dt><dd>' + esc(m.vi_tri) + '</dd></div>' +
      (cha ? '<div><dt>Thuộc</dt><dd>' + esc(cha.so + ' ' + cha.ten) + '</dd></div>' : '') +
      (con.length ? '<div><dt>Gồm</dt><dd>' + con.map(function (c) { return esc(c.so + ' ' + c.ten); }).join('<br>') + '</dd></div>' : '') + '</dl>' +
      (m.them ? '<p class="ti-chi-t">' + esc(m.them) + '</p>' : '');
    if (pxm) {
      var W = g.anh_wh[0], H = g.anh_wh[1], Z = 2.2, bw = 296, bh = 150;
      var bx = Math.max(Math.min(bw / 2 - pxm[0] * bw / W * Z, 0), bw - bw * Z), by = Math.max(Math.min(bh / 2 - pxm[1] * bw / W * Z, 0), bh - H * bw / W * Z);
      var rx = bx + pxm[0] * bw / W * Z, ry = by + pxm[1] * bw / W * Z;
      h += '<button type="button" class="ti-crop" style="background-image:url(' + g.anh + ');background-size:' + (bw * Z) + 'px auto;background-position:' + bx.toFixed(1) + 'px ' + by.toFixed(1) + 'px">' +
        '<i style="left:' + rx.toFixed(1) + 'px;top:' + ry.toFixed(1) + 'px"></i><span>Vị trí trên mặt bằng ' + esc(g.ten.toLowerCase()) + ' · bấm để phóng to</span></button>';
    }
    var chi = $('ti-chi'); chi.innerHTML = h; chi.hidden = false;
    chi.querySelector('.ti-chi-x').addEventListener('click', function () { chi.hidden = true; soSel = null; ghim.select(null); body.querySelectorAll('#ti-ds li').forEach(function (li) { li.classList.remove('on'); }); });
    var cb = chi.querySelector('.ti-crop'); if (cb) cb.addEventListener('click', function () { moAnh(g, pxm, m.so + ' ' + m.ten); });
    if (chi.scrollIntoView) chi.scrollIntoView({ block: 'nearest' });
    if (bay && m.x !== undefined) map.easeTo({ center: enToLL(m.x, m.y), duration: 700 });
  }
  function moAnh(g, px, cap) {
    var lb = $('ti-lb');
    if (!lb) {
      lb = document.createElement('div'); lb.id = 'ti-lb'; lb.className = 'lightbox ti-lb'; lb.hidden = true;
      lb.innerHTML = '<div class="ti-lb-w"><img alt=""><i></i></div><p></p>';
      lb.addEventListener('click', function () { lb.hidden = true; });
      document.body.appendChild(lb);
    }
    lb.querySelector('img').src = g.anh; lb.querySelector('p').textContent = cap + ' · ' + g.ten + ' (mặt bằng tiện ích theo e-leaflet, ảnh minh hoạ)';
    var r = lb.querySelector('i'); r.style.left = (px[0] / g.anh_wh[0] * 100) + '%'; r.style.top = (px[1] / g.anh_wh[1] * 100) + '%';
    lb.hidden = false;
  }
  ghim.onPick(function (so) { chonMuc(so, false); });

  // ---------------- ngoai khu ----------------
  function vong(km) {
    var pts = [], lat = GHIM[1] * Math.PI / 180;
    for (var i = 0; i <= 96; i++) { var a = i / 96 * 2 * Math.PI; pts.push([GHIM[0] + km * Math.sin(a) / (111.32 * Math.cos(lat)), GHIM[1] + km * Math.cos(a) / 111.32]); }
    return pts;
  }
  function veNgoai() {
    ctx.closeCard(); ctx.resetXem();
    var d = ngoai, tb = $('ti-body');
    var co = d.diem.filter(function (p) { return p.lat !== undefined; });
    var chua = d.diem.filter(function (p) { return p.lat === undefined; });
    var trong5 = co.filter(function (p) { return p.thang_km <= d.ban_kinh_km; }).length;
    var h = '<p class="sub">' + trong5 + ' điểm đã ghim trong bán kính ' + d.ban_kinh_km + ' km, chia 6 nhóm. Bấm một dòng để xem đường đi.</p><div class="nk">';
    d.nhom.forEach(function (g) {
      var a = co.filter(function (p) { return p.nhom === g.id; }).sort(function (x, y) { return x.thang_km - y.thang_km; });
      var b = chua.filter(function (p) { return p.nhom === g.id; });
      h += '<h4><i style="background:' + g.mau + '"></i>' + esc(g.ten) + ' <em>' + a.length + (b.length ? ' + ' + b.length + ' chưa ghim' : '') + '</em></h4>';
      a.forEach(function (p) {
        h += '<button type="button" class="nk-row" data-id="' + p.id + '"><span>' + esc(p.ten) + '<small>Đường chim bay ' + vn1(p.thang_km) + ' km' + (p.thang_km > d.ban_kinh_km ? ' (ngoài ' + d.ban_kinh_km + ' km)' : '') + (p.cdt_phut ? ' · CĐT: ' + p.cdt_phut + ' phút' : '') + (p.can_kiem ? ' · cần kiểm vị trí' : '') + '</small></span><em>' + vn1(p.km) + ' km<br>' + p.phut + ' phút</em></button>';
      });
      b.forEach(function (p) {
        h += '<div class="nk-row nk-chua"><span>' + esc(p.ten) + '<small>Chưa dò toạ độ, chưa đo đường</small></span><em>CĐT: ' + p.cdt_phut + ' phút</em></div>';
      });
      if (!a.length && !b.length) h += '<p class="nk-trong">Chưa có điểm.</p>';
    });
    h += '</div><p class="foot">Toạ độ: Nominatim / OpenStreetMap. Quãng đường: OSRM, ô tô, đo từ ghim dự án. Số phút tính từ quãng đường: 30 km/giờ cho 20 km đầu, 50 km/giờ cho phần còn lại, làm tròn lên, chưa tính kẹt xe. "CĐT" là số phút chủ đầu tư công bố trong e-leaflet, giữ nguyên theo nguồn. Điểm "chưa ghim" có trong e-leaflet nhưng chưa dò được toạ độ, sẽ bổ sung bằng công cụ dò trên máy.</p>';
    tb.innerHTML = h;
    tb.querySelectorAll('.nk-row[data-id]').forEach(function (b) { b.addEventListener('click', function () { chonNK(b.dataset.id); }); });
    // ban do: vong 5 km, cham cac diem, ghim du an
    var empty = { type: 'FeatureCollection', features: [] };
    map.addSource('nk-vong', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: vong(d.ban_kinh_km) } } });
    map.addLayer({ id: 'nk-vong', type: 'line', source: 'nk-vong', paint: { 'line-color': '#8e1b2e', 'line-width': 1.6, 'line-dasharray': [3, 2], 'line-opacity': 0.75 } });
    map.addSource('nk-duong', { type: 'geojson', data: empty });
    map.addLayer({ id: 'nk-duong-vien', type: 'line', source: 'nk-duong', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': 8 } });
    map.addLayer({ id: 'nk-duong', type: 'line', source: 'nk-duong', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#8e1b2e', 'line-width': 4.5 } });
    var mau = {}; d.nhom.forEach(function (g) { mau[g.id] = g.mau; });
    co.forEach(function (p) {
      var e = document.createElement('button'); e.type = 'button'; e.className = 'nk-mk'; e.dataset.id = p.id; e.dataset.k = p.thang_km; e.title = p.ten;
      e.innerHTML = '<i style="background:' + mau[p.nhom] + '"></i><span>' + esc(p.ten) + '</span>';
      e.addEventListener('click', function (ev) { ev.stopPropagation(); chonNK(p.id); });
      nkMk.push(new ml.Marker({ element: e, anchor: 'left', offset: [-7, 0] }).setLngLat([p.lon, p.lat]).addTo(map));
    });
    var s = document.createElement('div'); s.className = 'nk-self'; s.innerHTML = '<i></i><span>Happy One Elite</span>';
    nkMk.push(new ml.Marker({ element: s, anchor: 'bottom' }).setLngLat(GHIM).addTo(map));
    var r = new ml.Marker({ element: (function () { var x = document.createElement('div'); x.className = 'kn-ring'; x.textContent = d.ban_kinh_km + ' km'; return x; })(), anchor: 'bottom' }).setLngLat(vong(d.ban_kinh_km)[0]).addTo(map);
    nkMk.push(r);
    tongQuan(1300); map.on('move', askDc); setTimeout(askDc, 1400);
  }
  var dcRaf = 0;
  function declutter() {
    dcRaf = 0; if (che !== 'ngoai' || !nkMk.length) return;
    var kept = [], els = nkMk.map(function (m) { return m.getElement(); }).filter(function (e) { return e.classList.contains('nk-mk'); });
    els.sort(function (a, b) { return (b.dataset.id === nkSel) - (a.dataset.id === nkSel) || (+a.dataset.k) - (+b.dataset.k); });
    var self = document.querySelector('.nk-self span'); if (self) kept.push(self.getBoundingClientRect());
    els.forEach(function (e) {
      e.classList.remove('nolab'); var r = e.querySelector('span').getBoundingClientRect(), hit = false;
      for (var i = 0; i < kept.length; i++) { var q = kept[i]; if (r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 1 && r.bottom > q.top - 1) { hit = true; break; } }
      if (hit) e.classList.add('nolab'); else kept.push(r);
    });
  }
  function askDc() { if (!dcRaf) dcRaf = requestAnimationFrame(declutter); }
  function tongQuan(dur) {
    var v = vong(ngoai.ban_kinh_km), b = new ml.LngLatBounds(v[0], v[0]); v.forEach(function (q) { b.extend(q); });
    map.fitBounds(b, { padding: narrow() ? { top: 120, bottom: 320, left: 20, right: 20 } : { top: 70, bottom: 90, left: 380, right: 60 }, pitch: 0, bearing: 0, duration: dur });
  }
  function chonNK(id) {
    var p = ngoai.diem.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    nkSel = id;
    body.querySelectorAll('.nk-row[data-id]').forEach(function (r) { r.classList.toggle('on', r.dataset.id === id); });
    nkMk.forEach(function (m) { var e = m.getElement(); if (e.dataset.id) e.classList.toggle('on', e.dataset.id === id); }); askDc();
    var k = p.duong ? p : (kn && kn.diem.filter(function (x) { return x.id === p.kn; })[0]);
    var line = [];
    if (k && k.duong) {
      var best = 0, bd = 1e9; k.duong.forEach(function (q, i) { var dd = Math.hypot(q[0] - p.lon, q[1] - p.lat); if (dd < bd) { bd = dd; best = i; } });
      line = k.duong.slice(0, best + 1); line.push([p.lon, p.lat]);
    }
    map.getSource('nk-duong').setData(line.length ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } } : { type: 'FeatureCollection', features: [] });
    var b = new ml.LngLatBounds(GHIM, GHIM); b.extend([p.lon, p.lat]); line.forEach(function (q) { b.extend(q); });
    map.fitBounds(b, { padding: narrow() ? { top: 140, bottom: 330, left: 50, right: 50 } : { top: 110, bottom: 120, left: 400, right: 160 }, pitch: 0, bearing: 0, duration: 1100, maxZoom: 16 });
  }

  return {
    vao: function () {
      open = true;
      var need = [noi ? noi : getJSON('data/tien-ich.json'), ngoai ? ngoai : getJSON('data/ngoai-khu.json'), kn ? kn : getJSON('data/ket-noi.json')];
      Promise.all(need).then(function (r) { noi = r[0]; ngoai = r[1]; kn = r[2]; if (open) render(); });
    },
    thoat: function () { open = false; donDep(); document.body.classList.remove('ti-ngoai'); }
  };
}
