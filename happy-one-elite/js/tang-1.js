/* Mot tang dung 3D theo anh mat bang (dung cho tang 1 va tang 12A).
   Du lieu: data/tang-1-3d.json (cong-cu/tang-1-3d.py), data/tang-12a-3d.json (cong-cu/tang-12a-3d.py).
   Cac phan (co phan nao thi dung phan do):
     san     : anh mat bang da cat nen, trai thanh mat san (tang 1 khong can vi anh da nam duoi dat)
     tuong   : tuong trong theo net mat bang          vo  : vach kinh bao ngoai co khung
     doc     : lan can quanh doc xuong ham            cay : cay tren vuon      lan_can : lan can kinh
   Toa do: x = Dong, y = Bac (met), goc = tam hai thap. show(z) dat ca tang len cao do z (mat san).
   API: add(), show(z), hide(), setNight(0..1). */
import * as THREE from '../vendor/three.module.min.js';
import { layBoVe, veChung } from './bo-ve-chung.js';

var LD = new THREE.Vector3(-0.45, -0.6, 0.66).normalize();
function pushBox(arr, q, z0, z1, hex) {
  // q: 4 goc [x,y] theo vong; dung hop dung tu z0 len z1, mau nuong san theo huong mat
  var c = new THREE.Color(hex), P = arr.p, N = arr.n, C = arr.c;
  function tri(a, b, d, n, f) {
    [a, b, d].forEach(function (v) { P.push(v[0], v[1], v[2]); N.push(n[0], n[1], n[2]); C.push(c.r * f, c.g * f, c.b * f); });
  }
  function quad(a, b, d, e, n, f) { tri(a, b, d, n, f); tri(a, d, e, n, f); }
  var b = q.map(function (p) { return [p[0], p[1], z0]; }), t = q.map(function (p) { return [p[0], p[1], z1]; });
  quad(t[0], t[1], t[2], t[3], [0, 0, 1], 1.0);
  for (var i = 0; i < 4; i++) {
    var j = (i + 1) % 4, dx = q[j][0] - q[i][0], dy = q[j][1] - q[i][1], L = Math.hypot(dx, dy) || 1;
    var n = [dy / L, -dx / L, 0], v = new THREE.Vector3(n[0], n[1], 0);
    var f = 0.72 + 0.24 * Math.max(0, v.dot(LD) / 0.75);
    quad(b[i], b[j], t[j], t[i], n, f);
  }
}
function pushPrism(arr, poly, z0, z1, hex, topHex) {
  // khoi lang tru tu da giac bat ky (mat tren tam giac hoa), mat ben to dam theo huong nang
  var c = new THREE.Color(hex), ct = new THREE.Color(topHex || hex), P = arr.p, N = arr.n, C = arr.c;
  var a2 = 0; for (var i = 0; i < poly.length; i++) { var q0 = poly[i], q1 = poly[(i + 1) % poly.length]; a2 += q0[0] * q1[1] - q1[0] * q0[1]; }
  var q = a2 < 0 ? poly.slice().reverse() : poly;
  var tris = THREE.ShapeUtils.triangulateShape(q.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), []);
  tris.forEach(function (t) { t.forEach(function (k) { P.push(q[k][0], q[k][1], z1); N.push(0, 0, 1); C.push(ct.r, ct.g, ct.b); }); });
  for (var j = 0; j < q.length; j++) {
    var a = q[j], b = q[(j + 1) % q.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    var n = [dy / L, -dx / L, 0], f = 0.70 + 0.26 * Math.max(0, (n[0] * LD.x + n[1] * LD.y) / 0.75);
    [[a, z0], [b, z0], [b, z1], [a, z0], [b, z1], [a, z1]].forEach(function (v) { P.push(v[0][0], v[0][1], v[1]); N.push(n[0], n[1], n[2]); C.push(c.r * f, c.g * f, c.b * f); });
  }
}
function vongTron(c, r, n) { var o = []; for (var i = 0; i < (n || 20); i++) { var a = i / (n || 20) * Math.PI * 2; o.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return o; }
function geo(arr) {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(arr.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr.c, 3));
  return g;
}
function seg(a, b, w) { // hop mong doc theo doan a-b, day w
  var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2;
  return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
}

export function createTang1(opts) { return createTangAnh(opts); }
export function createTangAnh(opts) {
  var map = opts.map, D = opts.data, H = D.cao_tuong || 2.6, HK = D.cao_kinh || 3.4;
  var scene = new THREE.Scene(), lift = new THREE.Group(), on = false; scene.add(lift);
  var solid = { p: [], n: [], c: [] }, khung = { p: [], n: [], c: [] }, kinh = [];

  // tuong trong: bo hop qua nho (net vun), gom lai mot luoi
  (D.tuong || []).forEach(function (r) {
    var q = [[r[0], r[1]], [r[2], r[3]], [r[4], r[5]], [r[6], r[7]]];
    var a = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), b = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
    if (Math.max(a, b) < 0.45) return;
    // net 1 px tren anh chi rong ~0,12 m: noi canh ngan ra cho tuong day 0,2 m
    var mn = Math.min(a, b);
    if (mn < 0.2) {
      var ngang = a < b, u = ngang ? [q[1][0] - q[0][0], q[1][1] - q[0][1]] : [q[3][0] - q[0][0], q[3][1] - q[0][1]];
      var lu = Math.hypot(u[0], u[1]) || 1, e = (0.2 - mn) / 2, sx = u[0] / lu * e, sy = u[1] / lu * e;
      var dau = ngang ? [0, 3] : [0, 1];
      q = q.map(function (p, i) { var sg = dau.indexOf(i) >= 0 ? -1 : 1; return [p[0] + sg * sx, p[1] + sg * sy]; });
    }
    pushBox(solid, q, 0, H, '#f4f0e8');
  });

  // vach kinh bao ngoai: kinh xanh nhat trong suot, khung trang moi 1,6 m, dam tren va gờ duoi
  Object.keys(D.vo || {}).forEach(function (k) {
    var v = D.vo[k];
    for (var i = 0; i < v.length; i++) {
      var a = v[i], b = v[(i + 1) % v.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.3) continue;
      kinh.push([a, b]);
      pushBox(khung, seg(a, b, 0.16), 0, 0.25, '#e9e4da');                 // go chan
      pushBox(khung, seg(a, b, 0.22), HK - 0.18, HK, '#f7f4ee');           // dam dau
      var n = Math.max(1, Math.round(L / 1.6));
      for (var s = 0; s <= n; s++) {
        var t = s / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        var d = [(b[0] - a[0]) / L * 0.05, (b[1] - a[1]) / L * 0.05];
        pushBox(khung, seg([p[0] - d[0], p[1] - d[1]], [p[0] + d[0], p[1] + d[1]], 0.12), 0, HK, s === 0 || s === n ? '#dcd6cb' : '#f1ede5');
      }
    }
  });
  // lan can quanh doc xuong ham
  var dc = D.doc || [];
  for (var i = 0; i < dc.length; i++) pushBox(khung, seg(dc[i], dc[(i + 1) % dc.length], 0.2), 0, 1.1, '#e6e1d8');
  // lan can kinh: tay vin trang, tru moi 1,5 m, tam kinh ve chung luoi kinh
  var lanKinh = [];
  (D.lan_can || []).forEach(function (e) {
    var a = e[0], b = e[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2) return;
    pushBox(khung, seg(a, b, 0.08), 1.02, 1.1, '#f7f4ee');
    var n = Math.max(1, Math.round(L / 1.5));
    for (var k = 0; k <= n; k++) { var t = k / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; pushBox(khung, seg([p[0] - 0.03, p[1]], [p[0] + 0.03, p[1]], 0.06), 0, 1.05, '#e9e4da'); }
    lanKinh.push([a, b]);
  });
  /* khoi tien ich dung bang hinh hoc (tang 26): moi muc mot loai
       lang  : khoi lang tru tu da giac p, tu z0 len z1 (san go, bon co, san the thao, phong...), mau ben, mau_tren
       tru   : hinh tru tam c ban kinh r (ghe dau, chau cay, dinh)       ghe : ghe tam nang dai 1,9 m tai c, huong goc (do)
       gian  : gian go tren 4 goc p, cao h (cot + lam che)               khung: khung xich du / luoi tu a toi b, cao h
       vong  : vong luoi tron tam c ban kinh r                             du  : du che nang tai c */
  (D.khoi || []).forEach(function (m) {
    var z0 = m.z0 || 0, z1 = m.z1 === undefined ? z0 + 0.1 : m.z1;
    if (m.k === 'lang') pushPrism(solid, m.p, z0, z1, m.mau, m.mau_tren);
    else if (m.k === 'tru') pushPrism(solid, vongTron(m.c, m.r, m.n || 16), z0, z1, m.mau, m.mau_tren);
    else if (m.k === 'ghe') {
      var g = (m.goc || 0) * Math.PI / 180, ux = Math.cos(g), uy = Math.sin(g), vx = -uy, vy = ux;
      function o(a, b) { return [m.c[0] + ux * a + vx * b, m.c[1] + uy * a + vy * b]; }
      pushBox(khung, [o(-0.95, -0.33), o(0.95, -0.33), o(0.95, 0.33), o(-0.95, 0.33)], 0.15, 0.36, m.mau || '#fbf8f2');
      pushBox(khung, [o(0.45, -0.33), o(0.95, -0.33), o(0.95, 0.33), o(0.45, 0.33)], 0.36, 0.7, m.mau || '#f3e6d4');
    } else if (m.k === 'gian') {
      var q = m.p, h = m.h || 2.6, mau = m.mau || '#8a6a4f';
      q.forEach(function (c) { pushBox(khung, [[c[0] - 0.09, c[1] - 0.09], [c[0] + 0.09, c[1] - 0.09], [c[0] + 0.09, c[1] + 0.09], [c[0] - 0.09, c[1] + 0.09]], 0, h, mau); });
      pushBox(khung, seg(q[0], q[1], 0.14), h - 0.18, h, mau); pushBox(khung, seg(q[3], q[2], 0.14), h - 0.18, h, mau);
      var nl = Math.max(3, Math.round(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 0.45));
      for (var k = 0; k <= nl; k++) { var t = k / nl; pushBox(khung, seg([q[0][0] + (q[1][0] - q[0][0]) * t, q[0][1] + (q[1][1] - q[0][1]) * t], [q[3][0] + (q[2][0] - q[3][0]) * t, q[3][1] + (q[2][1] - q[3][1]) * t], 0.07), h, h + 0.12, mau); }
    } else if (m.k === 'khung') {
      var a = m.a, b = m.b, h2 = m.h || 2.3, mk = m.mau || '#efe9df';
      [a, b].forEach(function (c) { pushBox(khung, [[c[0] - 0.06, c[1] - 0.06], [c[0] + 0.06, c[1] - 0.06], [c[0] + 0.06, c[1] + 0.06], [c[0] - 0.06, c[1] + 0.06]], 0, h2, mk); });
      pushBox(khung, seg(a, b, 0.1), h2 - 0.1, h2, mk);
      if (m.ngoi) { var mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pushBox(khung, seg([mid[0] - (b[0] - a[0]) * 0.18, mid[1] - (b[1] - a[1]) * 0.18], [mid[0] + (b[0] - a[0]) * 0.18, mid[1] + (b[1] - a[1]) * 0.18], 0.5), 0.45, 0.52, '#c9a27a'); }
    } else if (m.k === 'vong') {
      pushPrism(khung, vongTron(m.c, m.r, 28), 0, 0.5, '#7a5a3e');
      pushPrism(khung, vongTron(m.c, m.r * 0.9, 28), 0.5, 0.56, '#3d342e', '#5a4a3d');
    } else if (m.k === 'du') {
      pushBox(khung, [[m.c[0] - 0.04, m.c[1] - 0.04], [m.c[0] + 0.04, m.c[1] - 0.04], [m.c[0] + 0.04, m.c[1] + 0.04], [m.c[0] - 0.04, m.c[1] + 0.04]], 0, 2.3, '#e8e2d8');
      pushPrism(khung, vongTron(m.c, m.r || 1.2, 10), 2.25, 2.4, m.mau || '#f4efe6');
    }
  });

  // cay: than nau, tan la hai khoi cau xanh, to dam nhat theo bong
  var la = { p: [], n: [], c: [] };
  (D.cay || []).forEach(function (c, idx) {
    var s = c[2] || 1, x = c[0], y = c[1];
    pushBox(la, [[x - 0.09, y - 0.09], [x + 0.09, y - 0.09], [x + 0.09, y + 0.09], [x - 0.09, y + 0.09]], 0, 1.3 * s, '#8a6b4a');
    var g = new THREE.IcosahedronGeometry(1, 1), pos = g.attributes.position, nor = g.attributes.normal;
    [[0, 0, 2.0 * s, 1.05 * s, '#6f9f5a'], [0.35 * s, -0.25 * s, 2.55 * s, 0.75 * s, '#86b56c']].forEach(function (b) {
      var col = new THREE.Color(b[4]);
      for (var i = 0; i < pos.count; i++) {
        var nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i), f = 0.72 + 0.28 * Math.max(0, nx * LD.x + ny * LD.y + nz * LD.z) + 0.05 * Math.sin(idx * 7.3 + i);
        la.p.push(x + b[0] + pos.getX(i) * b[3], y + b[1] + pos.getY(i) * b[3], b[2] + pos.getZ(i) * b[3] * 0.85);
        la.n.push(nx, ny, nz); la.c.push(col.r * f, col.g * f, col.b * f);
      }
    });
    g.dispose();
  });

  var matSolid = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  var m1 = new THREE.Mesh(geo(solid), matSolid); m1.frustumCulled = false; lift.add(m1);
  var m2 = new THREE.Mesh(geo(khung), matSolid); m2.frustumCulled = false; lift.add(m2);
  if (la.p.length) { var m3 = new THREE.Mesh(geo(la), matSolid); m3.frustumCulled = false; lift.add(m3); }
  // mat san bang anh mat bang (goc: tren trai, tren phai, duoi trai)
  var sanMat = null;
  if (D.san) {
    var G0 = D.san.goc, tl = G0[0], tr = G0[1], bl = G0[2], br = [tr[0] + bl[0] - tl[0], tr[1] + bl[1] - tl[1]];
    var gs = new THREE.BufferGeometry();
    gs.setAttribute('position', new THREE.Float32BufferAttribute([tl[0], tl[1], 0.04, tr[0], tr[1], 0.04, br[0], br[1], 0.04, bl[0], bl[1], 0.04], 3));
    gs.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    gs.setIndex([0, 2, 1, 0, 3, 2]);
    var tex = new THREE.TextureLoader().load(D.san.anh, function () { map.triggerRepaint(); });
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    sanMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    var ms = new THREE.Mesh(gs, sanMat); ms.frustumCulled = false; ms.renderOrder = 0; lift.add(ms);
  }
  // kinh: mot luoi, ve sau cung, khong ghi chieu sau de thay ben trong
  var kp = [];
  function tam(a, b, z0, z1) { kp.push(a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z1); }
  kinh.forEach(function (e) { tam(e[0], e[1], 0.25, HK - 0.18); });
  lanKinh.forEach(function (e) { tam(e[0], e[1], 0.08, 1.02); });
  var gk = new THREE.BufferGeometry(); gk.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3));
  var matKinh = new THREE.MeshBasicMaterial({ color: '#9fc3d6', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  var mk = new THREE.Mesh(gk, matKinh); mk.frustumCulled = false; mk.renderOrder = 3; lift.add(mk);

  var renderer = null, camera = null, mc = null, scale = 1;
  var layer = {
    id: opts.id || 'tang-1-3d', type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      renderer = layBoVe(m, gl);
      camera = new THREE.Camera();
      mc = opts.maplibregl.MercatorCoordinate.fromLngLat([D.lon0, D.lat0], 0);
      scale = mc.meterInMercatorCoordinateUnits();
    },
    render: function (gl, matrix) {
      if (!on) return;
      var mm = matrix && matrix.length === 16 ? matrix : (matrix && (matrix.defaultProjectionData ? matrix.defaultProjectionData.mainMatrix : matrix.modelViewProjectionMatrix));
      var l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(scale, -scale, scale));
      camera.projectionMatrix.fromArray(mm).multiply(l);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      try { veChung(renderer, gl, scene, camera, THREE.LinearSRGBColorSpace); }
      catch (e) { console.error('Tang 1 3D loi khi ve', e); on = false; }
    }
  };
  return {
    add: function () { if (!map.getLayer(layer.id)) map.addLayer(layer, opts.beforeId); },
    show: function (z) { lift.position.z = z || 0; on = true; map.triggerRepaint(); },
    hide: function () { on = false; map.triggerRepaint(); },
    isOn: function () { return on; },
    setNight: function (n) { matSolid.color.setScalar(1 - 0.5 * n); if (sanMat) sanMat.color.setScalar(1 - 0.45 * n); matKinh.opacity = 0.28 + 0.3 * n; map.triggerRepaint(); }
  };
}
