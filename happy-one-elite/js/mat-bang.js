/* Khung "Mặt bằng tiện ích": ảnh mặt bằng phóng to/kéo được + danh sách hạng mục đánh số.
   Ảnh mặt bằng tiện ích tầng 1 lấy từ e-leaflet của CĐT.
   Dữ liệu và toạ độ pixel: data/mat-bang-tien-ich.json (đọc tay từ ảnh). */
export function initMatBang(ctx) {
  'use strict';
  var root = document.createElement('div');
  root.id = 'mb'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Mặt bằng tiện ích');
  root.innerHTML = '<div class="mb-top"><b class="mb-title"></b><div class="mb-chips"></div><button type="button" class="mb-3d">Xem trên 3D</button><button type="button" class="mb-x" aria-label="Đóng">×</button></div>' +
    '<div class="mb-main"><div class="mb-view"><div class="mb-layer"><img class="mb-img" alt="" draggable="false"></div><div class="mb-hint">Cuộn để phóng to, kéo để di</div><div class="mb-zoom"><button type="button" data-z="1" aria-label="Phóng to">+</button><button type="button" data-z="-1" aria-label="Thu nhỏ">−</button><button type="button" data-z="0" aria-label="Vừa khung">⤢</button></div></div>' +
    '<aside class="mb-side"><button type="button" class="mb-handle"><span class="mb-hn">Hạng mục</span><i></i></button><div class="mb-list"></div></aside></div>';
  document.body.appendChild(root);
  var q = function (s) { return root.querySelector(s); };
  var view = q('.mb-view'), layer = q('.mb-layer'), img = q('.mb-img'), list = q('.mb-list'), chips = q('.mb-chips');
  var data = null, fl = null, selItem = null, S = { k: 1, x: 0, y: 0, fit: 1 }, pins = [];
  var load = fetch('data/mat-bang-tien-ich.json').then(function (r) { return r.json(); }).then(function (d) { data = d; });

  function apply() {
    layer.style.transform = 'translate(' + S.x + 'px,' + S.y + 'px) scale(' + S.k + ')';
    layer.style.setProperty('--inv', (1 / S.k).toFixed(4));
  }
  function clamp() {
    var vw = view.clientWidth, vh = view.clientHeight, w = fl.w * S.k, h = fl.h * S.k, m = 60;
    S.x = w <= vw ? (vw - w) / 2 : Math.min(m, Math.max(vw - w - m, S.x));
    S.y = h <= vh ? (vh - h) / 2 : Math.min(m, Math.max(vh - h - m, S.y));
  }
  function fit() {
    var vw = view.clientWidth, vh = view.clientHeight;
    S.fit = Math.min(vw / fl.w, vh / fl.h) * 0.96; S.k = S.fit; S.x = 0; S.y = 0; clamp(); apply();
  }
  function zoomAt(f, cx, cy, anim) {
    var k = Math.min(S.fit * 8, Math.max(S.fit * 0.8, S.k * f)); f = k / S.k;
    S.x = cx - (cx - S.x) * f; S.y = cy - (cy - S.y) * f; S.k = k; clamp(); apply();
  }
  function focus(pt) {
    var vw = view.clientWidth, vh = view.clientHeight, k = Math.max(S.k, S.fit * 1.7);
    layer.classList.add('anim'); S.k = k; S.x = vw / 2 - pt[0] * k; S.y = vh / 2 - pt[1] * k; clamp(); apply();
    setTimeout(function () { layer.classList.remove('anim'); }, 450);
  }
  // keo + chum
  var ptrs = {}, last = null, pinch = 0;
  view.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.mb-zoom')) return;
    view.setPointerCapture(e.pointerId); ptrs[e.pointerId] = [e.clientX, e.clientY]; last = [e.clientX, e.clientY]; pinch = 0; view.classList.add('drag');
  });
  view.addEventListener('pointermove', function (e) {
    if (!ptrs[e.pointerId]) return; ptrs[e.pointerId] = [e.clientX, e.clientY];
    var ids = Object.keys(ptrs);
    if (ids.length >= 2) {
      var a = ptrs[ids[0]], b = ptrs[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = view.getBoundingClientRect();
      if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      pinch = d;
    } else if (last) { S.x += e.clientX - last[0]; S.y += e.clientY - last[1]; last = [e.clientX, e.clientY]; clamp(); apply(); }
  });
  function up(e) { delete ptrs[e.pointerId]; pinch = 0; last = Object.keys(ptrs).length ? last : null; if (!Object.keys(ptrs).length) view.classList.remove('drag'); else { var k = Object.keys(ptrs)[0]; last = ptrs[k]; } }
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  view.addEventListener('wheel', function (e) { e.preventDefault(); var r = view.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  view.addEventListener('dblclick', function (e) { var r = view.getBoundingClientRect(); zoomAt(1.8, e.clientX - r.left, e.clientY - r.top); });
  q('.mb-zoom').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var z = +b.dataset.z, vw = view.clientWidth, vh = view.clientHeight;
    if (z === 0) { layer.classList.add('anim'); fit(); setTimeout(function () { layer.classList.remove('anim'); }, 450); } else { layer.classList.add('anim'); zoomAt(z > 0 ? 1.5 : 1 / 1.5, vw / 2, vh / 2); setTimeout(function () { layer.classList.remove('anim'); }, 450); }
  });

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clearPins() { pins.forEach(function (p) { p.remove(); }); pins = []; }
  function pick(i, keep) {
    var it = fl.items[i]; selItem = i; clearPins();
    list.querySelectorAll('.mb-it').forEach(function (b, j) { b.classList.toggle('on', j === i); });
    if (!it.pts.length) { q('.mb-hint').textContent = 'Số ' + it.so + ' không được đánh dấu trên ảnh mặt bằng'; q('.mb-hint').classList.add('warn'); return; }
    q('.mb-hint').classList.remove('warn'); q('.mb-hint').textContent = 'Cuộn để phóng to, kéo để di';
    it.pts.forEach(function (p) {
      var d = document.createElement('div'); d.className = 'mb-pin'; d.style.left = (p[0] / fl.w * 100) + '%'; d.style.top = (p[1] / fl.h * 100) + '%';
      d.innerHTML = '<i></i><i></i><b></b>'; layer.appendChild(d); pins.push(d);
    });
    if (!keep) focus(it.pts[0]);
    if (window.innerWidth < 720) root.classList.remove('open');
  }
  function renderList() {
    var h = '', g = null;
    fl.items.forEach(function (it, i) {
      if (it.nhom !== g) { g = it.nhom; if (g) h += '<div class="mb-gr">' + esc(/^\d+$/.test(g) ? 'Quanh số ' + g : g) + '</div>'; }
      h += '<button type="button" class="mb-it' + (it.pts.length ? '' : ' no') + '" data-i="' + i + '"><span class="mb-no">' + esc(it.so) + '</span><span class="mb-nm">' + esc(it.ten) + (it.en ? '<small>' + esc(it.en) + '</small>' : '') + '</span></button>';
    });
    list.innerHTML = h; q('.mb-hn').textContent = 'Hạng mục (' + fl.items.length + ')';
    list.querySelectorAll('.mb-it').forEach(function (b) { b.addEventListener('click', function () { pick(+b.dataset.i); }); });
  }
  function setFloor(id) {
    fl = data.tang.filter(function (t) { return t.id === id; })[0]; if (!fl) return;
    q('.mb-title').textContent = fl.tieu_de; clearPins(); selItem = null;
    chips.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.id === id); });
    layer.style.width = fl.w + 'px'; layer.style.height = fl.h + 'px';
    img.onload = function () { fit(); }; img.src = fl.anh; if (img.complete) fit();
    q('.mb-hint').classList.remove('warn'); q('.mb-hint').textContent = 'Cuộn để phóng to, kéo để di';
    renderList();
  }
  function vao3D() {
    var id = fl.id, f = ctx.floors, c = ctx.centre(), np = window.innerWidth < 720;
    close(); ctx.toNha();
    if (id === '12A') {
      var idx = -1; f.forEach(function (x, i) { if (x.ten === '12A') idx = i; });
      if (idx >= 0) ctx.selectFloor(idx, { both: true });
    } else {
      ctx.resetXem();
      if (id === '26') ctx.map.flyTo({ center: c, zoom: np ? 17.6 : 18.2, pitch: 35, bearing: ctx.map.getBearing(), duration: 1600, essential: true });
      else ctx.map.flyTo({ center: c, zoom: np ? 18 : 18.6, pitch: 58, bearing: ctx.map.getBearing(), duration: 1600, essential: true });
    }
  }
  function open(id) {
    load.then(function () {
      if (!chips.children.length) {
        chips.innerHTML = data.tang.map(function (t) { return '<button type="button" data-id="' + t.id + '">' + esc(t.ten) + '</button>'; }).join('');
        chips.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setFloor(b.dataset.id); });
      }
      root.hidden = false; document.body.classList.add('mb-open'); root.classList.remove('open');
      setFloor(id || (fl && fl.id) || data.tang[0].id);
    });
  }
  function close() { root.hidden = true; document.body.classList.remove('mb-open'); }
  q('.mb-x').addEventListener('click', close);
  q('.mb-3d').addEventListener('click', vao3D);
  q('.mb-handle').addEventListener('click', function () { root.classList.toggle('open'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !root.hidden) close(); });
  window.addEventListener('resize', function () { if (!root.hidden && fl) fit(); });
  return { open: open, close: close };
}
