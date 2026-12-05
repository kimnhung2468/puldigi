/* Lop phu tren ban do cho luong xem can: nhan ma can dung do cao san, cham danh so, duong noi toi the can.
   Cach dat nhan o dung do cao: them mot custom layer rong, chi luu lai ma tran trong render(gl, matrix),
   sau do chieu MercatorCoordinate.fromLngLat([lon, lat], alt) qua ma tran do ra toa do man hinh. */

/* diem dat nhan: diem nam trong da giac, xa canh nhat (luoi mau 18x18) */
export function labelPoint(ring) {
  var n = ring.length - 1, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i, j;
  for (i = 0; i < n; i++) { x0 = Math.min(x0, ring[i][0]); x1 = Math.max(x1, ring[i][0]); y0 = Math.min(y0, ring[i][1]); y1 = Math.max(y1, ring[i][1]); }
  var kx = Math.cos(((y0 + y1) / 2) * Math.PI / 180);
  function inside(x, y) {
    var c = false;
    for (i = 0, j = n - 1; i < n; j = i++) {
      var a = ring[i], b = ring[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function dist(x, y) {
    var d = 1e9;
    for (i = 0; i < n; i++) {
      var a = ring[i], b = ring[(i + 1) % n];
      var ax = a[0] * kx, ay = a[1], bx = b[0] * kx, by = b[1], px = x * kx, py = y;
      var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-18;
      var t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
      d = Math.min(d, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
    }
    return d;
  }
  var best = null, bd = -1, N = 18;
  for (var gx = 0; gx <= N; gx++) for (var gy = 0; gy <= N; gy++) {
    var x = x0 + (x1 - x0) * gx / N, y = y0 + (y1 - y0) * gy / N;
    if (!inside(x, y)) continue;
    var d = dist(x, y); if (d > bd) { bd = d; best = [x, y]; }
  }
  return best || [(x0 + x1) / 2, (y0 + y1) / 2];
}

export function createXemCan(o) {
  var map = o.map, ml = o.maplibregl, box = o.labBox, svg = o.svg, poly = svg.querySelector('polyline'), dot = o.dot;
  var M = null, towers = [], twHidden = null, items = [], els = {}, alt = 0, selUid = null, dimLoai = null, minZoom = o.minZoom || 17.3;

  map.addLayer({ id: 'xc-matrix', type: 'custom', renderingMode: '3d', onAdd: function () {}, render: function (gl, m) { M = m; } });

  function proj(lon, lat, a) {
    if (!M) return null;
    var c = ml.MercatorCoordinate.fromLngLat([lon, lat], a), x = c.x, y = c.y, z = c.z;
    var cx = M[0] * x + M[4] * y + M[8] * z + M[12], cy = M[1] * x + M[5] * y + M[9] * z + M[13], cw = M[3] * x + M[7] * y + M[11] * z + M[15];
    if (!(cw > 0)) return null;
    var cv = map.getCanvas(), W = cv.clientWidth, H = cv.clientHeight;
    return { x: (cx / cw + 1) / 2 * W, y: (1 - cy / cw) / 2 * H };
  }

  function frameTowers() {
    towers.forEach(function (t) {
      var p = proj(t.ll[0], t.ll[1], t.alt), ok = p && !(twHidden === 'both' || twHidden === t.th) && p.x > 0 && p.y > 0 && p.x < map.getCanvas().clientWidth && p.y < map.getCanvas().clientHeight && (t.th === '*' ? (map.getZoom() < 15.5 && map.getZoom() >= 10) : (map.getZoom() < 20.5 && map.getZoom() >= 15.5));
      if (ok) t.el.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + (p.y - 4).toFixed(1) + 'px) translate(-50%,-100%)';
      t.el.classList.toggle('off', !ok);
    });
  }
  function frame() {
    frameTowers();
    if (!items.length) { dot.hidden = true; poly.setAttribute('points', ''); return; }
    var cv = map.getCanvas(), W = cv.clientWidth, H = cv.clientHeight, zoomOk = map.getZoom() >= minZoom, kept = [], selP = null;
    items.forEach(function (it) {
      var el = els[it.uid], p = proj(it.ll[0], it.ll[1], alt);
      if (it.uid === selUid) { selP = p; el.classList.add('off'); return; }
      var ok = zoomOk && p && p.x > 4 && p.x < W - 4 && p.y > 4 && p.y < H - 4;
      if (ok) {
        for (var k = 0; k < kept.length; k++) if (Math.abs(kept[k].x - p.x) < 36 && Math.abs(kept[k].y - p.y) < 30) { ok = false; break; }
      }
      if (ok) { kept.push(p); el.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px) translate(-50%,-50%)'; }
      el.classList.toggle('off', !ok);
    });
    if (selUid !== null && selP) {
      dot.hidden = false; dot.style.transform = 'translate(' + selP.x.toFixed(1) + 'px,' + selP.y.toFixed(1) + 'px) translate(-50%,-50%)';
      var an = o.anchor ? o.anchor() : null;
      if (an) {
        var pts = [[selP.x, selP.y]];
        if (Math.abs(selP.y - an.y) > 14) pts.push([selP.x, an.y]);
        pts.push([an.x, an.y]);
        poly.setAttribute('points', pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '));
      } else poly.setAttribute('points', '');
    } else { dot.hidden = true; poly.setAttribute('points', ''); }
  }
  map.on('render', frame);

  return {
    setTowers: function (list) {
      towers.forEach(function (t) { t.el.remove(); });
      towers = list.map(function (t) { var el = document.createElement('div'); el.className = 'tw-lab off'; el.textContent = t.text; (o.towerBox || document.body).appendChild(el); return { th: t.th, ll: t.ll, alt: t.alt, el: el }; });
      map.triggerRepaint();
    },
    hideTower: function (th) { twHidden = th; frameTowers(); },
    show: function (list, a) {
      box.innerHTML = ''; els = {}; items = list; alt = a;
      list.forEach(function (it) {
        var el = document.createElement('div'); el.className = 'xc-lab off'; el.innerHTML = '<b>' + it.short + '</b><i>' + it.loai + '</i>'; box.appendChild(el); els[it.uid] = el;
        if (dimLoai && it.loai !== dimLoai) el.classList.add('dim');
      });
      map.triggerRepaint(); frame();
    },
    clear: function () { box.innerHTML = ''; els = {}; items = []; selUid = null; frame(); },
    select: function (uid) {
      selUid = uid === undefined ? null : uid;
      var it = items.filter(function (x) { return x.uid === selUid; })[0];
      dot.textContent = it ? it.short : '';
      map.triggerRepaint(); frame();
    },
    setDim: function (loai) {
      dimLoai = loai || null;
      items.forEach(function (it) { els[it.uid].classList.toggle('dim', !!dimLoai && it.loai !== dimLoai); });
    },
    refresh: frame,
    project: proj
  };
}
