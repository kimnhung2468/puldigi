/* Mat cat can ho tang dien hinh dung bang hinh hoc theo tung can (kieu "mau can").
   Du lieu: data/mau-can.json, sinh boi cong-cu/mau-can/mau-can.py tu mat bang tang dien hinh CDT:
     tuong : tuong trong can (hop thang truc tung khu), gan thap A / B
     can   : moi can co san tung phong (khach, ngu, wc, logia) va do vat (giuong, sofa, ban an, ke bep, ke TV, bon cau, lavabo)
     vo    : vo ngoai o tang cat (doan tuong, vach kinh, lan can logia) lay tu data/mat-ngoai.json
   Do vat dung tu cac khoi hop don gian (khung giuong, nem, goi, chan; dem sofa, lung, tay vin...), kich thuoc thong dung.
   San go / gach ve bang anh nho tu ve bang code (khong dung anh ngoai), van go chay theo truc can.
   Tu 04/12: neu co data/layout-loai-can.json (ruot-can.js, bo cuc theo ban ve CDT tung kieu can) thi dung ban do, khong thi dung kieu cu ben duoi.
   API giong noi-that.js: add(), show(zSan, th), hide(), setUnit(uid, trangThai), clearUnits(), setNight(0..1). */
import * as THREE from '../vendor/three.module.min.js';
import { layBoVe, veChung } from './bo-ve-chung.js';
import { dungRuot } from './ruot-can.js';

var LD = new THREE.Vector3(-0.45, -0.6, 0.66).normalize();
var MAU = {
  tuong: '#f6f3ee', tuongTren: '#d9d2c7', khungKinh: '#eceae5', kinh: '#a9cbe0',
  go: '#c99a6b', goToi: '#a87b55', nem: '#fbfaf7', goi: '#ffffff', vai: ['#d98a6a', '#7fa6c9', '#c9b38a', '#9bb58a'],
  sofa: '#8d9aa8', sofaToi: '#6f7b88', ban: '#9a7350', banTrang: '#f1ede6', ke: '#e9e4dc', tv: '#2b2f33', bep: '#f2efe9', mat_bep: '#4a4644',
  su: '#ffffff', suToi: '#e6e9ec', lavabo: '#f3f1ec', ghe: '#d8cbb8'
};
// mau to theo trang thai can (nhan voi mau goc)
var TO = { sel: new THREE.Color(0.55, 0.74, 1.0), hot: new THREE.Color(1.0, 0.9, 0.55), tint: new THREE.Color(1.0, 0.9, 0.55), hover: new THREE.Color(1.0, 0.97, 0.9), thuong: new THREE.Color(1, 1, 1) };

function Buf() { this.p = []; this.n = []; this.c = []; this.uv = []; }
Buf.prototype.tri = function (a, b, d, n, col, uvs) {
  var self = this;[a, b, d].forEach(function (v, i) { self.p.push(v[0], v[1], v[2]); self.n.push(n[0], n[1], n[2]); self.c.push(col[0], col[1], col[2]); self.uv.push(uvs ? uvs[i][0] : 0, uvs ? uvs[i][1] : 0); });
};
Buf.prototype.geo = function () {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
  return g;
};
function rgb(hex, f) { var c = new THREE.Color(hex); f = f || 1; return [c.r * f, c.g * f, c.b * f]; }
/* hop dung tu da giac 4 goc q (met), tu z0 len z1, mat ben to dam theo huong nang */
function hop(B, q, z0, z1, hex, topHex) {
  var top = rgb(topHex || hex), b = q.map(function (p) { return [p[0], p[1], z0]; }), t = q.map(function (p) { return [p[0], p[1], z1]; });
  var a2 = 0; for (var i = 0; i < 4; i++) { var u = q[i], w = q[(i + 1) % 4]; a2 += u[0] * w[1] - w[0] * u[1]; }
  if (a2 < 0) { q = q.slice().reverse(); b = b.slice().reverse(); t = t.slice().reverse(); }
  B.tri(t[0], t[1], t[2], [0, 0, 1], top); B.tri(t[0], t[2], t[3], [0, 0, 1], top);
  for (var j = 0; j < 4; j++) {
    var k = (j + 1) % 4, dx = q[k][0] - q[j][0], dy = q[k][1] - q[j][1], L = Math.hypot(dx, dy) || 1, n = [dy / L, -dx / L, 0];
    var f = 0.70 + 0.26 * Math.max(0, (n[0] * LD.x + n[1] * LD.y) / 0.75), col = rgb(hex, f);
    B.tri(b[j], b[k], t[k], n, col); B.tri(b[j], t[k], t[j], n, col);
  }
}
/* hop theo he truc cuc bo cua do vat: tam c, truc u (huong 'lung' / 'dau'), v vuong goc; [a0,a1] doc u, [b0,b1] doc v */
function hopVat(B, c, u, a0, a1, b0, b1, z0, z1, hex, topHex) {
  var v = [-u[1], u[0]];
  function P(a, b) { return [c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b]; }
  hop(B, [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)], z0, z1, hex, topHex);
}
function hopDoan(B, a, b, day, z0, z1, hex, topHex) {
  var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * day / 2, ny = dx / L * day / 2;
  hop(B, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], z0, z1, hex, topHex);
}
/* san da giac: tam giac hoa, uv theo met xoay theo truc can */
function san(B, poly, z, hex, goc) {
  var a2 = 0; for (var i = 0; i < poly.length; i++) { var p = poly[i], q = poly[(i + 1) % poly.length]; a2 += p[0] * q[1] - q[0] * p[1]; }
  var Q = a2 < 0 ? poly.slice().reverse() : poly;
  var tris = THREE.ShapeUtils.triangulateShape(Q.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), []);
  var cs = Math.cos(-goc), sn = Math.sin(-goc), col = rgb(hex);
  function uv(p) { return [(p[0] * cs - p[1] * sn) / 2.4, (p[0] * sn + p[1] * cs) / 2.4]; }
  tris.forEach(function (t) {
    var a = Q[t[0]], b = Q[t[1]], d = Q[t[2]];
    B.tri([a[0], a[1], z], [b[0], b[1], z], [d[0], d[1], z], [0, 0, 1], col, [uv(a), uv(b), uv(d)]);
  });
}
/* anh nho ve bang code: van go (8 thanh van moi 2,4 m) va gach 60 cm */
function texGo(base, sau) {
  var cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; var g = cv.getContext('2d');
  var c0 = new THREE.Color(base);
  for (var i = 0; i < 16; i++) {
    var k = 0.9 + 0.12 * ((i * 37) % 7) / 7;
    g.fillStyle = 'rgb(' + Math.round(c0.r * 255 * k) + ',' + Math.round(c0.g * 255 * k) + ',' + Math.round(c0.b * 255 * k) + ')';
    g.fillRect(0, i * 16, 256, 16);
    g.fillStyle = 'rgba(60,40,20,0.18)'; g.fillRect(0, i * 16, 256, 1);
    var off = ((i * 97) % 5) * 51; g.fillRect(off, i * 16, 1, 16); g.fillRect((off + 128) % 256, i * 16, 1, 16);
  }
  for (var j = 0; j < 260; j++) { g.fillStyle = 'rgba(70,45,25,' + (0.03 + 0.04 * ((j * 13) % 5) / 5) + ')'; g.fillRect((j * 71) % 256, (j * 29) % 256, 18 + (j % 20), 1); }
  var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function texGach(base) {
  var cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; var g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(90,100,110,0.25)';
  for (var i = 0; i <= 4; i++) { g.fillRect(i * 64, 0, 2, 256); g.fillRect(0, i * 64, 256, 2); }
  var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/* ---- do vat ---- */
function doVat(B, o, idx) {
  var c = o.c, h = o.h, v = [-h[1], h[0]], L = o.dai, W = o.rong;
  function hv(a0, a1, b0, b1, z0, z1, hex, top) { hopVat(B, c, h, a0, a1, b0, b1, z0, z1, hex, top); }
  if (o.k === 'giuong') {
    hv(-L / 2, L / 2, -W / 2, W / 2, 0, 0.32, MAU.goToi, MAU.go);                         // khung
    hv(-L / 2 + 0.05, L / 2 - 0.02, -W / 2 + 0.05, W / 2 - 0.05, 0.32, 0.52, MAU.nem);      // nem
    hv(-L / 2 + 0.08, -L / 2 + 0.75, -W / 2 + 0.04, W / 2 - 0.04, 0.52, 0.56, MAU.vai[idx % 4]);   // chan gap o cuoi giuong
    hv(L / 2 - 0.55, L / 2 - 0.12, -W / 2 + 0.12, -0.05, 0.52, 0.66, MAU.goi);              // hai goi o dau
    hv(L / 2 - 0.55, L / 2 - 0.12, 0.05, W / 2 - 0.12, 0.52, 0.66, MAU.goi);
    hv(L / 2 - 0.02, L / 2 + 0.06, -W / 2 - 0.05, W / 2 + 0.05, 0, 1.05, MAU.goToi, MAU.go);   // dau giuong
    hv(L / 2 - 0.45, L / 2, W / 2 + 0.08, W / 2 + 0.52, 0, 0.5, MAU.ke);                   // tab dau giuong
    hv(L / 2 - 0.45, L / 2, -W / 2 - 0.52, -W / 2 - 0.08, 0, 0.5, MAU.ke);
  } else if (o.k === 'sofa') {
    // ngang: dai L theo v, sau W theo h; lung ve phia +h
    hv(-W / 2, W / 2, -L / 2, L / 2, 0, 0.42, MAU.sofa);
    hv(W / 2 - 0.2, W / 2, -L / 2, L / 2, 0.42, 0.8, MAU.sofaToi);
    hv(-W / 2, W / 2, -L / 2, -L / 2 + 0.18, 0.42, 0.62, MAU.sofaToi);
    hv(-W / 2, W / 2, L / 2 - 0.18, L / 2, 0.42, 0.62, MAU.sofaToi);
    for (var s = 0; s < 3; s++) { var b0 = -L / 2 + 0.2 + s * (L - 0.4) / 3; hv(-W / 2 + 0.05, W / 2 - 0.22, b0 + 0.02, b0 + (L - 0.4) / 3 - 0.02, 0.42, 0.5, '#a3afbc'); }
  } else if (o.k === 'ban_tra') {
    hv(-L / 2, L / 2, -W / 2, W / 2, 0.3, 0.38, MAU.ban); hv(-L / 2 + 0.1, L / 2 - 0.1, -W / 2 + 0.1, W / 2 - 0.1, 0, 0.3, MAU.goToi);
  } else if (o.k === 'ke_tv') {
    // ke TV ngang: dai L theo v, sau W theo h (lung ap tuong phia +h)
    hv(-W / 2, W / 2, -L / 2, L / 2, 0, 0.45, MAU.ke);
    hv(W / 2 - 0.06, W / 2 - 0.02, -0.7, 0.7, 0.75, 1.55, MAU.tv);
  } else if (o.k === 'ban_an') {
    hv(-L / 2, L / 2, -W / 2, W / 2, 0.72, 0.77, MAU.banTrang);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) { hv(k[0] * (L / 2 - 0.08) - 0.03, k[0] * (L / 2 - 0.08) + 0.03, k[1] * (W / 2 - 0.08) - 0.03, k[1] * (W / 2 - 0.08) + 0.03, 0, 0.72, MAU.goToi); });
    [-L / 4, L / 4].forEach(function (a) {
      [-1, 1].forEach(function (sd) {
        var b = sd * (W / 2 + 0.28);
        hv(a - 0.22, a + 0.22, b - 0.22, b + 0.22, 0, 0.45, MAU.ghe);
        hv(a - 0.22, a + 0.22, b + sd * 0.17, b + sd * 0.22, 0.45, 0.88, MAU.ghe);
      });
    });
  } else if (o.k === 'bep') {
    hv(-W / 2, W / 2, -L / 2, L / 2, 0, 0.86, MAU.bep, MAU.bep);
    hv(-W / 2 - 0.02, W / 2, -L / 2, L / 2, 0.86, 0.9, MAU.mat_bep);
    hv(W / 2 - 0.35, W / 2, -L / 2, L / 2, 1.45, 2.1, MAU.bep);                             // tu tren
    hv(-0.1, 0.15, -L / 4 - 0.25, -L / 4 + 0.25, 0.9, 0.92, '#b9c1c8');                    // chau rua
  } else if (o.k === 'bon_cau') {
    hv(-0.1, L / 2 - 0.15, -W / 2 + 0.03, W / 2 - 0.03, 0, 0.4, MAU.su);
    hv(L / 2 - 0.18, L / 2, -W / 2, W / 2, 0.15, 0.8, MAU.su, MAU.suToi);
    hv(-L / 2, -0.1, -W / 2 + 0.06, W / 2 - 0.06, 0, 0.38, MAU.su);
  } else if (o.k === 'lavabo') {
    hv(-L / 2, L / 2, -W / 2, W / 2, 0, 0.82, MAU.lavabo, '#d9dde0');
    hv(L / 2 - 0.04, L / 2, -W / 2 + 0.05, W / 2 - 0.05, 0.95, 1.65, '#cfd8de');            // guong
  }
}

export function createCan3D(opts) {
  var map = opts.map, D = opts.data, H = D.cao_tuong || 2.2;
  var scene = new THREE.Scene(), lift = new THREE.Group(); scene.add(lift);
  var towers = { A: new THREE.Group(), B: new THREE.Group() }; lift.add(towers.A); lift.add(towers.B);
  var mats = [], unitRec = {}, matTuong = null, matKinh = null, modeMoi = false, triRuot = null, ruotNhom = null, ruotRieng = null, tangNay = null;
  function buildCu() {
  var texSan = texGo('#dcbc96'), texLogia = texGo('#b8977a'), texWc = texGach('#e3e7ea');
  function mat(map_) { var m = new THREE.MeshBasicMaterial({ vertexColors: true, map: map_ || null, side: THREE.DoubleSide }); mats.push(m); return m; }

  // tam cac can (de gan vo ngoai cho thap gan nhat)
  var tamCan = [];
  D.can.forEach(function (cn, ci) {
    var sx = 0, sy = 0, n = 0;
    cn.san.forEach(function (s) { s.p.forEach(function (p) { sx += p[0]; sy += p[1]; n++; }); });
    if (n) tamCan.push([sx / n, sy / n, cn.th]);
    var goc = (cn.truc || 0) * Math.PI / 180;
    var bGo = new Buf(), bWc = new Buf(), bLg = new Buf(), bDo = new Buf();
    cn.san.forEach(function (s) {
      if (s.loai === 'wc') san(bWc, s.p, 0.03, '#ffffff', goc);
      else if (s.loai === 'logia') san(bLg, s.p, 0.03, '#ffffff', goc);
      else san(bGo, s.p, 0.03, s.loai === 'ngu' ? '#f6efe6' : '#ffffff', goc);
    });
    cn.do.forEach(function (o, k) { doVat(bDo, o, ci + k); });
    var g = new THREE.Group(), list = [];
    [[bGo, texSan], [bWc, texWc], [bLg, texLogia], [bDo, null]].forEach(function (a) {
      if (!a[0].p.length) return;
      var m = new THREE.Mesh(a[0].geo(), mat(a[1])); m.frustumCulled = false; g.add(m); list.push(m.material);
    });
    (towers[cn.th] || towers.A).add(g);
    if (cn.uid !== null && cn.uid !== undefined) unitRec[cn.uid] = { mats: list, s: {} };
  });
  function thapGan(x, y) { var best = 'A', d = 1e9; tamCan.forEach(function (t) { var dd = (t[0] - x) * (t[0] - x) + (t[1] - y) * (t[1] - y); if (dd < d) { d = dd; best = t[2]; } }); return best; }

  // tuong trong can
  var bT = { A: new Buf(), B: new Buf() };
  D.tuong.forEach(function (w) { hop(bT[w.th] || bT.A, w.p, 0, H, MAU.tuong, MAU.tuongTren); });
  // vo ngoai: tuong, vach kinh (khung + kinh trong), lan can logia
  var bV = { A: new Buf(), B: new Buf() }, kinh = { A: [], B: [] };
  (D.vo || []).forEach(function (r) {
    var th = thapGan((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2), B = bV[th];
    var dx = r.b[0] - r.a[0], dy = r.b[1] - r.a[1], L = Math.hypot(dx, dy); if (L < 0.05) return;
    var nx = dy / L, ny = -dx / L;   // phap tuyen ra ngoai (vong nguoc chieu kim dong ho)
    function lui(p, d) { return [p[0] - nx * d, p[1] - ny * d]; }
    if (r.k === 'tuong') { hopDoan(B, lui(r.a, 0.1), lui(r.b, 0.1), 0.2, 0, H, MAU.tuong, MAU.tuongTren); return; }
    var hk = r.k === 'logia' ? 1.1 : H;
    hopDoan(B, lui(r.a, 0.06), lui(r.b, 0.06), 0.1, 0, 0.12, MAU.khungKinh);
    hopDoan(B, lui(r.a, 0.06), lui(r.b, 0.06), 0.1, hk - 0.06, hk, MAU.khungKinh);
    var nm = Math.max(1, Math.round(L / 1.2));
    for (var i = 0; i <= nm; i++) {
      var t = i / nm, p = [r.a[0] + dx * t, r.a[1] + dy * t], e = [dx / L * 0.03, dy / L * 0.03];
      hopDoan(B, lui([p[0] - e[0], p[1] - e[1]], 0.06), lui([p[0] + e[0], p[1] + e[1]], 0.06), 0.08, 0, hk, MAU.khungKinh);
    }
    kinh[th].push([lui(r.a, 0.06), lui(r.b, 0.06), hk]);
  });
  matTuong = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); matKinh = new THREE.MeshBasicMaterial({ color: MAU.kinh, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide });
  ['A', 'B'].forEach(function (th) {
    if (bT[th].p.length) { var m = new THREE.Mesh(bT[th].geo(), matTuong); m.frustumCulled = false; towers[th].add(m); }
    if (bV[th].p.length) { var m2 = new THREE.Mesh(bV[th].geo(), matTuong); m2.frustumCulled = false; towers[th].add(m2); }
    var kp = []; kinh[th].forEach(function (k) { var a = k[0], b = k[1], h = k[2]; kp.push(a[0], a[1], 0.12, b[0], b[1], 0.12, b[0], b[1], h, a[0], a[1], 0.12, b[0], b[1], h, a[0], a[1], h); });
    if (kp.length) { var gk = new THREE.BufferGeometry(); gk.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); var mk = new THREE.Mesh(gk, matKinh); mk.frustumCulled = false; mk.renderOrder = 3; towers[th].add(mk); }
  });

  }
  // du lieu moi (bo cuc theo ban ve CDT): nap bat dong bo, loi thi dung kieu cu
  var lay = null;
  /* tam moi can tinh MOT lan (truoc day tinh lai cho tung doan vo ngoai: 05/12 do duoc ~1,2 giay moi lan mo trang khi CPU cham 4 lan) */
  var tamDS = null;
  function tamThap(x, y) {
    if (!tamDS) { tamDS = []; (D.can || []).forEach(function (cn) { var sx = 0, sy = 0, n = 0; cn.san.forEach(function (s) { s.p.forEach(function (p) { sx += p[0]; sy += p[1]; n++; }); }); if (n) tamDS.push([sx / n, sy / n, cn.th]); }); }
    var best = 'A', d = 1e9;
    for (var i = 0; i < tamDS.length; i++) { var dd = (tamDS[i][0] - x) * (tamDS[i][0] - x) + (tamDS[i][1] - y) * (tamDS[i][1] - y); if (dd < d) { d = dd; best = tamDS[i][2]; } }
    return best;
  }
  /* ruot can chi can khi boc tang: nap va dung luc ranh (hoac ngay khi boc tang lan dau), khong chan luc mo trang */
  var dangNap = false;
  function napRuot() {
    if (dangNap) return; dangNap = true;
  fetch(opts.layoutUrl || 'data/layout-loai-can.json').then(function (r) { if (!r.ok) throw new Error('khong co layout'); return r.json(); }).then(function (L) {
    lay = L; modeMoi = true;
    var r = dungRuot(L, D.vo, towers, tamThap);
    unitRec = r.rec; mats = r.mats; matTuong = r.matVo; matKinh = r.matKinh; triRuot = r.tris; ruotNhom = r.nhom; ruotRieng = r.rieng; window.__ruotDbg = { rieng: r.rieng, nhom: r.nhom }; ganTang(tangNay);
    window.__triRuotCan = r.tris;
    setNightK(nightK0); map.triggerRepaint();
  }).catch(function (e) { console.warn('Ruot can theo ban ve CDT khong nap duoc, dung kieu cu', e); buildCu(); map.triggerRepaint(); });
  }
  setTimeout(function () { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(napRuot, { timeout: 6000 }); }, 5000);
  /* tang rieng 23-25: hien ruot can san vuon, an ruot can dien hinh bi thay; tang khac thi lai nhu cu */
  function ganTang(tg) {
    if (!ruotRieng) return;
    for (var t in ruotRieng) ruotRieng[t].forEach(function (e) { e.g.visible = false; if (e.gv) e.gv.visible = false; });
    for (var ma in ruotNhom) ruotNhom[ma].visible = true;
    (ruotRieng[tg] || []).forEach(function (e) { e.g.visible = true; if (e.gv) e.gv.visible = true; e.thay.forEach(function (ma) { if (ruotNhom[ma]) ruotNhom[ma].visible = false; }); });
  }
  function paint(rec) {
    var s = rec.s, c = s.sel ? TO.sel : (s.hot || s.tint ? TO.hot : (s.hover ? TO.hover : TO.thuong));
    rec.mats.forEach(function (m) { m.color.copy(c).multiplyScalar(nightK); });
  }
  var nightK = 1, nightK0 = 1;
  var luz = new THREE.AmbientLight(0xffffff, 0.66 * Math.PI); scene.add(luz); var duz = new THREE.DirectionalLight(0xffffff, 0.42 * Math.PI); duz.position.set(-0.45, -0.6, 0.66); scene.add(duz); scene.add(duz.target);
  lift.visible = false;
  function setNightK(n) {
    nightK = 1 - 0.45 * n;
    if (matTuong) matTuong.color.setScalar(nightK);
    if (matKinh) matKinh.opacity = (modeMoi ? 0.22 : 0.25) + 0.25 * n;
    for (var k in unitRec) paint(unitRec[k]);
    map.triggerRepaint();
  }
  var on = false, renderer = null, camera = null, mc = null, scale = 1;
  var layer = {
    id: opts.id || 'can-3d', type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      renderer = layBoVe(m, gl);
      camera = new THREE.Camera();
      mc = opts.maplibregl.MercatorCoordinate.fromLngLat([opts.lon0, opts.lat0], 0);
      scale = mc.meterInMercatorCoordinateUnits();
    },
    render: function (gl, matrix) {
      if (!on) return;
      var mm = matrix && matrix.length === 16 ? matrix : (matrix && (matrix.defaultProjectionData ? matrix.defaultProjectionData.mainMatrix : matrix.modelViewProjectionMatrix));
      var l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(scale, -scale, scale));
      camera.projectionMatrix.fromArray(mm).multiply(l);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      try { veChung(renderer, gl, scene, camera, (modeMoi ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace)); }
      catch (e) { console.error('Mat cat can 3D loi khi ve', e); on = false; }
    }
  };
  return {
    layer: layer,
    add: function () { if (!map.getLayer(layer.id)) map.addLayer(layer, opts.beforeId); },
    show: function (zSan, th, tang) {
      napRuot(); if (!map.getLayer(layer.id)) map.addLayer(layer, opts.beforeId);
      tangNay = tang === undefined ? null : String(tang); ganTang(tangNay);
      on = true; lift.visible = true; lift.position.z = zSan;
      towers.A.visible = !th || th === 'A'; towers.B.visible = !th || th === 'B';
      map.triggerRepaint();
    },
    hide: function () { on = false; lift.visible = false; this.clearUnits(); map.triggerRepaint(); },
    setUnit: function (uid, st) { var r = unitRec[uid]; if (!r) return; for (var k in st) r.s[k] = st[k]; paint(r); map.triggerRepaint(); },
    clearUnits: function () { for (var k in unitRec) { unitRec[k].s = {}; paint(unitRec[k]); } },
    setNight: function (n) { nightK0 = n; setNightK(n); },
    tris: function () { return triRuot; }
  };
}
