/* Canh quan tang 1: cong vien cay xanh low-poly + ho nuoc chuyen dong (three.js r160 qua custom layer cua MapLibre).
   Du lieu: data/canh-quan.json (sinh boi cong-cu/canh-quan.py tu mat bang tang 1 trai tren dat).
   Toa do cuc bo: x = Dong, y = Bac, z = cao (met), goc = data.tam.
   Dung:  var cq = taoCanhQuan({ maplibregl: maplibregl, url: 'data/canh-quan.json', beforeId: undefined });
          cq.add(map); cq.setVisible(true|false); cq.setAnim(true|false); cq.remove();
   Cay hien tu zoom 15, bui nho tu 17.2, nuoc chuyen dong tu 16 (va chi khi dang hien + bat setAnim). */
import * as THREE from '../vendor/three.module.min.js';
import { layBoVe, veChung } from './bo-ve-chung.js';

THREE.ColorManagement.enabled = false;

var VERT_SOLID = [
  'attribute vec3 color; varying vec3 vC; varying vec3 vN; varying vec3 vPw;',
  'void main(){',
  '  vec3 p = position; vec3 n = normal; vec3 tint = vec3(1.0);',
  '  #ifdef USE_INSTANCING', '  p = (instanceMatrix * vec4(position, 1.0)).xyz; n = mat3(instanceMatrix) * normal;', '  #endif',
  '  #ifdef USE_INSTANCING_COLOR', '  tint = instanceColor;', '  #endif',
  '  vC = color * tint; vN = normalize(n); vPw = p;',
  '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
  '}'
].join('\n');
var FRAG_SOLID = [
  'precision highp float; varying vec3 vC; varying vec3 vN; varying vec3 vPw; uniform vec3 uSun; uniform sampler2D uWood; uniform float uWoodOn;',
  'void main(){',
  '  vec3 n = normalize(vN); float dif = max(dot(n, uSun), 0.0);',
  '  float amb = mix(0.62, 0.9, n.z * 0.5 + 0.5);',
  '  vec3 base = vC;',
  // san go quanh ho boi (mau #c7a27a): van go that, thanh ~0,15 m, chi doi do sang de khong doi tong mau
  '  if (uWoodOn > 0.5 && n.z > 0.7 && length(vC - vec3(0.78, 0.635, 0.478)) < 0.03) { vec2 uv = vPw.xy * vec2(0.9, 2.2); float f = 1.0 - smoothstep(0.1, 0.6, max(fwidth(uv.x), fwidth(uv.y))); base *= 1.0 + (dot(texture2D(uWood, uv).rgb, vec3(0.333)) - 0.45) * 1.5 * f; }',
  '  gl_FragColor = vec4(base * (amb + 0.38 * dif), 1.0);',
  '}'
].join('\n');

var VERT_WATER = [
  'varying vec2 vUv; varying vec2 vP;',
  'void main(){ vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
].join('\n');
var FRAG_WATER = [
  'precision highp float; varying vec2 vUv; varying vec2 vP; uniform sampler2D uMask; uniform float uT; uniform vec2 uC;',
  'void main(){',
  '  float m = texture2D(uMask, vUv).r;',
  '  if (m < 0.06) discard;',
  '  float body = smoothstep(0.44, 0.56, m);',
  '  float rim = smoothstep(0.48, 0.58, m) * (1.0 - smoothstep(0.58, 0.76, m));',
  '  vec2 p = vP - uC;',
  '  float h = sin(dot(p, vec2(1.3, 0.7)) * 2.3 + uT * 1.5) * 0.5',
  '          + sin(dot(p, vec2(-0.6, 1.4)) * 3.1 - uT * 1.2) * 0.3',
  '          + sin(length(p) * 4.2 - uT * 2.0) * 0.25;',
  '  vec3 deep = vec3(0.25, 0.60, 0.70), shallow = vec3(0.58, 0.83, 0.85);',
  '  vec3 col = mix(deep, shallow, 0.5 + 0.35 * h);',
  '  float cx = sin(p.x * 3.4 + sin(p.y * 2.2 + uT * 0.9)) * sin(p.y * 3.1 + sin(p.x * 2.0 - uT * 0.7));',
  '  col += vec3(0.30, 0.32, 0.30) * pow(abs(cx), 7.0);',
  '  col += vec3(0.20) * pow(max(h, 0.0), 5.0);',
  '  col = mix(col, vec3(0.95, 0.98, 0.93), rim * 0.55);',
  '  gl_FragColor = vec4(col, body * 0.93);',
  '}'
].join('\n');

var FRAG_SAN = [
  'precision highp float; varying vec2 vUv; uniform sampler2D uTex;',
  'void main(){ vec4 c = texture2D(uTex, vUv); if (c.a < 0.02) discard; gl_FragColor = c; }'
].join('\n');
function hash(a, b) { var x = Math.sin(a * 127.1 + b * 311.7 + 0.37) * 43758.5453; return x - Math.floor(x); }
function hex(h) { var c = new THREE.Color(h); return [c.r, c.g, c.b]; }

/* gop nhieu hinh (da dat vi tri, mau) thanh mot BufferGeometry phang (flat shading) */
function Gom() { this.P = []; this.N = []; this.C = []; }
Gom.prototype.add = function (geo, matrix, col, shade) {
  var g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(matrix); g.computeVertexNormals();
  var pos = g.attributes.position, nor = g.attributes.normal, zs = shade ? shade : null, mn = 1e9, mx = -1e9, i;
  for (i = 0; i < pos.count; i++) { mn = Math.min(mn, pos.getZ(i)); mx = Math.max(mx, pos.getZ(i)); }
  for (i = 0; i < pos.count; i++) {
    this.P.push(pos.getX(i), pos.getY(i), pos.getZ(i)); this.N.push(nor.getX(i), nor.getY(i), nor.getZ(i));
    var k = zs ? (1 - zs + zs * (pos.getZ(i) - mn) / Math.max(mx - mn, 1e-6)) : 1;
    this.C.push(col[0] * k, col[1] * k, col[2] * k);
  }
};
Gom.prototype.geometry = function () {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
  return g;
};
function M(x, y, z, sx, sy, sz, rz) {
  var m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rz || 0), new THREE.Vector3(sx, sy, sz));
  return m;
}
var ZUP = new THREE.Matrix4().makeRotationX(Math.PI / 2);   // xy lech tru/hinh tru three.js (truc Y) -> truc Z

function hinhCay() {
  var g = new Gom();
  var tr = new THREE.CylinderGeometry(0.1, 0.17, 1.8, 6);
  g.add(tr, new THREE.Matrix4().multiplyMatrices(M(0, 0, 0.9, 1, 1, 1), ZUP), hex('#7b5b3f'), 0);
  var ic = new THREE.IcosahedronGeometry(1, 1);
  var tan = [[0, 0, 3.0, 1.55, 1.35], [0.8, 0.3, 2.3, 1.05, 0.95], [-0.7, -0.4, 2.1, 1.0, 0.9], [0.1, -0.8, 3.7, 0.85, 0.8]];
  var cols = ['#4f8353', '#5e9560', '#6ba064', '#58895a'];
  tan.forEach(function (t, i) { g.add(ic.clone(), M(t[0], t[1], t[2], t[3], t[3], t[4], i), hex(cols[i]), 0.3); });
  return g.geometry();
}
function hinhBui() {
  var g = new Gom(), ic = new THREE.IcosahedronGeometry(1, 1);
  g.add(ic.clone(), M(0, 0, 0.42, 0.62, 0.62, 0.5, 0.3), hex('#5c9060'), 0.35);
  g.add(ic.clone(), M(0.45, 0.15, 0.3, 0.4, 0.4, 0.34, 1.2), hex('#6aa56a'), 0.35);
  return g.geometry();
}
function hinhHoa(hexMau) {
  var g = new Gom(), ic = new THREE.IcosahedronGeometry(1, 1);
  g.add(ic.clone(), M(0, 0, 0.3, 0.62, 0.62, 0.4, 0.2), hex('#5f9a62'), 0.3);
  [[0.25, 0.1, 0.62], [-0.3, 0.05, 0.6], [0.0, -0.3, 0.64], [0.1, 0.3, 0.66], [-0.1, 0.0, 0.74]].forEach(function (q, i) {
    g.add(ic.clone(), M(q[0], q[1], q[2], 0.17, 0.17, 0.14, i), hex(hexMau), 0);
  });
  return g.geometry();
}
function hinhNguoiBoi() {
  var g = new Gom(), ic = new THREE.IcosahedronGeometry(1, 1);
  g.add(new THREE.BoxGeometry(0.62, 0.3, 0.2), M(0, 0, 0, 1, 1, 1), hex('#e3b08a'), 0);
  g.add(new THREE.BoxGeometry(0.26, 0.31, 0.21), M(-0.18, 0, 0, 1, 1, 1), hex('#2f6f9e'), 0);
  g.add(ic.clone(), M(0.42, 0, 0.03, 0.14, 0.14, 0.14), hex('#6b4a36'), 0);
  g.add(new THREE.BoxGeometry(0.5, 0.09, 0.08), M(0.12, 0.2, 0.08, 1, 1, 1, 0.5), hex('#e3b08a'), 0);
  g.add(new THREE.BoxGeometry(0.5, 0.09, 0.08), M(0.12, -0.2, 0.08, 1, 1, 1, -0.5), hex('#e3b08a'), 0);
  return g.geometry();
}
var TINT = [[1, 1, 1], [0.9, 1.06, 0.92], [1.1, 1.03, 0.86], [0.86, 0.98, 1.02]];
/* cay dua low-poly: than cong nhe, 9 tau la xoe ru xuong */
function hinhDua() {
  var g = new Gom(), z = 0, x = 0;
  for (var k = 0; k < 5; k++) {
    var h = 1.05; g.add(new THREE.CylinderGeometry(0.13 - k * 0.012, 0.16 - k * 0.012, h, 6), new THREE.Matrix4().multiplyMatrices(M(x, 0, z + h / 2, 1, 1, 1), new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().makeRotationY(0.06 * k), ZUP)), hex(k % 2 ? '#8a6a4a' : '#7a5c3f'), 0);
    z += h * 0.99; x += 0.07 * k;
  }
  for (var i = 0; i < 9; i++) {
    var a = i / 9 * Math.PI * 2 + 0.2, L = 2.3 + 0.3 * hash(i, 2);
    var m = new THREE.Matrix4().makeTranslation(L / 2, 0, 0);
    m.premultiply(new THREE.Matrix4().makeRotationY(0.35 + 0.15 * hash(i, 7)));      // ru xuong
    m.premultiply(new THREE.Matrix4().makeRotationZ(a));
    m.premultiply(new THREE.Matrix4().makeTranslation(x, 0, z));
    g.add(new THREE.BoxGeometry(L, 0.55, 0.05), m, hex(i % 3 ? '#4f9a4c' : '#69ad55'), 0.2);
  }
  g.add(new THREE.IcosahedronGeometry(0.28, 0), M(x, 0, z, 1, 1, 0.8), hex('#6b7a3a'), 0);
  return g.geometry();
}
/* ghe nam hoc be + du che */
function themGheDu(f, cx, cy, ang, du, mauDu) {
  var c = Math.cos(ang), s = Math.sin(ang);
  function P(u, v) { return [cx + c * u - s * v, cy + s * u + c * v]; }
  var p = P(0, 0);
  f.add(new THREE.BoxGeometry(1.9, 0.68, 0.12), M(p[0], p[1], 0.32, 1, 1, 1, ang), hex('#f4f1ea'), 0.15);
  var q = P(0.75, 0); f.add(new THREE.BoxGeometry(0.55, 0.68, 0.1), new THREE.Matrix4().multiplyMatrices(M(q[0], q[1], 0.52, 1, 1, 1, ang), new THREE.Matrix4().makeRotationY(-0.75)), hex('#f4f1ea'), 0.15);
  [[-0.8, -0.28], [-0.8, 0.28], [0.7, -0.28], [0.7, 0.28]].forEach(function (k) { var r = P(k[0], k[1]); f.add(new THREE.BoxGeometry(0.06, 0.06, 0.26), M(r[0], r[1], 0.13, 1, 1, 1), hex('#cfc8bb'), 0); });
  if (du) {
    var d = P(0.2, 0.75);
    f.add(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), new THREE.Matrix4().multiplyMatrices(M(d[0], d[1], 1.2, 1, 1, 1), ZUP), hex('#d9d2c4'), 0);
    f.add(new THREE.ConeGeometry(1.45, 0.55, 10, 1, true), new THREE.Matrix4().multiplyMatrices(M(d[0], d[1], 2.35, 1, 1, 1), ZUP), hex(mauDu), 0.25);
  }
}

export function taoCanhQuan(opts) {
  opts = opts || {};
  var url = opts.url || 'data/canh-quan.json', mlgl = opts.maplibregl || window.maplibregl;
  var map = null, data = null, scene = new THREE.Scene(), camera = null, renderer = null, mc = null, scale = 1;
  var vis = true, anim = true, added = false, removed = false, timer = 0, layerOn = false;
  var gLoi = null, gXe = null, gTrees = null, gBush = null, gFix = null, gDua = null, gHoa = [], sanMesh = null, swimmers = [], waterMeshes = [], disposables = [];
  var U = { uSun: { value: new THREE.Vector3(-0.35, 0.45, 0.82).normalize() }, uWood: { value: null }, uWoodOn: { value: 0 } };
  var uT = { value: 0 };
  var ID = 'canh-quan';
  var lon0 = 0, lat0 = 0, kx = 1, ky = 111320;

  function loc(lon, lat) { return [(lon - lon0) * kx, (lat - lat0) * ky]; }

  function build() {
    var loader0 = new THREE.TextureLoader();
    lon0 = data.tam[0]; lat0 = data.tam[1]; kx = 111320 * Math.cos(lat0 * Math.PI / 180);
    var mat = new THREE.ShaderMaterial({ vertexShader: VERT_SOLID, fragmentShader: FRAG_SOLID, uniforms: U, side: THREE.DoubleSide });
    var matI = mat; disposables.push(mat);
    // cay
    var gc = hinhCay(), mt = new THREE.InstancedMesh(gc, matI, data.cay.length), tmp = new THREE.Matrix4(), col = new THREE.Color();
    data.cay.forEach(function (c, i) {
      var p = loc(c[0], c[1]), s = c[2], h = c[3] / 5.0;
      tmp.compose(new THREE.Vector3(p[0], p[1], 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), hash(c[0], c[1]) * 6.28), new THREE.Vector3(s, s, s * h));
      mt.setMatrixAt(i, tmp); var t = TINT[c[4] % 4]; col.setRGB(t[0], t[1], t[2]); mt.setColorAt(i, col);
    });
    mt.frustumCulled = false; mt.instanceMatrix.needsUpdate = true; if (mt.instanceColor) mt.instanceColor.needsUpdate = true;
    gTrees = mt; scene.add(mt); disposables.push(gc, mt);
    // bui
    var gb = hinhBui(), mb = new THREE.InstancedMesh(gb, matI, data.bui.length);
    data.bui.forEach(function (c, i) {
      var p = loc(c[0], c[1]), s = c[2];
      tmp.compose(new THREE.Vector3(p[0], p[1], 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), hash(c[1], c[0]) * 6.28), new THREE.Vector3(s, s, s));
      mb.setMatrixAt(i, tmp); var t = TINT[c[3] % 4]; col.setRGB(t[0], t[1], t[2]); mb.setColorAt(i, col);
    });
    mb.frustumCulled = false; mb.instanceMatrix.needsUpdate = true; if (mb.instanceColor) mb.instanceColor.needsUpdate = true;
    gBush = mb; scene.add(mb); disposables.push(gb, mb);
    // gian tron + ghe cong
    var f = new Gom(), ic = new THREE.IcosahedronGeometry(1, 1);
    (data.gian || []).forEach(function (gi) {
      var p = loc(gi.tam[0], gi.tam[1]), R = gi.ban_kinh_m, i, a;
      f.add(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 0.14, 28), new THREE.Matrix4().multiplyMatrices(M(p[0], p[1], 0.07, 1, 1, 1), ZUP), hex('#b98a5a'), 0);
      for (i = 0; i < 8; i++) {
        a = i / 8 * Math.PI * 2;
        f.add(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 6), new THREE.Matrix4().multiplyMatrices(M(p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R, 1.25, 1, 1, 1), ZUP), hex('#9c7a52'), 0);
        f.add(new THREE.BoxGeometry(R * 2.05, 0.1, 0.06), new THREE.Matrix4().multiplyMatrices(M(p[0], p[1], 2.52, 1, 1, 1, a / 2), new THREE.Matrix4().makeRotationX(0)), hex('#a98458'), 0);
      }
      f.add(new THREE.TorusGeometry(R, 0.07, 6, 28), M(p[0], p[1], 2.5, 1, 1, 1), hex('#9c7a52'), 0);
      for (i = 0; i < 26; i++) {      // cay leo phu vong gian
        a = i / 26 * Math.PI * 2; var z = 1.2 + hash(i, 3) * 1.6, r = 0.42 + hash(i, 5) * 0.2;
        f.add(ic.clone(), M(p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R, z, r, r, r * 0.9), hex(i % 3 ? '#4f8a53' : '#62a063'), 0.25);
      }
      for (i = 0; i < 12; i++) { a = i / 12 * Math.PI * 2; f.add(ic.clone(), M(p[0] + Math.cos(a) * R * 0.5, p[1] + Math.sin(a) * R * 0.5, 2.6, 0.35, 0.35, 0.22), hex('#5c9a5c'), 0.2); }
    });
    (data.ghe || []).forEach(function (g) {
      var p = loc(g.tam[0], g.tam[1]), rz = (g.xoay_deg || 0) * Math.PI / 180;
      f.add(new THREE.TorusGeometry(1.35, 0.2, 5, 16, Math.PI * 0.85), new THREE.Matrix4().multiplyMatrices(M(p[0], p[1], 0.28, 1, 1, 0.9, rz), new THREE.Matrix4()), hex('#c79a62'), 0.2);
      [[-1, 0.25], [1, 0.25]].forEach(function (q, k) {
        var ca = rz + (k ? Math.PI * 0.85 + 0.18 : -0.18) * 1, cx = p[0] + Math.cos(ca) * 1.75, cy = p[1] + Math.sin(ca) * 1.75;
        f.add(new THREE.CylinderGeometry(0.42, 0.36, 0.5, 10), new THREE.Matrix4().multiplyMatrices(M(cx, cy, 0.25, 1, 1, 1), ZUP), hex('#c0714f'), 0.1);
        f.add(ic.clone(), M(cx, cy, 0.72, 0.42, 0.42, 0.34), hex('#5e9a5e'), 0.3);
      });
    });
    // ho boi: san go quanh ho, ghe nam + du che hai ben canh dai, cay dua o cac goc (kieu sa ban)
    var duaPts = [];
    (data.ho || []).forEach(function (h) {
      if (h.loai !== 'boi' || !h.hinh_chu_nhat) return;
      var r = h.hinh_chu_nhat.map(function (q) { return loc(q[0], q[1]); });
      var e1 = [r[1][0] - r[0][0], r[1][1] - r[0][1]], e3 = [r[3][0] - r[0][0], r[3][1] - r[0][1]];
      var l1 = Math.hypot(e1[0], e1[1]), l3 = Math.hypot(e3[0], e3[1]), cxp = (r[0][0] + r[2][0]) / 2, cyp = (r[0][1] + r[2][1]) / 2;
      var ux = l1 >= l3 ? e1 : e3, lu = Math.max(l1, l3), lv = Math.min(l1, l3), ang = Math.atan2(ux[1], ux[0]);
      var c = Math.cos(ang), sn = Math.sin(ang);
      f.add(new THREE.BoxGeometry(lu + 4.2, lv + 4.6, 0.08), M(cxp, cyp, 0.04, 1, 1, 1, ang), hex('#c7a27a'), 0);      // san go
      var mauDu = ['#ffffff', '#f2a65a', '#3fb0c9', '#ffffff', '#e8615a'];
      [-1, 1].forEach(function (sd) {
        var n = Math.max(2, Math.floor((lu - 1) / 1.5));
        for (var i = 0; i < n; i++) {
          var u = -lu / 2 + 0.8 + (lu - 1.6) * (i + 0.5) / n, v = sd * (lv / 2 + 1.25);
          themGheDu(f, cxp + c * u - sn * v, cyp + sn * u + c * v, ang + Math.PI / 2 * sd, i % 2 === 0, mauDu[(i + (sd > 0 ? 2 : 0)) % mauDu.length]);
        }
      });
      [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1.18], [0, 1.18]].forEach(function (k) {
        var u = k[0] * (lu / 2 + 2.6), v = k[1] * (lv / 2 + 2.9); duaPts.push([cxp + c * u - sn * v, cyp + sn * u + c * v]);
      });
    });
    if (duaPts.length) {
      var gd = hinhDua(), md = new THREE.InstancedMesh(gd, matI, duaPts.length);
      duaPts.forEach(function (p, i) { var s0 = 0.9 + 0.25 * hash(i, 4); tmp.compose(new THREE.Vector3(p[0], p[1], 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), hash(i, 9) * 6.28), new THREE.Vector3(s0, s0, s0)); md.setMatrixAt(i, tmp); md.setColorAt(i, new THREE.Color(1, 1, 1)); });
      md.frustumCulled = false; md.instanceMatrix.needsUpdate = true; if (md.instanceColor) md.instanceColor.needsUpdate = true;
      scene.add(md); disposables.push(gd, md); gDua = md;
    }
    var gf = f.geometry(), fm = new THREE.Mesh(gf, mat); fm.frustumCulled = false; gFix = fm; scene.add(fm); disposables.push(gf);
    setTimeout(function () { new THREE.TextureLoader().load('img/vat-lieu/oak_wood_planks_diff.jpg', function (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; U.uWood.value = t; U.uWoodOn.value = 1; if (map) map.triggerRepaint(); }); }, 2600);
    try { themLoiDiBaiXe(mat); } catch (e) { console.warn('Canh quan: loi di va bai xe', e); }
    // hoa o cac vuon co so
    var hoaMau = ['#f1a9bd', '#f3d36a', '#fbf6ee'];
    for (var hk = 0; hk < 3; hk++) {
      var lst = (data.hoa || []).filter(function (c) { return c[3] === hk; });
      if (!lst.length) continue;
      var gh = hinhHoa(hoaMau[hk]), mh = new THREE.InstancedMesh(gh, matI, lst.length);
      lst.forEach(function (c, i) { var p = loc(c[0], c[1]); tmp.compose(new THREE.Vector3(p[0], p[1], 0), new THREE.Quaternion(), new THREE.Vector3(c[2], c[2], c[2])); mh.setMatrixAt(i, tmp); });
      mh.frustumCulled = false; scene.add(mh); gHoa.push(mh); disposables.push(gh, mh);
    }
    // san the thao + duong chay bo (lop dan len mat dat)
    if (data.san) {
      var cs = data.san.goc.map(function (q) { var p = loc(q[0], q[1]); return [p[0], p[1], 0.03]; }), gs = new THREE.BufferGeometry();
      gs.setAttribute('position', new THREE.Float32BufferAttribute([].concat(cs[0], cs[1], cs[2], cs[3]), 3));
      gs.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); gs.setIndex([0, 2, 1, 0, 3, 2]);
      var ts = loader0.load(data.san.anh, function () { if (map) map.triggerRepaint(); }); ts.anisotropy = 4;
      var ms = new THREE.ShaderMaterial({ vertexShader: VERT_WATER, fragmentShader: FRAG_SAN, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTex: { value: ts } } });
      sanMesh = new THREE.Mesh(gs, ms); sanMesh.frustumCulled = false; sanMesh.renderOrder = 1; scene.add(sanMesh); disposables.push(gs, ms, ts);
    }
    // ho nuoc
    var loader = loader0;
    (data.ho || []).forEach(function (h) {
      var c = h.goc.map(function (q) { var p = loc(q[0], q[1]); return [p[0], p[1], 0.07]; }), geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([].concat(c[0], c[1], c[2], c[3]), 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
      geo.setIndex([0, 2, 1, 0, 3, 2]);
      var tex = loader.load(h.anh, function () { if (map) map.triggerRepaint(); }); tex.anisotropy = 4;
      var cx = (c[0][0] + c[2][0]) / 2, cy = (c[0][1] + c[2][1]) / 2;
      var wm = new THREE.ShaderMaterial({ vertexShader: VERT_WATER, fragmentShader: FRAG_WATER, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uMask: { value: tex }, uT: uT, uC: { value: new THREE.Vector2(cx, cy) } } });
      var me = new THREE.Mesh(geo, wm); me.frustumCulled = false; me.renderOrder = 2; scene.add(me); waterMeshes.push(me); disposables.push(geo, wm, tex);
      if (h.loai === 'boi' && h.hinh_chu_nhat) {
        var r = h.hinh_chu_nhat.map(function (q) { return loc(q[0], q[1]); }), w1 = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), h1 = Math.hypot(r[3][0] - r[0][0], r[3][1] - r[0][1]);
        var long_ = w1 >= h1, A = long_ ? r[0] : r[0], dirL = long_ ? [r[1][0] - r[0][0], r[1][1] - r[0][1]] : [r[3][0] - r[0][0], r[3][1] - r[0][1]], dirS = long_ ? [r[3][0] - r[0][0], r[3][1] - r[0][1]] : [r[1][0] - r[0][0], r[1][1] - r[0][1]];
        var gsw = hinhNguoiBoi(); disposables.push(gsw);
        [0, 1, 2].forEach(function (i) {
          var me2 = new THREE.Mesh(gsw, mat); me2.frustumCulled = false; scene.add(me2);
          swimmers.push({ mesh: me2, A: A, dL: dirL, dS: dirS, lane: 0.25 + i * 0.25, ph: i * 2.1, sp: 0.045 + i * 0.012 });
        });
      }
    });
  }

  /* loi di uon luon mau sang (anh canh quan CDT) + 3 bai do xe 14a, 14b, 14c co vach ke va xe (mat bang tang 1).
     Vi tri bai xe lay tu data/tien-ich.json (14a, 14b, 14c, met quanh tam hai thap). Huong bai xe va so xe la UOC TINH. */
  function xenDuong(pts, w, z, col, f2) {
    // dai phang rong w doc duong gap khuc pts (met), tren mat phang z
    for (var i = 0; i + 1 < pts.length; i++) {
      var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
      var q = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
      [0, 1, 2, 0, 2, 3].forEach(function (k) { f2.P.push(q[k][0], q[k][1], z); f2.N.push(0, 0, 1); f2.C.push(col[0], col[1], col[2]); });
    }
  }
  function catmull(pts, nSub, amp, seed) {
    var out = [];
    for (var i = 0; i + 1 < pts.length; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (var k = 0; k < nSub; k++) {
        var t = k / nSub, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        var y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        var ph = (i + t) * 2.4 + seed; out.push([x + Math.sin(ph) * amp, y + Math.cos(ph * 1.3) * amp]);
      }
    }
    out.push(pts[pts.length - 1]); return out;
  }
  function themLoiDiBaiXe(mat) {
    var f2 = { P: [], N: [], C: [] }, fx = { P: [], N: [], C: [] };
    // 1) loi di sang uon luon noi cac vuon (9 doc sach, 10 lam viec, 11 thu gian, 12 hanh lang, 13 chua lanh)
    var vt = {}; (data.vuon || []).forEach(function (v) { (vt[v.so] = vt[v.so] || []).push(loc(v.tam[0], v.tam[1])); });
    var chuoi = [
      [vt['11'] && vt['11'][0], vt['12'] && vt['12'][0], vt['9'] && vt['9'][0], vt['13'] && vt['13'][0]],
      [vt['9'] && vt['9'][0], vt['10'] && vt['10'][0], vt['10'] && vt['10'][2], vt['10'] && vt['10'][1], vt['13'] && vt['13'][0]]
    ];
    var sang = hex('#ece4d2'), vien = hex('#cfc4ad');
    chuoi.forEach(function (c, ci) {
      var pts0 = c.filter(function (q) { return !!q; }); if (pts0.length < 2) return;
      var pts = [pts0[0]];      // them diem giua lech sang hai ben luan phien de duong uon hinh chu S
      for (var qi = 1; qi < pts0.length; qi++) {
        var qa = pts0[qi - 1], qb = pts0[qi], ql = Math.hypot(qb[0] - qa[0], qb[1] - qa[1]) || 1, off = Math.min(4.5, ql * 0.35) * ((qi + ci) % 2 ? 1 : -1);
        pts.push([(qa[0] + qb[0]) / 2 - (qb[1] - qa[1]) / ql * off, (qa[1] + qb[1]) / 2 + (qb[0] - qa[0]) / ql * off]); pts.push(qb);
      }
      var cv = catmull(pts, 12, 0.7, ci * 3.1);
      xenDuong(cv, 2.1, 0.048, vien, f2); xenDuong(cv, 1.6, 0.056, sang, f2);
    });
    // 2) bai do xe: nen nhua xam, vach trang ke o, xe hop mau (hai hang, loi giua)
    var lon0T = 106.74072592277514, lat0T = 10.857999182344658, kxT = 111320 * Math.cos(lat0T * Math.PI / 180);
    var ang = 29.2 * Math.PI / 180, ux = [-Math.sin(ang), Math.cos(ang)], uy = [-Math.cos(ang), -Math.sin(ang)];   // ux: truc dai (huong len cua mat bang), uy: truc ngang
    var BAI = [{ x: -73.892, y: 4.505, dai: 26, rong: 9.6 }, { x: 79.991, y: 26.393, dai: 22, rong: 9.6 }, { x: 61.547, y: 47.717, dai: 18, rong: 9.6 }];
    var mauXe = ['#f2f2f0', '#3b3f45', '#9aa0a6', '#f2f2f0', '#7d1f2b', '#2a4a6b', '#c9c9c4', '#1f2326'];
    BAI.forEach(function (b, bi) {
      var c = loc(lon0T + b.x / kxT, lat0T + b.y / 111320);
      function P(u, v) { return [c[0] + ux[0] * u + uy[0] * v, c[1] + ux[1] * u + uy[1] * v]; }
      var H = b.dai / 2, W = b.rong / 2, g = [P(-H, -W), P(H, -W), P(H, W), P(-H, W)];
      [0, 1, 2, 0, 2, 3].forEach(function (k) { f2.P.push(g[k][0], g[k][1], 0.05); f2.N.push(0, 0, 1); var q = hex('#6a6c70'); f2.C.push(q[0], q[1], q[2]); });
      var no = Math.floor(b.dai / 2.6), vach = hex('#f4f4f0');
      for (var i = 0; i <= no; i++) { var u = -H + 0.5 + i * (b.dai - 1) / no; [[-W + 0.3, -0.7], [0.7, W - 0.3]].forEach(function (r) { xenDuong([P(u, r[0]), P(u, r[1])], 0.12, 0.062, vach, f2); }); }
      for (var i2 = 0; i2 < no; i2++) {
        var uc = -H + 0.5 + (i2 + 0.5) * (b.dai - 1) / no;
        [[-W + 2.5, 1], [W - 2.5, -1]].forEach(function (r, ri) {
          if (hash(bi * 31 + i2, ri + 2) < 0.3) return;
          var col = hex(mauXe[Math.floor(hash(i2 + bi * 7, ri) * mauXe.length)]), q = P(uc, r[0]), rot = Math.atan2(ux[1], ux[0]);
          var body = new THREE.BoxGeometry(1.75, 4.3, 0.85), cab = new THREE.BoxGeometry(1.55, 2.0, 0.55), gm = new Gomx(fx);
          gm.add(body, M(q[0], q[1], 0.55, 1, 1, 1, rot), col); gm.add(cab, M(q[0], q[1], 1.2, 1, 1, 1, rot), hex('#30363c'));
          body.dispose(); cab.dispose();
        });
      }
    });
    var gA = new THREE.BufferGeometry(); gA.setAttribute('position', new THREE.Float32BufferAttribute(f2.P, 3)); gA.setAttribute('normal', new THREE.Float32BufferAttribute(f2.N, 3)); gA.setAttribute('color', new THREE.Float32BufferAttribute(f2.C, 3));
    var gB = new THREE.BufferGeometry(); gB.setAttribute('position', new THREE.Float32BufferAttribute(fx.P, 3)); gB.setAttribute('normal', new THREE.Float32BufferAttribute(fx.N, 3)); gB.setAttribute('color', new THREE.Float32BufferAttribute(fx.C, 3));
    gLoi = new THREE.Mesh(gA, mat); gLoi.frustumCulled = false; gXe = new THREE.Mesh(gB, mat); gXe.frustumCulled = false;
    scene.add(gLoi); scene.add(gXe); disposables.push(gA, gB);
  }
  function Gomx(t) { this.t = t; }
  Gomx.prototype.add = function (geo, matrix, col) {
    var g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(matrix); g.computeVertexNormals();
    var pos = g.attributes.position, nor = g.attributes.normal;
    for (var i = 0; i < pos.count; i++) { this.t.P.push(pos.getX(i), pos.getY(i), pos.getZ(i)); this.t.N.push(nor.getX(i), nor.getY(i), nor.getZ(i)); this.t.C.push(col[0], col[1], col[2]); }
    g.dispose();
  };

  var layer = {
    id: ID, type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      renderer = layBoVe(m, gl);
      camera = new THREE.Camera();
      mc = mlgl.MercatorCoordinate.fromLngLat([lon0, lat0], 0); scale = mc.meterInMercatorCoordinateUnits();
    },
    render: function (gl, matrix) {
      var z = map.getZoom(), show = vis && z >= 15;
      var mm = matrix && matrix.length === 16 ? matrix : (matrix && (matrix.defaultProjectionData ? matrix.defaultProjectionData.mainMatrix : matrix.modelViewProjectionMatrix));
      var l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(scale, -scale, scale));
      camera.projectionMatrix.fromArray(mm).multiply(l); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      gTrees.visible = gFix.visible = show; if (gLoi) gLoi.visible = show; if (gXe) gXe.visible = show && z >= 16.3; if (gDua) gDua.visible = show; gBush.visible = show && z >= 17.2;
      var water = show && z >= 16;
      waterMeshes.forEach(function (w) { w.visible = show; });
      gHoa.forEach(function (o) { o.visible = show && z >= 16.6; }); if (sanMesh) sanMesh.visible = show;
      var tNow = performance.now() / 1000;
      swimmers.forEach(function (sw) {
        sw.mesh.visible = show && z >= 16.6;
        var u = (tNow * sw.sp + sw.ph) % 2, f = u < 1 ? u : 2 - u, d = u < 1 ? 1 : -1, ff = 0.08 + 0.84 * f;
        var x = sw.A[0] + sw.dL[0] * ff + sw.dS[0] * sw.lane, y = sw.A[1] + sw.dL[1] * ff + sw.dS[1] * sw.lane;
        sw.mesh.position.set(x, y, 0.12 + Math.sin(tNow * 2.4 + sw.ph) * 0.02);
        sw.mesh.rotation.z = Math.atan2(sw.dL[1] * d, sw.dL[0] * d);
      });
      if (water && anim) uT.value = performance.now() / 1000 % 3600;
      if (show) {
        try { veChung(renderer, gl, scene, camera, THREE.LinearSRGBColorSpace); }
        catch (e) { console.error('Canh quan 3D loi khi ve', e); }
      }
      if (water && anim && layerOn && !document.hidden && map.getZoom() >= 17.8 && !(window.__yeu && window.__yeu.dung_hoat_canh)) xinNhip(map);
    }
  };

  var api = {
    add: function (m) {
      if (added) return api; added = true; map = m;
      fetch(url).then(function (r) { return r.json(); }).then(function (d) {
        if (removed) return; data = d; build();
        map.addLayer(layer, opts.beforeId); layerOn = true; map.triggerRepaint();
      }).catch(function (e) { console.error('Canh quan: khong nap duoc du lieu', e); });
      return api;
    },
    setVisible: function (b) { vis = !!b; if (map) map.triggerRepaint(); },
    setAnim: function (b) { anim = !!b; if (map) map.triggerRepaint(); },
    remove: function () {
      removed = true; if (timer) { clearTimeout(timer); timer = 0; }
      if (map && layerOn && map.getLayer(ID)) map.removeLayer(ID);
      layerOn = false; disposables.forEach(function (d) { if (d.dispose) d.dispose(); }); disposables = [];
    },
    info: function () { return data ? { cay: data.cay.length, bui: data.bui.length, ho: (data.ho || []).length } : null; }
  };
  return api;
}

/* nhip ve chung cho moi hoat canh: mot bo hen gio duy nhat (30 lan/giay, may yeu 20) thay cho moi module tu dat setTimeout rieng */
function xinNhip(map) { var N = window.__nhip || (window.__nhip = { t: 0, last: 0 }); if (N.t) return; var Y = window.__yeu || {}, gap = (!map.isMoving() && map.getPixelRatio() > 1.2) ? 100 : (Y.yeu ? 50 : 33); /* dung yen ve net gap doi: hoat canh cham lai 10 lan/giay */ N.t = setTimeout(function () { N.t = 0; N.last = performance.now(); map.triggerRepaint(); }, Math.max(0, gap - (performance.now() - N.last))); }
