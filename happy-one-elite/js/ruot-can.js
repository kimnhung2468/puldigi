/* Ruot can theo ban ve layout cua chu dau tu (CDT).
   Du lieu: data/layout-loai-can.json, sinh boi cong-cu/ruot-can/loai-can.py.
     kieu : 6 kieu can (1BR, 1BR+ hai ban, 2BR, 2BR goc, 2BR+), moi kieu co tuong (hinh chu nhat), san, o gach, do dac, toa do met he cuc bo
     can  : moi can tren tang dien hinh tro toi mot kieu, kem ma tran 2x2 va tinh tien (xoay, lat guong cho dung vien that)
   Moi kieu chi dung hinh hoc MOT LAN (gop mesh: san go, san gach, tuong + do dac), cac can cung kieu dung chung hinh hoc, chi khac ma tran va mau.
   Tuong cao 1,2 m (cat ngang de nhin tu tren xuong), dinh tuong nau dam nhu net tuong tren ban ve. Do dac la khoi don gian, cao toi da khoang 1,15 m. */
import * as THREE from '../vendor/three.module.min.js';

var C = {
  tuong: '#ece6db', tuongDinh: '#5d4c41', go: '#c9ad84', gach: '#c9ced1',
  khung: '#b48a62', nem: '#ebe7df', goi: '#f3f1ec', navy: '#324f7e', xam: '#8d8e93',
  tab: '#d9b98a', den: '#2b2f33', sofa: '#8d98a5', sofaT: '#6f7b88', sofaN: '#a2adb9', tham: '#7b90a8', thamTron: '#d6ccbc',
  banTrang: '#eeebe5', chan: '#a98760', ghe: '#35507d', quay: '#e2dccf', quayMat: '#cbc4b6', thep: '#b6bec5', tuLanh: '#c5ccd2',
  su: '#f4f4f1', suT: '#dfe3e5', ke: '#d9be93', tuAo: '#cdb690', hop: '#6b625a', cay: '#6f9a58', chau: '#8b6a4b', go2: '#d7b98a'
};
var HUONG = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };

function Buf() { this.p = []; this.n = []; this.c = []; this.uv = []; }
Buf.prototype.tri = function (a, b, d, n, col, uvs) {
  var s = this;[a, b, d].forEach(function (v, i) { s.p.push(v[0], v[1], v[2]); s.n.push(n[0], n[1], n[2]); s.c.push(col[0], col[1], col[2]); s.uv.push(uvs ? uvs[i][0] : 0, uvs ? uvs[i][1] : 0); });
};
Buf.prototype.tris = function () { return this.p.length / 9; };
Buf.prototype.geo = function () {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
  return g;
};
function rgb(hex) { var c = new THREE.Color(hex); return [c.r, c.g, c.b]; }
var CO = {}; function mau(hex) { return CO[hex] || (CO[hex] = rgb(hex)); }

/* khoi lang tru tu da giac q (met) tu z0 len z1: mat tren, cac mat ben (khong mat duoi) */
function lang(B, q, z0, z1, hex, topHex) {
  var col = mau(hex), top = mau(topHex || hex), n = q.length, a2 = 0, i;
  for (i = 0; i < n; i++) { var u = q[i], w = q[(i + 1) % n]; a2 += u[0] * w[1] - w[0] * u[1]; }
  if (a2 < 0) q = q.slice().reverse();
  if (n === 4) {
    B.tri([q[0][0], q[0][1], z1], [q[1][0], q[1][1], z1], [q[2][0], q[2][1], z1], [0, 0, 1], top);
    B.tri([q[0][0], q[0][1], z1], [q[2][0], q[2][1], z1], [q[3][0], q[3][1], z1], [0, 0, 1], top);
  } else {
    var tr = THREE.ShapeUtils.triangulateShape(q.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), []);
    tr.forEach(function (t) { B.tri([q[t[0]][0], q[t[0]][1], z1], [q[t[1]][0], q[t[1]][1], z1], [q[t[2]][0], q[t[2]][1], z1], [0, 0, 1], top); });
  }
  for (i = 0; i < n; i++) {
    var p = q[i], r = q[(i + 1) % n], dx = r[0] - p[0], dy = r[1] - p[1], L = Math.hypot(dx, dy); if (L < 1e-6) continue;
    var nn = [dy / L, -dx / L, 0];
    B.tri([p[0], p[1], z0], [r[0], r[1], z0], [r[0], r[1], z1], nn, col); B.tri([p[0], p[1], z0], [r[0], r[1], z1], [p[0], p[1], z1], nn, col);
  }
}
function rect(B, x0, y0, x1, y1, z0, z1, hex, top) { lang(B, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, hex, top); }
function elip(B, cx, cy, rx, ry, z0, z1, hex, top, n) {
  n = n || 12; var q = []; for (var i = 0; i < n; i++) { var a = i / n * 2 * Math.PI; q.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  /* da giac loi n dinh: tam giac quat cho mat tren, mat ben nhu lang */
  var col = mau(hex), tp = mau(top || hex);
  for (i = 1; i < n - 1; i++) B.tri([q[0][0], q[0][1], z1], [q[i][0], q[i][1], z1], [q[i + 1][0], q[i + 1][1], z1], [0, 0, 1], tp);
  for (i = 0; i < n; i++) {
    var p = q[i], r = q[(i + 1) % n], dx = r[0] - p[0], dy = r[1] - p[1], L = Math.hypot(dx, dy) || 1, nn = [dy / L, -dx / L, 0];
    B.tri([p[0], p[1], z0], [r[0], r[1], z0], [r[0], r[1], z1], nn, col); B.tri([p[0], p[1], z0], [r[0], r[1], z1], [p[0], p[1], z1], nn, col);
  }
}

/* ---- do dac: khung toa do cua do vat (u huong 'dau/lung', v vuong goc) ---- */
function doVat(B, o) {
  var b = o.b, x0 = b[0], y0 = b[1], x1 = b[2], y1 = b[3], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0, k = o.k;
  var u = HUONG[o.h || 'E'], v = [-u[1], u[0]];
  var Lu = Math.abs(u[0]) * w + Math.abs(u[1]) * h, Lv = Math.abs(u[0]) * h + Math.abs(u[1]) * w;
  function P(a, c) { return [cx + u[0] * a + v[0] * c, cy + u[1] * a + v[1] * c]; }
  function hv(a0, a1, c0, c1, z0, z1, hex, top) { lang(B, [P(a0, c0), P(a1, c0), P(a1, c1), P(a0, c1)], z0, z1, hex, top); }
  var L2 = Lu / 2, W2 = Lv / 2;
  switch (k) {
    case 'giuong': {
      var blanket = o.mau === 'xam' ? C.xam : (o.mau === 'olive' ? '#7d8560' : (o.mau === 'teal' ? '#2f5d55' : C.navy));
      hv(-L2, L2, -W2, W2, 0, 0.30, C.khung);
      hv(-L2 + 0.04, L2 - 0.03, -W2 + 0.04, W2 - 0.04, 0.30, 0.50, C.nem);
      hv(-0.35 * Lu, 0, -W2 + 0.04, W2 - 0.04, 0.50, 0.545, blanket);
      hv(L2 - 0.62, L2 - 0.12, -W2 + 0.10, -0.03, 0.50, 0.62, C.goi);
      hv(L2 - 0.62, L2 - 0.12, 0.03, W2 - 0.10, 0.50, 0.62, C.goi);
      hv(L2 - 0.06, L2, -W2, W2, 0, 0.95, C.khung, C.chan);
      break;
    }
    case 'tab': rect(B, x0, y0, x1, y1, 0, 0.45, C.tab); elip(B, cx, cy, Math.min(w, h) * 0.28, Math.min(w, h) * 0.28, 0.45, 0.58, '#f1e2b4', '#fbf1cf', 8); break;
    case 'tu_ao': rect(B, x0, y0, x1, y1, 0, 1.12, C.tuAo, '#e0cdaa'); break;
    case 'tu': rect(B, x0, y0, x1, y1, 0, 1.12, C.ke, '#e6d3ad'); break;
    case 'ke': rect(B, x0, y0, x1, y1, 0, 0.55, C.ke, '#e6d3ad'); break;
    case 'ke_tv':
      hv(-L2, L2, -W2, W2, 0, 0.45, C.tab);
      hv(L2 - 0.08, L2 - 0.03, -W2 * 0.8, W2 * 0.8, 0.5, 1.1, C.den);
      break;
    case 'sofa':
      var sc = o.mau === 'kem' ? ['#e4dccd', '#cfc5b3', '#efe8da'] : [C.sofa, C.sofaT, C.sofaN];
      hv(-L2, L2, -W2, W2, 0, 0.42, sc[0]);
      hv(L2 - 0.2, L2, -W2, W2, 0.42, 0.80, sc[1]);
      hv(-L2, L2, -W2, -W2 + 0.16, 0.42, 0.62, sc[1]); hv(-L2, L2, W2 - 0.16, W2, 0.42, 0.62, sc[1]);
      for (var s = 0; s < 3; s++) { var c0 = -W2 + 0.18 + s * (Lv - 0.36) / 3; hv(-L2 + 0.05, L2 - 0.22, c0 + 0.02, c0 + (Lv - 0.36) / 3 - 0.02, 0.42, 0.5, sc[2]); }
      break;
    case 'ban_tra': elip(B, cx, cy, w / 2, h / 2, 0, 0.30, C.chan, C.chan, 14); elip(B, cx, cy, w / 2, h / 2, 0.30, 0.38, '#e9e2d4', '#f2ede2', 14); break;
    case 'tham': rect(B, x0, y0, x1, y1, 0.035, 0.05, C.tham); break;
    case 'tham_tron': elip(B, cx, cy, w / 2, h / 2, 0.035, 0.045, C.thamTron, C.thamTron, 16); break;
    case 'ban_an': {
      hv(-L2, L2, -W2, W2, 0.70, 0.75, C.banTrang);
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) { hv(s[0] * (L2 - 0.1) - 0.035, s[0] * (L2 - 0.1) + 0.035, s[1] * (W2 - 0.1) - 0.035, s[1] * (W2 - 0.1) + 0.035, 0, 0.70, C.chan); });
      break;
    }
    case 'ghe':
      hv(-L2, L2, -W2, W2, 0, 0.44, C.ghe);
      if (o.h) hv(L2 - 0.07, L2, -W2, W2, 0.44, 0.86, C.ghe);
      break;
    case 'ghe_bo': {
      var gb = o.mau === 'kem' ? '#e6dccb' : C.ghe;
      hv(-L2, L2, -W2, W2, 0, 0.42, gb);
      hv(L2 - 0.16, L2, -W2, W2, 0.42, 0.8, gb);
      break;
    }
    case 'ghe_tron': elip(B, cx, cy, Math.min(w, h) / 2 * 0.8, Math.min(w, h) / 2 * 0.8, 0, 0.45, '#cdb48b', '#dcc7a2', 10); break;
    case 'ban_tron': elip(B, cx, cy, w / 2, h / 2, 0, 0.5, '#d8c9b0', '#e6dac5', 10); break;
    case 'ban_lam_viec': rect(B, x0, y0, x1, y1, 0, 0.75, C.go2, '#e4cba0'); break;
    case 'bep_dai':
      hv(-L2, L2, -W2, W2, 0, 0.88, C.quay);
      hv(-L2, L2, -W2, W2, 0.88, 0.91, C.quayMat);
      break;
    case 'dao_bep': rect(B, x0, y0, x1, y1, 0, 0.88, C.quay); rect(B, x0, y0, x1, y1, 0.88, 0.92, '#f3eee4'); break;
    case 'bep_tu': rect(B, x0, y0, x1, y1, 0.91, 0.94, C.den); break;
    case 'chau_rua': rect(B, x0, y0, x1, y1, 0.91, 0.94, C.thep); break;
    case 'tu_lanh': rect(B, x0, y0, x1, y1, 0, 1.12, C.tuLanh, '#d6dce1'); break;
    case 'may_giat':
      rect(B, x0, y0, x1, y1, 0, 0.85, '#efefec');
      elip(B, cx, cy, Math.min(w, h) * 0.34, Math.min(w, h) * 0.34, 0.85, 0.87, '#6e7378', '#7e848a', 10);
      break;
    case 'bon_cau':
      hv(L2 - 0.2, L2, -W2 + 0.03, W2 - 0.03, 0, 0.78, C.su, C.suT);
      elip(B, P(-0.08, 0)[0], P(-0.08, 0)[1], (Lu - 0.2) / 2 * (Math.abs(u[0]) ? 1 : 0) + (Lv / 2 - 0.03) * (Math.abs(u[0]) ? 0 : 1), (Lu - 0.2) / 2 * (Math.abs(u[1]) ? 1 : 0) + (Lv / 2 - 0.03) * (Math.abs(u[1]) ? 0 : 1), 0, 0.4, C.su, C.suT, 10);
      break;
    case 'lavabo':
      hv(-L2, L2, -W2, W2, 0, 0.82, '#e8e5df', '#d4d8da');
      elip(B, cx, cy, Math.max(0.1, w / 2 - 0.1), Math.max(0.1, h / 2 - 0.1), 0.82, 0.835, '#f7f7f5', '#f7f7f5', 8);
      break;
    case 'khay_tam': rect(B, x0, y0, x1, y1, 0, 0.1, '#e6eaec'); break;
    case 'hop': rect(B, x0, y0, x1, y1, 0, 1.1, C.hop, '#7a7066'); break;
    case 'cay':
      elip(B, cx, cy, Math.min(w, h) * 0.22, Math.min(w, h) * 0.22, 0, 0.3, C.chau, C.chau, 8);
      elip(B, cx, cy, Math.min(w, h) * 0.5, Math.min(w, h) * 0.5, 0.3, 0.7, C.cay, '#86b06a', 9);
      break;
    default: break;
  }
}

/* tex van go + gach ve bang code, o 2,4 m */
function texGo(base) {
  var cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; var g = cv.getContext('2d'), c0 = new THREE.Color(base).convertLinearToSRGB();
  for (var i = 0; i < 16; i++) {
    var k = 0.93 + 0.1 * ((i * 37) % 7) / 7;
    g.fillStyle = 'rgb(' + Math.round(Math.min(1, c0.r * k) * 255) + ',' + Math.round(Math.min(1, c0.g * k) * 255) + ',' + Math.round(Math.min(1, c0.b * k) * 255) + ')';
    g.fillRect(0, i * 16, 256, 16);
    g.fillStyle = 'rgba(70,45,25,0.16)'; g.fillRect(0, i * 16, 256, 1);
    var off = ((i * 97) % 5) * 51; g.fillRect(off, i * 16, 1, 16); g.fillRect((off + 128) % 256, i * 16, 1, 16);
  }
  for (var j = 0; j < 220; j++) { g.fillStyle = 'rgba(70,45,25,' + (0.025 + 0.03 * ((j * 13) % 5) / 5) + ')'; g.fillRect((j * 71) % 256, (j * 29) % 256, 18 + (j % 20), 1); }
  var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function texGach(base) {
  var cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; var g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.fillStyle = 'rgba(90,100,110,0.22)';
  for (var i = 0; i <= 2; i++) { g.fillRect(i * 64, 0, 2, 128); g.fillRect(0, i * 64, 128, 2); }
  var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* hinh hoc mot kieu can: {go, gach, do} la ba BufferGeometry dung chung cho moi can cung kieu */
function dungKieu(K, H, ngoai) {
  var bGo = new Buf(), bGach = new Buf(), bDo = new Buf(), z, white = [1, 1, 1];
  function sanTri(B, poly, zz, uvk) {
    var a2 = 0, i; for (i = 0; i < poly.length; i++) { var p = poly[i], q = poly[(i + 1) % poly.length]; a2 += p[0] * q[1] - q[0] * p[1]; }
    var Q = a2 < 0 ? poly.slice().reverse() : poly;
    var tr = THREE.ShapeUtils.triangulateShape(Q.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), []);
    tr.forEach(function (t) {
      var a = Q[t[0]], b = Q[t[1]], d = Q[t[2]];
      B.tri([a[0], a[1], zz], [b[0], b[1], zz], [d[0], d[1], zz], [0, 0, 1], white, [[a[0] / uvk, a[1] / uvk], [b[0] / uvk, b[1] / uvk], [d[0] / uvk, d[1] / uvk]]);
    });
  }
  sanTri(bGo, K.san, 0.02, 2.4);
  K.gach.forEach(function (g) { sanTri(bGach, [[g[0], g[1]], [g[2], g[1]], [g[2], g[3]], [g[0], g[3]]], 0.03, 1.2); });
  K.tuong.forEach(function (r) { rect(bDo, r[0], r[1], r[2], r[3], 0, H, C.tuong, C.tuongDinh); });
  K.tuong_cong.forEach(function (p) { lang(bDo, p, 0, H, C.tuong, C.tuongDinh); });
  K.do.forEach(function (o) { doVat(bDo, o); });
  if (ngoai && K.do_ngoai) K.do_ngoai.forEach(function (o) { doVat(bDo, o); });   // do ngoai san vuon: chi ve khi duoc bat (can san-vuon.json cua phong toa nha de dat dung cho)
  return { go: bGo, gach: bGach, do: bDo };
}

/* dung toan bo: towers {A,B} la THREE.Group; data = layout-loai-can.json; vo = doan vo ngoai tu mau-can.json (kinh, lan can logia, tuong ngoai) */
export function dungRuot(L, vo, towers, tuongThapGan, tuyChon) {
  tuyChon = tuyChon || {};
  var H = L.cao_tuong || 1.2;
  var tex = { go: texGo('#d3b891'), gach: texGach('#cdd2d5') };
  var mats = [], unitRec = {}, tris = { A: 0, B: 0, rieng: 0 }, hinh = {}, nhom = {}, rieng = {};
  Object.keys(L.kieu).forEach(function (k) {
    var b = dungKieu(L.kieu[k], H, tuyChon.ngoai || L.kieu[k].chua_dat);   /* kieu 2brg, sv chi dung o tang rieng 23-25: luon kem do ngoai san vuon */ hinh[k] = { go: b.go.geo(), gach: b.gach.geo(), do: b.do.geo(), n: [b.go.tris(), b.gach.tris(), b.do.tris()] };
  });
  function mat(map_) { var m = new THREE.MeshLambertMaterial({ vertexColors: true, map: map_ || null, side: THREE.DoubleSide }); mats.push(m); return m; }
  Object.keys(L.can).forEach(function (ma) {
    var c = L.can[ma], h = hinh[c.kieu]; if (!h) return;
    var g = new THREE.Group(), list = [];
    var M = new THREE.Matrix4().set(c.m[0], c.m[1], 0, c.t[0], c.m[2], c.m[3], 0, c.t[1], 0, 0, 1, 0, 0, 0, 0, 1);
    g.matrixAutoUpdate = false; g.matrix.copy(M); g.matrixWorldNeedsUpdate = true;
    [[h.go, tex.go], [h.gach, tex.gach], [h.do, null]].forEach(function (a) {
      var mm = new THREE.Mesh(a[0], mat(a[1])); mm.frustumCulled = false; g.add(mm); list.push(mm.material);
    });
    nhom[ma] = g; (towers[c.th] || towers.A).add(g); tris[c.th] = (tris[c.th] || 0) + h.n[0] + h.n[1] + h.n[2];
    unitRec[c.uid] = { mats: list, s: {} };
  });
  /* tang rieng (23-25): can san vuon thay ruot can dien hinh nam sat. Moi muc: kieu, ma tran, da giac san vuon (met he khoi toa), danh sach ma can dien hinh bi thay.
     Nhom an san, chi hien khi tang duoc chon (can-3d.js: show(zSan, th, tang)). Ruot can dien hinh bi thay se an trong luc do. */
  Object.keys(L.tang_rieng || {}).forEach(function (tg) {
    rieng[tg] = [];
    L.tang_rieng[tg].forEach(function (e) {
      var h = hinh[e.kieu]; if (!h) return;
      var g = new THREE.Group(), list = [], M = new THREE.Matrix4().set(e.m[0], e.m[1], 0, e.t[0], e.m[2], e.m[3], 0, e.t[1], 0, 0, 1, 0, 0, 0, 0, 1);
      g.matrixAutoUpdate = false; g.matrix.copy(M); g.matrixWorldNeedsUpdate = true; g.visible = false;
      [[h.go, tex.go], [h.gach, tex.gach], [h.do, null]].forEach(function (a) {
        var mm = new THREE.Mesh(a[0], mat(a[1])); mm.frustumCulled = false; g.add(mm); list.push(mm.material);
        tris.rieng += a[0].attributes.position.count / 3;
      });
      var thp = (L.can[e.thay_ma[0]] || {}).th || 'A', tw = towers[thp] || towers.A;
      tw.add(g);
      var gv = null;
      if (e.vuon) {   /* san go ngoai vuon: da giac thang tu san-vuon.json, nen go nhat hon trong nha */
        var bv = new Buf(), q = e.vuon, a2 = 0, i;
        for (i = 0; i < q.length; i++) { var p0 = q[i], p1 = q[(i + 1) % q.length]; a2 += p0[0] * p1[1] - p1[0] * p0[1]; }
        var Q = a2 < 0 ? q.slice().reverse() : q;
        THREE.ShapeUtils.triangulateShape(Q.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), []).forEach(function (t) {
          var u = Q[t[0]], v = Q[t[1]], w = Q[t[2]];
          bv.tri([u[0], u[1], 0.04], [v[0], v[1], 0.04], [w[0], w[1], 0.04], [0, 0, 1], [1, 1, 1], [[u[0] / 2.4, u[1] / 2.4], [v[0] / 2.4, v[1] / 2.4], [w[0] / 2.4, w[1] / 2.4]]);
        });
        gv = new THREE.Group(); gv.visible = false;
        var mv = new THREE.Mesh(bv.geo(), mat(tex.go)); mv.frustumCulled = false; gv.add(mv); list.push(mv.material); tw.add(gv); tris.rieng += bv.tris();
      }
      e.thay_ma.forEach(function (ma) { var r = unitRec[(L.can[ma] || {}).uid]; if (r) r.mats = r.mats.concat(list); });
      rieng[tg].push({ g: g, gv: gv, thay: e.thay_ma, ma: e.ma_san_vuon, kieu: e.kieu, suy_ra: !!e.suy_ra });
    });
  });
  /* vo ngoai: tuong cung mau tuong trong, vach kinh, lan can logia */
  var bV = { A: new Buf(), B: new Buf() }, kinh = { A: [], B: [] };
  function doan(B, a, b, day, z0, z1, hex, top) {
    var dx = b[0] - a[0], dy = b[1] - a[1], Ln = Math.hypot(dx, dy) || 1, nx = -dy / Ln * day / 2, ny = dx / Ln * day / 2;
    lang(B, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], z0, z1, hex, top);
  }
  (vo || []).forEach(function (r) {
    var th = tuongThapGan((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2), B = bV[th];
    var dx = r.b[0] - r.a[0], dy = r.b[1] - r.a[1], Ln = Math.hypot(dx, dy); if (Ln < 0.05) return;
    var nx = dy / Ln, ny = -dx / Ln;
    function lui(p, d) { return [p[0] - nx * d, p[1] - ny * d]; }
    if (r.k === 'tuong') { doan(B, lui(r.a, 0.1), lui(r.b, 0.1), 0.2, 0, H, C.tuong, C.tuongDinh); return; }
    var hk = r.k === 'logia' ? 1.0 : H;
    doan(B, lui(r.a, 0.06), lui(r.b, 0.06), 0.1, 0, 0.1, '#e9e6e0');
    doan(B, lui(r.a, 0.06), lui(r.b, 0.06), 0.1, hk - 0.05, hk, '#e9e6e0');
    var nm = Math.max(1, Math.round(Ln / 1.2));
    for (var i = 0; i <= nm; i++) {
      var t = i / nm, p = [r.a[0] + dx * t, r.a[1] + dy * t], e = [dx / Ln * 0.03, dy / Ln * 0.03];
      doan(B, lui([p[0] - e[0], p[1] - e[1]], 0.06), lui([p[0] + e[0], p[1] + e[1]], 0.06), 0.08, 0, hk, '#e9e6e0');
    }
    kinh[th].push([lui(r.a, 0.06), lui(r.b, 0.06), hk]);
  });
  var matVo = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  var matKinh = new THREE.MeshBasicMaterial({ color: '#a9cbe0', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  ['A', 'B'].forEach(function (th) {
    if (bV[th].p.length) { var m2 = new THREE.Mesh(bV[th].geo(), matVo); m2.frustumCulled = false; towers[th].add(m2); tris[th] += bV[th].tris(); }
    var kp = []; kinh[th].forEach(function (k) { var a = k[0], b = k[1], h = k[2]; kp.push(a[0], a[1], 0.1, b[0], b[1], 0.1, b[0], b[1], h, a[0], a[1], 0.1, b[0], b[1], h, a[0], a[1], h); });
    if (kp.length) { var gk = new THREE.BufferGeometry(); gk.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); var mk = new THREE.Mesh(gk, matKinh); mk.frustumCulled = false; mk.renderOrder = 3; towers[th].add(mk); tris[th] += kp.length / 9; }
  });
  return { rec: unitRec, mats: mats, matVo: matVo, matKinh: matKinh, tris: tris, hinh: hinh, nhom: nhom, rieng: rieng };
}
