/* Ghim so tien ich dung do cao san (tang 1, 12A, 26).
   Cach lam giong xem-can.js: mot custom layer rong chi de lay ma tran camera trong render(gl, matrix),
   roi chieu MercatorCoordinate.fromLngLat([lon, lat], do_cao) ra toa do man hinh.
   Moi ghim gom: cham tron o mat san, que mong dung len, nhan so o dau que. */
export function createGhim3D(o) {
  var map = o.map, ml = o.maplibregl, id = o.id || 'ghim3d-matrix';
  var M = null, items = [], selSo = null, onPick = null, onHover = null, raf = 0, on = false;
  var box = document.createElement('div'); box.className = 'g3-box'; document.body.appendChild(box);

  function ensureLayer() {
    if (map.getLayer(id)) return;
    map.addLayer({ id: id, type: 'custom', renderingMode: '3d', onAdd: function () {}, render: function (gl, m) { M = m; ask(); } });
  }
  function proj(lon, lat, a) {
    if (!M) return null;
    var c = ml.MercatorCoordinate.fromLngLat([lon, lat], a), x = c.x, y = c.y, z = c.z;
    var cx = M[0] * x + M[4] * y + M[8] * z + M[12], cy = M[1] * x + M[5] * y + M[9] * z + M[13], cw = M[3] * x + M[7] * y + M[11] * z + M[15];
    if (!(cw > 0)) return null;
    var cv = map.getCanvas();
    return { x: (cx / cw + 1) / 2 * cv.clientWidth, y: (1 - cy / cw) / 2 * cv.clientHeight };
  }
  function ask() { if (!raf && on) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0; if (!on) return;
    var cv = map.getCanvas(), W = cv.clientWidth, H = cv.clientHeight, kept = [];
    // ghim dang chon ve truoc de khong bi an; ghim con (8a, 21b...) nhuong cho ghim chinh khi chong nhau
    var order = items.slice().sort(function (a, b) { return (b.so === selSo) - (a.so === selSo) || (a.con ? 1 : 0) - (b.con ? 1 : 0); });
    order.forEach(function (it) {
      if (it.kieu === 'huong') {
        // mui ten huong: dat o diem cach tam 78 m; neu diem do ra ngoai khung hinh thi truot vao, dung o mep khung
        // theo dung chieu huong tren man hinh, nen ca hai mui ten luon thay duoc
        var pc = proj(it.goc[0], it.goc[1], it.san), pg = proj(it.gan[0], it.gan[1], it.san), ph = proj(it.ll[0], it.ll[1], it.san);
        if (!pc || !pg) { it.el.classList.add('off'); return; }
        var ux = pg.x - pc.x, uy = pg.y - pc.y, ul = Math.hypot(ux, uy);
        if (ul < 0.5) { it.el.classList.add('off'); return; }
        ux /= ul; uy /= ul;
        var mx = Math.min(200, W * 0.3), mt = 70, mb = 120;
        var sx = Math.min(Math.max(pc.x, mx), W - mx), sy = Math.min(Math.max(pc.y, mt), H - mb);
        var t = ph ? Math.hypot(ph.x - sx, ph.y - sy) : 1e5;
        if (ux > 0) t = Math.min(t, (W - mx - sx) / ux); else if (ux < 0) t = Math.min(t, (mx - sx) / ux);
        if (uy > 0) t = Math.min(t, (H - mb - sy) / uy); else if (uy < 0) t = Math.min(t, (mt - sy) / uy);
        t = Math.max(t, 0);
        it.el.classList.remove('off');
        it.el.style.transform = 'translate(' + (sx + ux * t).toFixed(1) + 'px,' + (sy + uy * t).toFixed(1) + 'px)';
        it.arrow.style.transform = 'rotate(' + (Math.atan2(uy, ux) * 180 / Math.PI).toFixed(1) + 'deg)';
        return;
      }
      var p0 = proj(it.ll[0], it.ll[1], it.san), p1 = proj(it.ll[0], it.ll[1], it.san + it.que);
      var ok = p0 && p1 && p1.x > -20 && p1.x < W + 20 && p1.y > -20 && p1.y < H + 20;
      function dung(x, y) { for (var k = 0; k < kept.length; k++) if (Math.abs(kept[k].x - x) < 26 && Math.abs(kept[k].y - y) < 24) return true; return false; }
      if (ok && it.so !== selSo && dung(p1.x, p1.y)) {
        // ghim chinh: dich nhan sang ngang cho khoi chong, que van noi xuong dung diem; ghim con: an
        var thu = it.con ? [] : [28, -28, 54, -54], dat = false;
        for (var t = 0; t < thu.length; t++) if (!dung(p1.x + thu[t], p1.y)) { p1 = { x: p1.x + thu[t], y: p1.y }; dat = true; break; }
        if (!dat) ok = false;
      }
      it.el.classList.toggle('off', !ok);
      if (!ok) return;
      kept.push(p1);
      var dx = p0.x - p1.x, dy = p0.y - p1.y, L = Math.hypot(dx, dy);
      it.el.style.transform = 'translate(' + p1.x.toFixed(1) + 'px,' + p1.y.toFixed(1) + 'px)';
      it.stem.style.height = L.toFixed(1) + 'px';
      it.stem.style.transform = 'rotate(' + (Math.atan2(-dx, dy) * 180 / Math.PI).toFixed(2) + 'deg)';
      it.foot.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      it.el.style.zIndex = it.so === selSo ? 5 : (it.con ? 1 : 2);
    });
  }
  function bind(v) { ['move', 'resize'].forEach(function (ev) { map[v ? 'on' : 'off'](ev, ask); }); }

  return {
    // list: [{so, ten, ll:[lon,lat], san: do cao mat san (m), que: chieu cao que (m), mau, con: true neu la muc con}]
    set: function (list) {
      ensureLayer(); box.innerHTML = ''; items = [];
      list.forEach(function (d) {
        if (d.kieu === 'huong') {
          var eh = document.createElement('div'); eh.className = 'g3 g3-huong';
          eh.innerHTML = '<span><i>➜</i>' + d.ten + '</span>'; box.appendChild(eh);
          items.push(Object.assign({}, d, { el: eh, arrow: eh.querySelector('i') })); return;
        }
        var el = document.createElement('button'); el.type = 'button'; el.className = 'g3' + (d.con ? ' con' : '');
        el.setAttribute('aria-label', d.so + '. ' + d.ten);
        el.innerHTML = '<u class="g3-stem"></u><i class="g3-foot"></i><b style="background:' + d.mau + '">' + d.so + '</b>';
        el.addEventListener('click', function (e) { e.stopPropagation(); if (onPick) onPick(d.so); });
        el.addEventListener('mouseenter', function (e) { if (onHover) onHover(d, e); });
        el.addEventListener('mouseleave', function () { if (onHover) onHover(null); });
        box.appendChild(el);
        items.push(Object.assign({}, d, { el: el, stem: el.querySelector('.g3-stem'), foot: el.querySelector('.g3-foot') }));
      });
      selSo = null; on = true; box.hidden = false; bind(true); map.triggerRepaint(); ask();
    },
    select: function (so) {
      selSo = so; items.forEach(function (it) { it.el.classList.toggle('on', it.so === so); }); ask();
    },
    clear: function () { on = false; items = []; box.innerHTML = ''; box.hidden = true; bind(false); selSo = null; },
    onPick: function (fn) { onPick = fn; },
    onHover: function (fn) { onHover = fn; },
    refresh: ask
  };
}
