/* Duong xe chay: vach son giua duong, vien le va xe chay qua lai (three.js r160 qua custom layer).
   Dang dung: duong noi bo truoc du an, ve theo mat duong tren anh mat bang tang 1 (data/duong-noi-bo.json, truyen vao opts.duong).
   Khong co opts.duong thi lay duong tu ban do nen trong ban kinh quanh du an (Nhung da bo cach nay 03/12 vi ra duong lung tung).
   Dung: var dx = taoDuongXe({ map, maplibregl, GHIM, duong: [...], soXe: 8, beforeId: 'tang' }); dx.setAnim(true|false); dx.setVisible(true|false).
   Be rong duong theo cap duong la UOC TINH (khong co so lieu mat cat ngang). Xe la minh hoa, khong phai luu luong that. */
import * as THREE from '../vendor/three.module.min.js';
import { layBoVe, veChung } from './bo-ve-chung.js';

var RONG = { motorway: 22, trunk: 20, primary: 15, secondary: 12, tertiary: 10, minor: 7, service: 4.5 };   // met, UOC TINH
var MAU_XE = ['#f4f4f2', '#2d2f33', '#b9bec4', '#8e1b2e', '#2a5d8f', '#e9e2d0', '#5b6168', '#c9a227', '#f4f4f2', '#3c4a3e'];

function hash(a, b) { var x = Math.sin(a * 127.1 + b * 311.7 + 0.37) * 43758.5453; return x - Math.floor(x); }

export function taoDuongXe(opts) {
  var map = opts.map, mlgl = opts.maplibregl, G = opts.GHIM, R = opts.banKinh || 650;
  var lon0 = G[0], lat0 = G[1], kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 111320;
  var mpp = function (z) { return 78271.517 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, z); };
  function wExpr(m, min) {                                        // be rong theo met, doi ra px theo zoom
    return ['interpolate', ['exponential', 2], ['zoom'], 12, Math.max(min || 0.5, m / mpp(12)), 22, m / mpp(22)];
  }
  var roads = [], built = false, vis = true, anim = true, coDinh = !!opts.duong;
  function fixedRoads() {
    return opts.duong.map(function (d) {
      var pts = d.pts.map(function (c) { return [(c[0] - lon0) * kx, (c[1] - lat0) * ky]; });
      var cum = [0]; for (var i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { cl: 'noi-bo', w: d.rong_m || 7, pts: pts, cum: cum, len: cum[cum.length - 1], ten: d.ten || '', ll: d.pts, vong: !!d.vong };
    });
  }

  /* ---- lay hinh duong tu ban do nen ---- */
  function collect() {
    var src = map.getSource('openmaptiles'); if (!src) return [];
    var classes = Object.keys(RONG);
    var fs = map.querySourceFeatures('openmaptiles', { sourceLayer: 'transportation' });
    if (!fs.length && src.type === 'geojson') fs = map.querySourceFeatures('openmaptiles');
    var seen = {}, out = [];
    fs.forEach(function (f) {
      var cl = f.properties && f.properties.class; if (classes.indexOf(cl) < 0) return;
      if (f.properties.brunnel === 'tunnel') return;
      var g = f.geometry, lines = g.type === 'LineString' ? [g.coordinates] : (g.type === 'MultiLineString' ? g.coordinates : []);
      lines.forEach(function (ln) {
        var pts = ln.map(function (c) { return [(c[0] - lon0) * kx, (c[1] - lat0) * ky]; });
        if (pts.length < 2) return;
        var near = pts.some(function (p) { return Math.hypot(p[0], p[1]) < R; }); if (!near) return;
        var key = cl + ':' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1) + ':' + pts[pts.length - 1][0].toFixed(1);
        if (seen[key]) return; seen[key] = 1;
        var cum = [0]; for (var i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        if (cum[cum.length - 1] < 15) return;
        out.push({ cl: cl, w: RONG[cl], pts: pts, cum: cum, len: cum[cum.length - 1], ten: f.properties.name || '', ll: ln });
      });
    });
    return out;
  }

  /* ---- mat duong + vach son (lop ban do, nam duoi toa nha) ---- */
  function addRoadLayers() {
    var fc = { type: 'FeatureCollection', features: roads.map(function (r) { return { type: 'Feature', properties: { w: r.w, cl: r.cl }, geometry: { type: 'LineString', coordinates: r.ll } }; }) };
    if (coDinh) {                                                   // mat duong da co tren anh mat bang: chi ve vach son giua duong
      map.addSource('duong-xe', { type: 'geojson', data: fc });
      var bf = opts.beforeId && map.getLayer(opts.beforeId) ? opts.beforeId : undefined;
      map.addLayer({ id: 'duong-vach', type: 'line', source: 'duong-xe', minzoom: 16, layout: { 'line-join': 'round' },
        paint: { 'line-color': '#f6f2e8', 'line-width': wExpr(0.15, 0.7), 'line-dasharray': [5, 7], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 16, 0, 16.8, 0.95] } }, bf);
      return;
    }
    if (map.getSource('duong-xe')) { map.getSource('duong-xe').setData(fc); return; }
    map.addSource('duong-xe', { type: 'geojson', data: fc });
    var before = opts.beforeId && map.getLayer(opts.beforeId) ? opts.beforeId : undefined;
    var byW = function (k, min) {   // be rong theo cap duong (thuoc tinh w, met) doi ra px theo zoom
      return ['interpolate', ['exponential', 2], ['zoom'], 12, ['max', min, ['*', ['get', 'w'], k / mpp(12)]], 22, ['*', ['get', 'w'], k / mpp(22)]];
    };
    var fade = ['interpolate', ['linear'], ['zoom'], 14.2, 0, 15, 1];
    map.addLayer({ id: 'duong-le', type: 'line', source: 'duong-xe', minzoom: 14, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#d9d6cf', 'line-width': byW(1.18, 1), 'line-opacity': fade } }, before);
    map.addLayer({ id: 'duong-nhua', type: 'line', source: 'duong-xe', minzoom: 14, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#5f6369', 'line-width': byW(1, 1), 'line-opacity': fade } }, before);
    map.addLayer({ id: 'duong-vach', type: 'line', source: 'duong-xe', minzoom: 16, filter: ['!=', ['get', 'cl'], 'service'], layout: { 'line-join': 'round' },
      paint: { 'line-color': '#f3efe4', 'line-width': wExpr(0.15, 0.6), 'line-dasharray': [6, 8], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 16, 0, 16.6, 0.9] } }, before);
  }

  /* ---- xe: than + cabin, chay hai chieu, lech ve ben phai ---- */
  var scene = new THREE.Scene(), camera = null, renderer = null, mc = null, scale = 1;
  var cars = [], bodyM = null, cabM = null, lightM = null;
  function buildCars() {
    var total = 0; roads.forEach(function (r) { if (r.cl !== 'service') total += r.len; });
    var n = opts.soXe || Math.min(90, Math.max(8, Math.round(total / 55))); if (!total) n = 0;
    cars = [];
    var pick = roads.filter(function (r) { return r.cl !== 'service'; });
    var cham = coDinh ? 0.45 : 1;                                   // duong noi bo: xe chay cham
    for (var i = 0; i < n && pick.length; i++) {
      var acc = hash(i, 3) * total, r = pick[0];
      for (var k = 0; k < pick.length; k++) { if (acc < pick[k].len) { r = pick[k]; break; } acc -= pick[k].len; }
      var bike = hash(i, 11) < 0.35;                           // xe may chiem phan lon duong Viet Nam
      cars.push({ r: r, s: (coDinh ? (i + 0.5 * hash(i, 5)) / n : hash(i, 5)) * r.len, dir: (coDinh ? i % 2 === 0 : hash(i, 7) < 0.5) ? 1 : -1, v: (bike ? 6 + 4 * hash(i, 9) : 7 + 5 * hash(i, 9)) * cham, bike: bike, mau: MAU_XE[i % MAU_XE.length] });
    }
    var mat = new THREE.MeshBasicMaterial({ vertexColors: false });
    var gB = new THREE.BoxGeometry(1, 1, 1); gB.translate(0, 0, 0.5);
    bodyM = new THREE.InstancedMesh(gB, new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, cars.length));
    cabM = new THREE.InstancedMesh(gB, new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, cars.length));
    var col = new THREE.Color();
    cars.forEach(function (c, i) {
      col.set(c.mau); bodyM.setColorAt(i, col);
      col.set(c.bike ? '#3a3d42' : '#26313b'); cabM.setColorAt(i, col);
    });
    [bodyM, cabM].forEach(function (m) { m.frustumCulled = false; if (m.instanceColor) m.instanceColor.needsUpdate = true; scene.add(m); });
    mat.dispose();
  }
  var tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3(), S = new THREE.Vector3();
  function at(r, s) {
    s = Math.max(0, Math.min(r.len - 0.01, s));
    var i = 1; while (i < r.cum.length - 1 && r.cum[i] < s) i++;
    var a = r.pts[i - 1], b = r.pts[i], L = r.cum[i] - r.cum[i - 1] || 1, t = (s - r.cum[i - 1]) / L;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / L, ty: (b[1] - a[1]) / L };
  }
  var last = 0;
  function step(now) {
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    cars.forEach(function (c, i) {
      c.s += c.v * c.dir * dt;
      if (c.s > c.r.len) c.s -= c.r.len; if (c.s < 0) c.s += c.r.len;
      var p = at(c.r, c.s), tx = p.tx * c.dir, ty = p.ty * c.dir, off = c.r.w * (c.bike ? 0.36 : 0.22);
      var x = p.x + ty * off, y = p.y - tx * off, ang = Math.atan2(ty, tx);
      q.setFromAxisAngle(Z, ang);
      if (c.bike) { S.set(1.9, 0.65, 0.9); V.set(x, y, 0.15); }
      else { S.set(4.4, 1.8, 0.85); V.set(x, y, 0.25); }
      tmp.compose(V, q, S); bodyM.setMatrixAt(i, tmp);
      if (c.bike) { S.set(0.5, 0.42, 0.75); V.set(x - tx * 0.2, y - ty * 0.2, 0.95); }
      else { S.set(2.3, 1.62, 0.62); V.set(x - tx * 0.3, y - ty * 0.3, 1.08); }
      tmp.compose(V, q, S); cabM.setMatrixAt(i, tmp);
    });
    bodyM.instanceMatrix.needsUpdate = true; cabM.instanceMatrix.needsUpdate = true;
  }
  var timer = 0;
  function showNow() { return vis && map.getZoom() >= 15.2 && !document.hidden; }
  var layer = {
    id: 'duong-xe-3d', type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      renderer = layBoVe(m, gl);
      camera = new THREE.Camera(); mc = mlgl.MercatorCoordinate.fromLngLat([lon0, lat0], 0); scale = mc.meterInMercatorCoordinateUnits();
    },
    render: function (gl, matrix) {
      if (!cars.length || !showNow()) { last = 0; return; }
      var mm = matrix && matrix.length === 16 ? matrix : (matrix && (matrix.defaultProjectionData ? matrix.defaultProjectionData.mainMatrix : matrix.modelViewProjectionMatrix));
      var l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(scale, -scale, scale));
      camera.projectionMatrix.fromArray(mm).multiply(l); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      if (anim) step(performance.now());
      try { veChung(renderer, gl, scene, camera, THREE.LinearSRGBColorSpace); }
      catch (e) { console.error('Xe chay loi', e); cars = []; }
      if (anim && showNow() && !document.hidden && map.getZoom() >= 17.8 && !(window.__yeu && window.__yeu.dung_hoat_canh)) xinNhip(map);
    }
  };

  function tryBuild() {
    if (built) return;
    if (coDinh) roads = fixedRoads();
    else {
      if (map.getZoom() < 13.5) return;
      var b = map.getBounds(); if (!b.contains(G) && Math.hypot((b.getCenter().lng - lon0) * kx, (b.getCenter().lat - lat0) * ky) > 1500) return;
      roads = collect();
    }
    if (!roads.length) return;
    built = true;
    try { addRoadLayers(); buildCars(); map.addLayer(layer); map.triggerRepaint(); }
    catch (e) { console.error('Duong xe loi', e); }
  }
  if (coDinh) tryBuild(); else map.on('idle', tryBuild);
  return {
    setAnim: function (b) { anim = !!b; map.triggerRepaint(); },
    setVisible: function (b) {
      vis = !!b; ['duong-le', 'duong-nhua', 'duong-vach'].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis ? 'visible' : 'none'); });
      map.triggerRepaint();
    },
    info: function () { return { duong: roads.length, xe: cars.length }; }
  };
}

/* nhip ve chung cho moi hoat canh: mot bo hen gio duy nhat (30 lan/giay, may yeu 20) thay cho moi module tu dat setTimeout rieng */
function xinNhip(map) { var N = window.__nhip || (window.__nhip = { t: 0, last: 0 }); if (N.t) return; var Y = window.__yeu || {}, gap = (!map.isMoving() && map.getPixelRatio() > 1.2) ? 100 : (Y.yeu ? 50 : 33); /* dung yen ve net gap doi: hoat canh cham lai 10 lan/giay */ N.t = setTimeout(function () { N.t = 0; N.last = performance.now(); map.triggerRepaint(); }, Math.max(0, gap - (performance.now() - N.last))); }
