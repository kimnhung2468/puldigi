/* Cac tab: Toa nha, Tien ich, Ket noi, Ha tang, Nang, Thu vien. Dung ctx tu app.js. */
import { initMatBang } from './mat-bang.js';
import { initTienIch } from './tien-ich.js';
import { initHaTang } from './ha-tang.js';
import { initChiDuong } from './chi-duong.js';
import { HUONG8 } from './can-nang.js';
export function initTabs(ctx) {
  'use strict';
  var map = ctx.map, ml = ctx.maplibregl, GHIM = ctx.GHIM, floors = ctx.floors, CN = ctx.CN;
  var $ = function (id) { return document.getElementById(id); };
  var tabs = $('tabs'), panel = $('panel'), body = $('panel-body'), cur = 'toa-nha';
  var narrow = function () { return window.innerWidth < 720; };
  function getJSON(u) { return fetch(u).then(function (r) { return r.json(); }); }
  function vn1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var camPad = function () { return narrow() ? { top: 110, bottom: Math.min(panel.offsetHeight, 330) + 200, left: 90, right: 90 } : { top: 130, bottom: 210, left: 390, right: 140 }; };

  // ---------------- chuyen tab ----------------
  tabs.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab === 'mat-bang') { matBang.open(); return; }
    setTab(b.dataset.tab);
  });
  var matBang = initMatBang({ map: map, floors: floors, centre: function () { return tamThap(); }, selectFloor: ctx.selectFloor, resetXem: ctx.resetXem, toNha: function () { setTab('toa-nha'); } });
  $('panel-x').addEventListener('click', function () { setTab('toa-nha'); });

  function setTab(name) {
    if (name === cur) return;
    var prev = cur; cur = name;
    if (name !== 'tien-ich') map.easeTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 0 });
    tabs.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === name); });
    document.body.dataset.tab = name;
    if (prev === 'ket-noi') ketNoi.thoat();
    if (prev === 'tien-ich') tienIchM.thoat();
    if (prev === 'ha-tang') haTang.thoat();
    if (prev === 'chi-duong') chiDuong.thoat();
    if (prev === 'nang') nang.reset();
    if (prev === 'bang-can') ctx.bangCan.close();
    panel.hidden = name === 'toa-nha' || name === 'bang-can';
    body.innerHTML = '';
    if (name === 'tien-ich') tienIchM.vao();
    else if (name === 'ha-tang') haTang.vao();
    else if (name === 'ket-noi') { ctx.closeCard(); ctx.resetXem(); ketNoi.vao(); }
    else if (name === 'chi-duong') { ctx.closeCard(); ctx.resetXem(); chiDuong.vao(); }
    else if (name === 'nang') { ctx.closeCard(); ctx.resetXem(); nang.vao(); }
    else if (name === 'thong-tin') thongTin();
    else if (name === 'bang-can') { ctx.closeCard(); ctx.bangCan.open(); }
    if (name === 'toa-nha' && (prev === 'ket-noi' || prev === 'ha-tang' || prev === 'tien-ich' || prev === 'chi-duong')) ctx.flyHome();
  }
  document.body.dataset.tab = 'toa-nha';

  function tamThap() { var f = ctx.facade(); return f ? [f.info.lon0, f.info.lat0] : GHIM; }
  // ---------------- tien ich (noi khu + ngoai khu) va ha tang: module rieng ----------------
  var modCtx = { map: map, maplibregl: ml, floors: floors, body: body, GHIM: GHIM, facade: ctx.facade, selectFloor: ctx.selectFloor, xemTang: ctx.xemTang, closeCard: ctx.closeCard, resetXem: ctx.resetXem };
  var tienIchM = initTienIch(modCtx), haTang = initHaTang(modCtx), chiDuong = initChiDuong({ map: map, maplibregl: ml, body: body, GHIM: GHIM, narrow: narrow });

  // ---------------- ket noi ----------------
  var NHOM = [['y-te', 'Y tế'], ['giao-duc', 'Giáo dục'], ['mua-sam', 'Mua sắm'], ['giao-thong', 'Giao thông'], ['giai-tri', 'Giải trí'], ['moc', 'Mốc trung tâm']];
  var MAU = { 'y-te': '#e8705f', 'giao-duc': '#5aa9e6', 'mua-sam': '#f2b134', 'giao-thong': '#6cc08b', 'giai-tri': '#b58be0', 'moc': '#cfd6e4' };
  // ten ngan cho man hinh nho, chi viet gon lai ten co san
  var NGAN = { 'bv-thu-duc': 'BV Thủ Đức', 'bv-hoan-my': 'BV Hoàn Mỹ', 'thpt-nguyen-huu-huan': 'THPT Nguyễn Hữu Huân', 'dhqg': 'ĐH Quốc gia', 'vincom-thu-duc': 'Vincom Thủ Đức',
    'cho-dau-moi': 'Chợ đầu mối', 'ben-xe-mien-dong': 'Bến xe Miền Đông', 'tan-son-nhat': 'Tân Sơn Nhất', 'long-thanh': 'Sân bay Long Thành', 'golf-song-be': 'Golf Sông Bé',
    'bv-hanh-phuc': 'BV Hạnh Phúc', 'depot-hbp': 'Depot Metro', 'ubnd-tam-binh': 'UBND Tam Bình', 'thcs-tam-binh': 'THCS Tam Bình', 'th-tam-binh': 'TH Tam Bình' };
  var BAND = [['a', 'Đến 5 phút', 0, 5], ['b', '6 đến 10 phút', 6, 10], ['c', '11 đến 20 phút', 11, 20], ['d', 'Trên 20 phút', 21, 1e9]];
  var nhomTen = function (id) { return (NHOM.filter(function (g) { return g[0] === id; })[0] || [0, ''])[1]; };
  var ketNoi = (function () {
    var data = null, cards = [], active = null, startMk = null, ringMk = [], bar = null, info = null, arrowBox = null, on = { a: true, b: true, c: true, d: true }, listening = false, pend = 0;
    function bandOf(phut) { return BAND.filter(function (b) { return phut >= b[2] && phut <= b[3]; })[0][0]; }
    function circle(km) {
      var pts = [], lat = GHIM[1] * Math.PI / 180;
      for (var i = 0; i <= 90; i++) { var a = i / 90 * 2 * Math.PI; pts.push([GHIM[0] + km * Math.sin(a) / (111.32 * Math.cos(lat)), GHIM[1] + km * Math.cos(a) / 111.32]); }
      return pts;
    }
    function ensureLayers() {
      if (map.getSource('kn-duong')) return;
      var empty = { type: 'FeatureCollection', features: [] };
      map.addSource('kn-duong', { type: 'geojson', data: empty });
      map.addSource('kn-vong', { type: 'geojson', data: { type: 'FeatureCollection', features: [2, 5, 10].map(function (k) { return { type: 'Feature', properties: { km: k }, geometry: { type: 'LineString', coordinates: circle(k) } }; }) } });
      map.addLayer({ id: 'kn-vong', type: 'line', source: 'kn-vong', layout: { visibility: 'none' }, paint: { 'line-color': '#8e1b2e', 'line-opacity': 0.38, 'line-width': 1.3 } }, 'dem-tint');
      map.addLayer({ id: 'kn-duong-vien', type: 'line', source: 'kn-duong', layout: { 'line-join': 'round', 'line-cap': 'round', visibility: 'none' }, paint: { 'line-color': '#ffffff', 'line-width': 8.5, 'line-opacity': 0.95 } }, 'dem-tint');
      map.addLayer({ id: 'kn-duong', type: 'line', source: 'kn-duong', layout: { 'line-join': 'round', 'line-cap': 'round', visibility: 'none' }, paint: { 'line-color': '#8e1b2e', 'line-width': 4.5 } }, 'dem-tint');
    }
    function setVis(v) { ['kn-vong', 'kn-duong-vien', 'kn-duong'].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v); }); }
    function clearRoute() { active = null; if (map.getSource('kn-duong')) map.getSource('kn-duong').setData({ type: 'FeatureCollection', features: [] }); }
    function bearingTo(p) {
      var c = Math.cos(GHIM[1] * Math.PI / 180), E = (p.lon - GHIM[0]) * c, N = p.lat - GHIM[1];
      return (Math.atan2(E, N) * 180 / Math.PI + 360) % 360;
    }
    // goc nhin flycam: lui ra, nhin cheo tu du an ve phia Landmark 81
    function overview(dur) {
      var lm = data && data.diem.filter(function (x) { return x.id === 'landmark-81'; })[0];
      var b = lm ? bearingTo(lm) : 195, d = narrow() ? 3.2 : 3.6, la = GHIM[1] * Math.PI / 180;
      var c = [GHIM[0] + d * Math.sin(b * Math.PI / 180) / (111.32 * Math.cos(la)), GHIM[1] + d * Math.cos(b * Math.PI / 180) / 111.32];
      map.easeTo({ center: c, zoom: narrow() ? 11.9 : 12.5, pitch: 58, bearing: b, padding: narrow() ? { top: 150, bottom: 340, left: 0, right: 0 } : { top: 0, bottom: 60, left: 330, right: 0 }, duration: dur === undefined ? 1800 : dur, essential: true });
    }
    // ---- the vien thuoc ----
    function makeCard(p) {
      var el = document.createElement('div'); el.className = 'kn-card'; el.dataset.id = p.id;
      el.innerHTML = '<u class="kn-stem"></u><i class="kn-g"></i><button type="button" class="kn-pill"><b class="kn-d" style="background:' + (MAU[p.nhom] || '#fff') + '"></b><span class="kn-n">' + esc(p.ten) + '</span><span class="kn-s">' + esc(NGAN[p.id] || p.ten) + '</span><em>' + p.phut + ' phút</em></button>';
      el.querySelector('.kn-pill').addEventListener('click', function (e) { e.stopPropagation(); chon(p.id); });
      var mk = new ml.Marker({ element: el, anchor: 'center' }).setLngLat([p.lon, p.lat]).addTo(map);
      return { p: p, el: el, mk: mk, band: bandOf(p.phut), km: p.km, lvl: 0, shown: false, front: true };
    }
    function front(c) {
      try { var d = map.transform.lngLatToCameraDepth(new ml.LngLat(c.p.lon, c.p.lat), 0); return d >= 0 && d <= 1; } catch (e) { return true; }
    }
    function layout() {
      pend = 0;
      if (!cards.length) return;
      var W = window.innerWidth, H = window.innerHeight, mob = narrow();
      var bx = mob ? 4 : 350, bt = mob ? 150 : 8, bb = mob ? H - Math.min(panel.offsetHeight, 330) - 74 : H - 110;
      var ph = mob ? 22 : 26, step = ph + 7, levels = [];
      for (var i = 0; i < 6; i++) levels.push(26 + i * step);
      var placed = [];
      function hit(r) { return placed.some(function (q) { return r.x < q.x + q.w + 4 && r.x + r.w + 4 > q.x && r.y < q.y + q.h + 3 && r.y + r.h + 3 > q.y; }); }
      // du an dat truoc
      if (startMk) { var sp = map.project(GHIM); var se = startMk.getElement(), sw = se.querySelector('.kn-pill').offsetWidth; placed.push({ x: sp.x - sw / 2, y: sp.y - 64 - 34, w: sw, h: 34 }); se.style.setProperty('--h', '64px'); }
      var order = cards.slice().sort(function (a, b) { return (a === active ? -1 : 0) - (b === active ? -1 : 0) || a.km - b.km; });
      order.forEach(function (c) {
        var want = on[c.band] || c === active;
        c.front = front(c);
        var pt = map.project([c.p.lon, c.p.lat]);
        var inside = c.front && pt.x > bx + 10 && pt.x < W - 6 && pt.y > bt + 30 && pt.y < bb;
        c.pt = pt; c.inside = inside;
        if (!want || !inside) { c.el.classList.add('off'); c.shown = false; return; }
        var w = c.el.querySelector('.kn-pill').offsetWidth || 120, done = false;
        for (var k = 0; k < levels.length && !done; k++) {
          var r = { x: pt.x - w / 2, y: pt.y - levels[k] - ph, w: w, h: ph };
          if (r.x < bx || r.x + w > W - 4 || r.y < bt) continue;
          if (!hit(r) || c === active) { placed.push(r); c.el.style.setProperty('--h', levels[k] + 'px'); done = true; }
        }
        if (!done && c === active) { c.el.style.setProperty('--h', levels[0] + 'px'); done = true; }
        c.el.classList.toggle('off', !done); c.shown = done;
        c.el.classList.toggle('on', c === active);
      });
      arrows();
    }
    function ask() { if (!pend) pend = requestAnimationFrame(layout); }
    // ---- mui ten ngoai khung ----
    function arrows() {
      if (!arrowBox) return;
      var W = window.innerWidth, H = window.innerHeight, mob = narrow();
      var m = mob ? { l: 22, r: 22, t: 190, b: Math.min(panel.offsetHeight, 330) + 100 } : { l: 430, r: 100, t: 80, b: 130 };
      var cx = (m.l + (W - m.r)) / 2, cy = (m.t + (H - m.b)) / 2, hw = (W - m.r - m.l) / 2, hh = (H - m.b - m.t) / 2;
      var cen = map.getCenter(), br = map.getBearing(), lc = Math.cos(cen.lat * Math.PI / 180);
      var out = cards.filter(function (c) { return on[c.band] && !c.inside; });
      arrowBox.innerHTML = '';
      var used = [];
      out.sort(function (a, b) { return a.km - b.km; }).forEach(function (c) {
        // huong tu tam man hinh toi diem, tren mat phang man hinh (bearing quay ban do)
        var E = (c.p.lon - cen.lng) * lc, N = c.p.lat - cen.lat, rel = (Math.atan2(E, N) * 180 / Math.PI - br) * Math.PI / 180;
        var dx = Math.sin(rel), dy = -Math.cos(rel);
        var t = Math.min(hw / (Math.abs(dx) || 1e-6), hh / (Math.abs(dy) || 1e-6));
        var x = cx + dx * t, y = cy + dy * t;
        // tranh chong len nhau: lech dan doc theo canh
        var tries = 0; while (used.some(function (u) { return Math.abs(u[0] - x) < 30 && Math.abs(u[1] - y) < 30; }) && tries++ < 8) { if (Math.abs(dy) > Math.abs(dx)) x += 32; else y += 32; }
        used.push([x, y]);
        var a = document.createElement('button'); a.type = 'button'; a.className = 'kn-arr'; a.title = c.p.ten + ', ' + c.p.phut + ' phút';
        a.style.left = x + 'px'; a.style.top = y + 'px';
        a.innerHTML = '<svg viewBox="0 0 20 20" style="transform:rotate(' + Math.round(Math.atan2(dx, -dy) * 180 / Math.PI) + 'deg)"><path d="M10 2l6 11H4z" fill="currentColor"/></svg>' + (mob ? '' : '<span>' + esc(NGAN[c.p.id] || c.p.ten) + '</span>');
        a.addEventListener('click', function () { chon(c.p.id, true); });
        arrowBox.appendChild(a);
      });
    }
    // ---- khung thong tin ----
    function showInfo(p) {
      var h = '<button type="button" class="kn-x" aria-label="Đóng">×</button><p class="kn-g2"><b style="background:' + (MAU[p.nhom] || '#fff') + '"></b>' + esc(nhomTen(p.nhom)) + '</p><h4>' + esc(p.ten) + '</h4>' +
        '<dl><div><dt>Quãng đường</dt><dd>' + vn1(p.km) + ' km</dd></div><div><dt>Thời gian</dt><dd>' + p.phut + ' phút</dd></div></dl><p class="kn-nt">Ô tô, đo theo đường từ ghim dự án. Số phút tính ở tốc độ trung bình 30 km/giờ (20 km đầu) và 50 km/giờ (phần còn lại), chưa tính kẹt xe.</p>' +
        (p.cdt_phut ? '<p class="kn-cdt">Chủ đầu tư công bố: ' + p.cdt_phut + ' phút</p>' : '');
      info.innerHTML = h; info.hidden = false;
      info.querySelector('.kn-x').addEventListener('click', function () { clearRoute(); info.hidden = true; cards.forEach(function (c) { c.el.classList.remove('on'); }); body.querySelectorAll('.kn-row').forEach(function (r) { r.classList.remove('on'); }); overview(1300); });
    }
    function chon(id, bay) {
      var c = cards.filter(function (x) { return x.p.id === id; })[0]; if (!c) return; var p = c.p;
      clearRoute(); active = c;
      body.querySelectorAll('.kn-row').forEach(function (r) { r.classList.toggle('on', r.dataset.id === id); });
      var best = 0, bd = 1e9; p.duong.forEach(function (q, i) { var d = Math.hypot(q[0] - p.lon, q[1] - p.lat); if (d < bd) { bd = d; best = i; } });
      var line = p.duong.slice(0, best + 1); line.push([p.lon, p.lat]);
      map.getSource('kn-duong').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } });
      showInfo(p);
      if (bay) { map.flyTo({ center: [p.lon, p.lat], zoom: 13.4, pitch: 50, duration: 1400, essential: true }); }
      else {
        var b = new ml.LngLatBounds([GHIM[0], GHIM[1]], [GHIM[0], GHIM[1]]); line.forEach(function (q) { b.extend(q); });
        map.fitBounds(b, { padding: narrow() ? { top: 190, bottom: Math.min(panel.offsetHeight, 330) + 100, left: 60, right: 60 } : { top: 130, bottom: 150, left: 390, right: 340 }, pitch: 0, bearing: 0, duration: 1300, maxZoom: 16.5 });
      }
      layout();
    }
    // ---- dai loc ----
    function drawBar() {
      var cnt = {}; cards.forEach(function (c) { cnt[c.band] = (cnt[c.band] || 0) + 1; });
      var all = BAND.every(function (b) { return !on[b[0]]; });
      var h = '';
      BAND.forEach(function (b) { h += '<button type="button" data-b="' + b[0] + '" class="' + (on[b[0]] ? 'on' : '') + '">' + b[1] + ' <em>' + (cnt[b[0]] || 0) + '</em></button>'; });
      h += '<button type="button" data-b="x" class="ghost">' + (all ? 'Hiện hết' : 'Ẩn hết') + '</button>';
      bar.innerHTML = h;
      bar.querySelectorAll('button').forEach(function (bt) {
        bt.addEventListener('click', function () {
          if (bt.dataset.b === 'x') { var v = all; BAND.forEach(function (b) { on[b[0]] = v; }); }
          else on[bt.dataset.b] = !on[bt.dataset.b];
          drawBar(); layout();
        });
      });
    }
    function bindMap(v) {
      ['move', 'moveend', 'resize'].forEach(function (ev) { map[v ? 'on' : 'off'](ev, ask); });
    }
    return {
      vao: function () {
        ensureLayers(); setVis('visible');
        if (!startMk) {
          var s = document.createElement('div'); s.className = 'kn-start'; s.innerHTML = '<u class="kn-stem"></u><i class="kn-g"></i><div class="kn-pill kn-self"><span>Happy One Elite</span></div>';
          startMk = new ml.Marker({ element: s, anchor: 'center' }).setLngLat(GHIM);
        }
        startMk.addTo(map);
        ringMk = [2, 5, 10].map(function (k) { var e = document.createElement('div'); e.className = 'kn-ring'; e.textContent = k + ' km'; return new ml.Marker({ element: e, anchor: 'bottom' }).setLngLat(circle(k)[0]).addTo(map); });
        if (!bar) { bar = document.createElement('div'); bar.className = 'kn-filter'; document.body.appendChild(bar); }
        if (!info) { info = document.createElement('aside'); info.className = 'kn-info'; info.hidden = true; document.body.appendChild(info); }
        if (!arrowBox) { arrowBox = document.createElement('div'); arrowBox.className = 'kn-arrows'; document.body.appendChild(arrowBox); }
        bar.hidden = false; arrowBox.hidden = false; info.hidden = true;
        (data ? Promise.resolve(data) : getJSON('data/ket-noi.json')).then(function (d) {
          data = d; if (cur !== 'ket-noi') return;
          cards.forEach(function (c) { c.mk.remove(); }); cards = d.diem.map(makeCard);
          drawBar(); overview(1600);
          bindMap(true); listening = true;
          setTimeout(layout, 300); setTimeout(layout, 1800);
          var h = '<h3>Kết nối</h3><p class="sub">Bấm một thẻ hoặc một dòng để xem đường đi. Số phút tính từ quãng đường ô tô.</p><div class="kn-list">';
          NHOM.forEach(function (g) {
            var li = d.diem.filter(function (x) { return x.nhom === g[0]; }); if (!li.length) return;
            h += '<h4><b class="kn-dd" style="background:' + MAU[g[0]] + '"></b>' + g[1] + '</h4>';
            li.forEach(function (x) { h += '<button type="button" class="kn-row" data-id="' + x.id + '"><span>' + esc(x.ten) + '</span><em>' + vn1(x.km) + ' km · ' + x.phut + ' phút</em></button>'; });
          });
          h += '</div><p class="foot gd"><b>Giả định:</b> ' + (d.gia_dinh_phut || '') + '</p><p class="foot">Toạ độ: OpenStreetMap (Nominatim). Quãng đường: OSRM, đường ô tô từ ghim dự án. "Chủ đầu tư công bố" là số phút ghi trên e-leaflet của chủ đầu tư, giữ nguyên theo nguồn.</p>';
          body.innerHTML = h;
          body.querySelectorAll('.kn-row').forEach(function (b) { b.addEventListener('click', function () { chon(b.dataset.id); }); });
        });
      },
      thoat: function () {
        if (listening) { bindMap(false); listening = false; }
        clearRoute(); setVis('none');
        cards.forEach(function (c) { c.mk.remove(); }); cards = [];
        ringMk.forEach(function (m) { m.remove(); }); ringMk = []; if (startMk) startMk.remove();
        if (bar) bar.hidden = true; if (info) info.hidden = true; if (arrowBox) { arrowBox.hidden = true; arrowBox.innerHTML = ''; }
      }
    };
  })();

  // ---------------- huong nang ----------------
  var nang = (function () {
    var DEF = { ngay: 'homnay', gio: 15.5, mode: 'ngay' };
    var st = { ngay: DEF.ngay, gio: DEF.gio, mode: DEF.mode, cung: true, mo: false }, ncKey = '', raf = 0, last = 0, playing = false, tick = 0, mks = [], sunMk = null, open = false, R = 300;
    var HU = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
    function hh(g) { var h = Math.floor(g), m = Math.round((g - h) * 60); if (m === 60) { h++; m = 0; } return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
    function mix(a, b, t) { return a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }); }
    function rgb(a) { return 'rgb(' + a.join(',') + ')'; }
    function vnNow() { var d = new Date(Date.now() + 7 * 3600000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), gio: d.getUTCHours() + d.getUTCMinutes() / 60 }; }
    function ngay() { var n = vnNow(); return st.ngay === 'xuan' ? [n.y, 3, 21] : st.ngay === 'he' ? [n.y, 6, 21] : st.ngay === 'dong' ? [n.y, 12, 21] : [n.y, n.m, n.d]; }
    function pos(g) { var n = ngay(); return ctx.Sun.viTri(ctx.Sun.ngayGio(n[0], n[1], n[2], g), GHIM[1], GHIM[0]); }
    function moc() {
      var rise = null, set = null, prev = pos(0).alt;
      for (var g = 0.05; g < 24; g += 0.05) { var a = pos(g).alt; if (prev <= 0 && a > 0 && rise === null) rise = g; if (prev > 0 && a <= 0) set = g; prev = a; }
      return [rise === null ? 6 : rise, set === null ? 18 : set];
    }
    function centre() { return tamThap(); }
    function dest(c, az, d) { var la = c[1] * Math.PI / 180, a = az * Math.PI / 180; return [c[0] + d * Math.sin(a) / (111320 * Math.cos(la)), c[1] + d * Math.cos(a) / 111320]; }
    function gnd(g) { var p = pos(g); return { ll: dest(centre(), p.az, R * (1 - 0.5 * Math.max(p.alt, 0) / 90)), p: p }; }
    // ---- lop ban do: cung nang, chu huong ----
    function letterImg(ch) {
      var S = 128, c = document.createElement('canvas'); c.width = c.height = S; var x = c.getContext('2d');
      x.font = '800 92px "Be Vietnam Pro", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = 12; x.strokeStyle = 'rgba(255,255,255,.85)'; x.strokeText(ch, S / 2, S / 2 + 4); x.fillStyle = 'rgba(142,27,46,.62)'; x.fillText(ch, S / 2, S / 2 + 4);
      return x.getImageData(0, 0, S, S);
    }
    function ensure() {
      if (map.getSource('nang-cung')) return;
      var empty = { type: 'FeatureCollection', features: [] };
      map.addSource('nang-cung', { type: 'geojson', data: empty });
      map.addLayer({ id: 'nang-cung', type: 'line', source: 'nang-cung', layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' }, paint: { 'line-color': '#e9822b', 'line-width': 3, 'line-opacity': 0.9 } });
      var L = [['B', 0], ['Đ', 90], ['N', 180], ['T', 270]];
      L.forEach(function (l) { if (!map.hasImage('hn-' + l[0])) map.addImage('hn-' + l[0], letterImg(l[0]), { pixelRatio: 2 }); });
      map.addSource('nang-huong', { type: 'geojson', data: empty });
      map.addLayer({ id: 'nang-huong', type: 'symbol', source: 'nang-huong', layout: { 'icon-image': ['concat', 'hn-', ['get', 'c']], 'icon-pitch-alignment': 'map', 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, visibility: 'none', 'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.45, 16, 0.9, 18, 1.7] } });
    }
    var bbPts = [];
    function fit(dur) {
      if (!bbPts.length) return;
      var b = new ml.LngLatBounds(bbPts[0], bbPts[0]); bbPts.forEach(function (q) { b.extend(q); });
      var nr = narrow();
      map.stop();
      map.fitBounds(b, { pitch: 45, bearing: 0, maxZoom: 17, padding: nr ? { top: 100, bottom: 400, left: 24, right: 24 } : { top: 60, bottom: 300, left: 20, right: 20 }, duration: dur === undefined ? 1200 : dur, essential: true });
    }
    function draw() {
      ensure();
      var m = moc(), pts = [];
      for (var g = m[0]; g <= m[1]; g += 0.1) pts.push(gnd(g).ll);
      map.getSource('nang-cung').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } });
      var c = centre();
      bbPts = pts.slice(); ['B', 'Đ', 'N', 'T'].forEach(function (_, i) { bbPts.push(dest(c, i * 90, R * 1.05)); });
      map.getSource('nang-huong').setData({ type: 'FeatureCollection', features: [['B', 0], ['Đ', 90], ['N', 180], ['T', 270]].map(function (l) { return { type: 'Feature', properties: { c: l[0] }, geometry: { type: 'Point', coordinates: dest(c, l[1], R * 1.18) } }; }) });
      mks.forEach(function (x) { x.remove(); }); mks = [];
      for (var h = Math.ceil(m[0]); h <= Math.floor(m[1]); h++) {
        var el = document.createElement('div'); el.className = 'hn-pt'; el.innerHTML = '<i></i><span>' + h + 'h</span>';
        mks.push(new ml.Marker({ element: el, anchor: 'center' }).setLngLat(gnd(h).ll).addTo(map));
      }
      if (!sunMk) { var s = document.createElement('div'); s.className = 'hn-sun'; sunMk = new ml.Marker({ element: s, anchor: 'center' }).setLngLat(centre()); }
      sunMk.addTo(map); vis();
    }
    function vis() {
      var v = open && st.cung ? 'visible' : 'none';
      ['nang-cung'].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v); });
      if (map.getLayer('nang-huong')) map.setLayoutProperty('nang-huong', 'visibility', open ? 'visible' : 'none');
      mks.forEach(function (x) { x.getElement().style.display = v === 'visible' ? '' : 'none'; });
      if (sunMk) sunMk.getElement().style.display = open && st.cung ? '' : 'none';
    }
    /* nang dep theo khung gio: sang mat troi o Dong Dong Nam, trua o Nam, chieu o Tay Tay Nam (huong 105 den 255 do, qua phia Nam luc giua trua)
       va cao 18 den 45 do, de mat dung luon co mat sang mat toi, khoi noi ro. Gio mat troi moc, lan lay theo ngay that tai ghim du an.
       Luc binh minh va hoang hon nang thap mau am tang dan theo do cao that; sau khi lan la che do dem (den cua so). */
    function nangDep(g) {
      var n = vnNow(), thuc = ctx.Sun.viTri(ctx.Sun.ngayGio(n.y, n.m, n.d, g), GHIM[1], GHIM[0]); if (thuc.alt <= 0) return thuc;
      var m = moc(), t = Math.max(0, Math.min(1, (g - m[0]) / Math.max(1, m[1] - m[0])));
      return { az: 105 + 150 * t, alt: Math.min(18 + 27 * Math.sin(Math.PI * t), thuc.alt * 5) };
    }
    function curGio() { return st.mode === 'thuc' ? vnNow().gio : st.mode === 'dem' ? 21 : st.gio; }
    function ap() {
      // ngoai tab Nang: nang theo khung gio trong ngay nhung luon o goc dep (nangDep); nang that chi dung khi mo tab Nang
      var g = open ? curGio() : vnNow().gio, p = open ? pos(g) : nangDep(g);
      var f = ctx.facade(), night = f ? f.setSun(p.az, p.alt) : Math.max(0, Math.min(1, 1 - (p.alt + 6) / 8));
      if (f && f.setShadow) f.setShadow(open && p.alt > 0);          // bong do cua toa nha chi hien o tab Nang, ban ngay
      try { map.setLight({ anchor: 'map', position: [1.6, p.az, 90 - Math.max(p.alt, 6)], intensity: 0.28 + 0.42 * (1 - night), color: p.alt < 18 && p.alt > -2 ? '#ffe2b8' : (night > 0.5 ? '#7f93c9' : '#ffffff') }); } catch (e) {}
      if (map.getLayer('dem-tint')) map.setPaintProperty('dem-tint', 'fill-opacity', 0.66 * night);
      if (map.setSky) { try { map.setSky({ 'sky-color': rgb(mix([150, 196, 240], [11, 26, 58], night)), 'horizon-color': rgb(mix([232, 238, 247], [29, 61, 115], night)), 'fog-color': rgb(mix([238, 241, 246], [22, 41, 90], night)), 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.4, 'atmosphere-blend': 0 }); } catch (e) {} }
      document.documentElement.style.setProperty('--tint', night > 0.5 ? '1' : '0');
      if (sunMk) { var q = gnd(g); sunMk.setLngLat(q.ll); sunMk.getElement().classList.toggle('dn', p.alt <= 0); }
      var o = $('nang-out'); if (o) o.innerHTML = p.alt > 0 ? 'Mặt trời ở hướng <b>' + HU[Math.round(p.az / 45) % 8] + '</b>, cao <b>' + Math.round(p.alt) + '°</b>' : 'Mặt trời đã xuống, chế độ đêm';
      var gi = $('hn-gio'); if (gi) gi.textContent = hh(g);
      if (open && CN) { capNhatCan(g); CN.mo.cap_nhat(st.ngay, g); }
      var sl = $('nang-gio'); if (sl && st.mode === 'ngay') sl.value = st.gio;
    }
    /* dong "N can dang co nang o ban cong" va so can co nang theo tung huong; tra cuu tu luoi gio tinh san nen khong tinh lai moi khung hinh */
    function capNhatCan(g) {
      var box = $('nang-can'); if (!box) return;
      var key = st.ngay + '|' + Math.round(g / 0.25); if (key === ncKey) return; ncKey = key;
      var d = CN.dem(st.ngay, g), h = '<p class="nc-line"><b>' + d.nang + '</b> căn đang có nắng ở ban công<small>trên ' + d.tong + ' căn có dữ liệu ban công</small></p><div class="nc-hg">';
      HUONG8.forEach(function (n) {
        var v = d.huong[n]; if (!v[1]) return;
        h += '<div class="nc-r"><span>' + n + '</span><i><u style="width:' + Math.round(v[0] / v[1] * 100) + '%"></u></i><em>' + v[0] + '/' + v[1] + '</em></div>';
      });
      box.innerHTML = h + '</div>';
    }
    function stopPlay() { playing = false; cancelAnimationFrame(raf); var b = $('hn-play'); if (b) { b.textContent = '▶'; b.setAttribute('aria-label', 'Chạy từ lúc mọc đến lúc lặn'); } }
    function loop(t) {
      if (!playing) return; var m = moc(), dt = Math.min(0.1, (t - last) / 1000); last = t;
      st.gio += (m[1] - m[0]) / 14 * dt; if (st.gio > m[1]) st.gio = m[0];
      ap(); raf = requestAnimationFrame(loop);
    }
    function html() {
      var n = ngay(), m = moc();
      return '<h3>Hướng nắng</h3><div class="hn-top"><div class="hn-seg">' + [['thuc', 'Giờ thực'], ['ngay', 'Ngày'], ['dem', 'Đêm']].map(function (k) { return '<button type="button" data-m="' + k[0] + '" class="' + (st.mode === k[0] ? 'on' : '') + '">' + k[1] + '</button>'; }).join('') + '</div>' +
        '<label class="hn-chk"><input type="checkbox" id="hn-cung"' + (st.cung ? ' checked' : '') + '> Đường nắng</label></div>' +
        '<div class="quick"><button data-n="homnay">Hôm nay</button><button data-n="xuan">21/3</button><button data-n="he">21/6</button><button data-n="dong">21/12</button></div>' +
        '<div class="hn-row"><button type="button" id="hn-play" class="hn-play" aria-label="Chạy từ lúc mọc đến lúc lặn">▶</button><div class="hn-sl"><input id="nang-gio" type="range" min="' + m[0].toFixed(2) + '" max="' + m[1].toFixed(2) + '" step="0.05" value="' + Math.min(Math.max(st.gio, m[0]), m[1]) + '" aria-label="Giờ trong ngày"' + (st.mode === 'ngay' ? '' : ' disabled') + '>' +
        '<div class="hn-ends"><span>Mọc ' + hh(m[0]) + '</span><b id="hn-gio"></b><span>Lặn ' + hh(m[1]) + '</span></div></div></div>' +
        '<p id="nang-out" class="out"></p><div id="nang-can" class="nang-can"></div><button type="button" id="nc-mo" class="btn nc-mo' + (st.mo ? ' on' : '') + '">' + (st.mo ? 'Hiện lại căn không có nắng' : 'Làm mờ căn không có nắng') + '</button><p class="foot">Ngày ' + n[2] + '/' + n[1] + '/' + n[0] + ', giờ Việt Nam. Vị trí mặt trời tính theo công thức thiên văn cho toạ độ dự án. Bóng đổ xuống mặt đất tính theo vị trí mặt trời và khối toà nhà, là ước tính để tham khảo.</p><p class="foot">Căn có nắng: tia từ ban công tới mặt trời không bị thân tháp kia, khối giữa hay khối đế che, tính mỗi 15 phút. Chưa tính nhà xung quanh, mây và mái che ban công. Hướng ban công tính từ mặt có ban công của căn.</p>';
    }
    function render() {
      ncKey = ''; body.innerHTML = html();
      body.querySelectorAll('.quick button').forEach(function (b) { b.classList.toggle('on', b.dataset.n === st.ngay); b.onclick = function () { st.ngay = b.dataset.n; ncKey = ''; if (st.mode === 'thuc') st.mode = 'ngay'; var m = moc(); st.gio = Math.min(Math.max(st.gio, m[0]), m[1]); stopPlay(); render(); draw(); ap(); fit(700); }; });
      body.querySelectorAll('.hn-seg button').forEach(function (b) { b.onclick = function () { st.mode = b.dataset.m; if (st.mode === 'thuc') st.ngay = 'homnay'; stopPlay(); render(); draw(); ap(); }; });
      $('hn-cung').onchange = function () { st.cung = this.checked; vis(); };
      $('nc-mo').onclick = function () { st.mo = !st.mo; this.classList.toggle('on', st.mo); this.textContent = st.mo ? 'Hiện lại căn không có nắng' : 'Làm mờ căn không có nắng'; CN.mo.set(st.mo, st.ngay, curGio()); };
      $('nang-gio').addEventListener('input', function (e) { st.gio = parseFloat(e.target.value); ap(); });
      $('hn-play').onclick = function () {
        if (playing) { stopPlay(); return; }
        if (st.mode !== 'ngay') { st.mode = 'ngay'; render(); }
        playing = true; last = performance.now(); $('hn-play').textContent = '❚❚'; $('hn-play').setAttribute('aria-label', 'Dừng'); raf = requestAnimationFrame(loop);
      };
    }
    return {
      vao: function () {
        open = true; render(); ensure(); draw(); ap(); map.stop();
        if (window.__userTouch) window.__userTouch();
        fit(1200);
        tick = setInterval(function () { if (st.mode === 'thuc') ap(); }, 30000);
      },
      ap: ap,
      tuDong: function () { if (!open) ap(); },
      reset: function () { open = false; if (CN) CN.mo.set(false, st.ngay, 12); ncKey = ''; st.mo = false; stopPlay(); clearInterval(tick); st.ngay = DEF.ngay; st.gio = DEF.gio; st.mode = DEF.mode; vis(); ap(); }
    };
  })();
  map.on('load', function () { nang.ap(); });
  // nang theo khung gio luon chay, ke ca khi khong mo tab Nang: cho khoi 3D dung xong thi ap ngay, sau do moi phut cap nhat mot lan
  (function () {
    var cho = setInterval(function () { if (ctx.facade()) { clearInterval(cho); nang.ap(); } }, 400);
    setInterval(function () { if (ctx.facade()) nang.tuDong(); }, 60000);
  })();

  // ---------------- thong tin du an ----------------
  var TV = [['img/phoi-canh.webp', 'Phối cảnh tổng thể'], ['img/thu-vien/phoi-canh-ngay.webp', 'Phối cảnh ban ngày'], ['img/thu-vien/ho-boi-day-kinh-cdt.webp', 'Hồ bơi đáy kính trên cao'], ['img/thu-vien/phoi-canh-dem.webp', 'Phối cảnh ban đêm']];
  var thongTinSub = 'tong-quan', slIdx = 0;
  function thongTin() {
    var h = '<h3>Thông tin dự án</h3><div class="sub-tabs">';
    [['tong-quan', 'Tổng quan'], ['tien-do', 'Tiến độ'], ['thu-vien', 'Thư viện']].forEach(function (t) { h += '<button type="button" data-s="' + t[0] + '" class="' + (t[0] === thongTinSub ? 'on' : '') + '">' + t[1] + '</button>'; });
    h += '</div><div id="tt-body"></div>';
    body.innerHTML = h;
    body.querySelectorAll('.sub-tabs button').forEach(function (b) { b.addEventListener('click', function () { thongTinSub = b.dataset.s; thongTin(); }); });
    var tb = $('tt-body');
    if (thongTinSub === 'tong-quan') {
      tb.innerHTML = '<div class="sl"><img class="big" id="sl-img" alt=""><button type="button" class="pv" aria-label="Ảnh trước">‹</button><button type="button" class="nx" aria-label="Ảnh sau">›</button></div><div class="sl-th" id="sl-th"></div>' +
        '<dl class="inf"><div><dt>Chủ đầu tư</dt><dd>Vạn Xuân Group</dd></div><div><dt>Vị trí</dt><dd>218 Tam Bình, phường Tam Bình, TP.HCM</dd></div>' +
        '<div><dt>Tên pháp lý</dt><dd>Chung cư cao tầng Vạn Xuân Tam Bình</dd></div>' +
        '<div><dt>Pháp lý</dt><dd>Quyết định 3079/QĐ-UBND ngày 26/5/2026 của UBND TP.HCM chấp thuận chủ trương đầu tư, đồng thời chấp thuận nhà đầu tư. UBND phường Tam Bình chấp thuận quy hoạch tổng mặt bằng (tháng 9/2026).</dd></div>' +
        '<div><dt>Quy mô</dt><dd>2 tháp Sonic và Lumic, 784 sản phẩm (556 căn hộ), 2 tầng hầm</dd></div><div><dt>Diện tích đất</dt><dd>Khoảng 8.760 m²</dd></div>' +
        '<div><dt>Loại căn</dt><dd>' + (ctx.loaiCan || []).join(', ') + '</dd></div></dl>' + tangVaLoai() + '<p class="foot">Số liệu theo e-leaflet của chủ đầu tư và báo chí. Phần pháp lý theo bản quét văn bản của UBND TP.HCM và UBND phường Tam Bình. Thời điểm bàn giao chưa có trong tài liệu tìm được, nên chưa ghi. Thông tin mang tính tham khảo.</p>';
      var show = function (i) {
        slIdx = (i + TV.length) % TV.length; $('sl-img').src = TV[slIdx][0]; $('sl-img').alt = TV[slIdx][1];
        $('sl-th').querySelectorAll('button').forEach(function (b, k) { b.classList.toggle('on', k === slIdx); });
      };
      TV.forEach(function (x, i) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', x[1]); b.innerHTML = '<img src="' + x[0] + '" alt="">'; b.addEventListener('click', function () { show(i); }); $('sl-th').appendChild(b); });
      tb.querySelector('.pv').addEventListener('click', function () { show(slIdx - 1); });
      tb.querySelector('.nx').addEventListener('click', function () { show(slIdx + 1); });
      $('sl-img').addEventListener('click', function () { openLb(TV[slIdx]); });
      show(slIdx);
    } else if (thongTinSub === 'tien-do') {
      tb.innerHTML = '<ul class="tl"><li><span>Chấp thuận chủ trương đầu tư 26/5/2026<small>Quyết định 3079/QĐ-UBND, UBND TP.HCM</small></span></li><li><span>Chấp thuận quy hoạch tổng mặt bằng 9/2026<small>UBND phường Tam Bình</small></span></li><li><span>Động thổ 15/10/2026<small>Theo báo chí</small></span></li></ul><p class="foot">Chưa có mốc tiến độ nào khác được công bố trong tài liệu hiện có.</p>';
    } else {
      var g = '<div class="tv">';
      TV.forEach(function (x, i) { g += '<button type="button" data-i="' + i + '"><img src="' + x[0] + '" alt="' + x[1] + '" loading="lazy"><span>' + x[1] + '</span></button>'; });
      tb.innerHTML = g + '</div><p class="foot">Hình ảnh phối cảnh của chủ đầu tư, mang tính minh hoạ.</p>';
      tb.querySelectorAll('.tv button').forEach(function (b) { b.addEventListener('click', function () { openLb(TV[b.dataset.i]); }); });
    }
  }
  var CONG_NANG = [['Hầm B1, B2', '2 tầng hầm'], ['1 đến 2', 'Thương mại dịch vụ, sinh hoạt cộng đồng, trường mầm non'], ['3', 'Thương mại và officetel'], ['4 đến 6', 'Officetel (OT1 đến OT10)'], ['7', 'Căn hộ'], ['8 đến 12, 14 đến 21', 'Căn hộ điển hình, hai biến thể mặt bằng (không có tầng 13)'], ['12A', 'Công viên trên cao, vườn treo kiêm tầng lánh nạn'], ['22 đến 25', 'Căn Space Villa (SV1 đến SV3, 2BR garden)'], ['26', 'Tầng tiện ích mái, hồ bơi đáy kính']];
  function tangVaLoai() {
    var h = '<h4>Công năng từng tầng</h4><table class="tt-t"><tbody>' + CONG_NANG.map(function (r) { return '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join('') + '</tbody></table><p class="foot">Theo cơ cấu tầng trong e-leaflet của chủ đầu tư.</p>';
    var lb = ctx.loaiBang || [];
    h += '<h4>Loại căn</h4><table class="tt-t tt-l"><thead><tr><th>Loại</th><th>Diện tích</th><th>Căn / tầng</th><th>Căn dựng</th></tr></thead><tbody>' + lb.map(function (r) {
      return '<tr><th>' + r.loai + '</th><td>' + (r.min === r.max ? vn2(r.min) : vn2(r.min) + ' đến ' + vn2(r.max)) + ' m²</td><td>' + r.tren_mb + '</td><td>' + r.dung + '</td></tr>';
    }).join('') + '</tbody></table><p class="foot">Diện tích theo mặt bằng tầng điển hình của chủ đầu tư; mặt bằng không ghi tính tim tường hay thông thuỷ. "Căn / tầng" là số căn trên mặt bằng điển hình của hai tháp. "Căn dựng" là số căn trên ' + (ctx.soTangMb || 0) + ' tầng đã có mặt bằng trong mô hình, chưa gồm tầng 7 và Space Villa nên chưa bằng 556 căn hộ chủ đầu tư công bố.</p>';
    return h;
  }
  function vn2(x) { return String(Math.round(x * 100) / 100).replace('.', ','); }
  function openLb(x) { $('lb-img').src = x[0]; $('lb-img').alt = x[1]; $('lb-cap').textContent = x[1]; $('lightbox').hidden = false; }
  $('lightbox').addEventListener('click', function () { $('lightbox').hidden = true; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('lightbox').hidden = true; });
}
