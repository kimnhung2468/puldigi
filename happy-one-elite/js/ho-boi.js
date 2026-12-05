/* Ho boi kinh tren mai: nuoc chuyen dong, ve sang day ho (caustics), nguoi boi low-poly, ghe dai, du.
   Khong phu thuoc khoi-toa.js. Goi taoHoBoi({ shared, dai, sau, ... }) roi them result.group vao scene.
   He toa do cuc bo cua ho: x doc theo mep truoc, y tu mep truoc ve phia sau (vao ben trong mai), z len tren, goc z = mat mai.
   Mep truoc (kinh) nam o y = 0; phan chia ra ngoai mat tien (day kinh) nam o y < 0.
   Moi nguoi ve bang InstancedMesh (hop, cau, tru): it draw call, nhe cho dien thoai. */
import * as THREE from '../vendor/three.module.min.js';

var VERT_NUOC = [
  'attribute float aEdge; varying vec2 vXY; varying float vE;',
  'void main(){ vXY = position.xy; vE = aEdge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
].join('\n');

/* mat nuoc: gon song gia lap bang tong sin, loe nang, vien sang manh o mep ho */
var FRAG_MAT = [
  'precision highp float;',
  'uniform float uT, uNight; uniform vec3 uSun, uView, uSky, cA, cB;',
  'varying vec2 vXY; varying float vE;',
  'void main(){',
  '  vec2 p = vXY;',
  '  float a1 = p.x * 1.9 + uT * 1.3 + sin(p.y * 0.8), a2 = p.y * 2.7 - uT * 1.1 + cos(p.x * 1.1), a3 = (p.x * 0.7 + p.y * 1.3) * 2.1 + uT * 0.8;',
  '  vec2 g = vec2(cos(a1) * 0.60 + cos(a3) * 0.28, cos(a2) * 0.80 + cos(a3) * 0.55) * 0.07;',
  '  vec3 n = normalize(vec3(-g, 1.0));',
  '  float h = (sin(a1) + sin(a2) + sin(a3)) / 3.0;',
  '  vec3 hv = normalize(uSun + uView);',
  '  float day = 1.0 - uNight;',
  '  float spec = pow(max(dot(n, hv), 0.0), 70.0) * day;',
  '  float fr = pow(1.0 - clamp(dot(n, uView), 0.0, 1.0), 3.0);',
  '  vec3 col = mix(cA, cB, 0.5 + 0.5 * h);',
  '  col = mix(col, uSky, fr * 0.45 * day);',
  '  col += vec3(1.0, 0.98, 0.9) * spec * 0.55;',
  '  col += cB * 0.38 * uNight;',
  '  float rim = smoothstep(0.45, 0.0, vE);',
  '  col += vec3(0.7, 0.97, 1.0) * rim * (0.35 + 0.35 * uNight);',
  '  gl_FragColor = vec4(col, 0.80 + 0.14 * fr + 0.08 * rim);',
  '}'
].join('\n');

/* day ho: gach xanh ngoc va vet sang caustics chay cham. Phan chia ra ngoai mat tien (y < 0) la kinh, trong hon */
var FRAG_DAY = [
  'precision highp float;',
  'uniform float uT, uNight; uniform vec3 cA, cB;',
  'varying vec2 vXY; varying float vE;',
  'float caus(vec2 p, float t){',
  '  vec2 q = p + 0.35 * vec2(sin(p.y * 1.3 + t * 0.9), cos(p.x * 1.1 - t * 0.8));',
  '  q += 0.18 * vec2(sin(q.y * 2.7 - t * 1.3), cos(q.x * 2.9 + t * 1.1));',
  '  float a = sin(q.x * 2.4) * sin(q.y * 2.4), b = sin((q.x + q.y) * 1.7) * sin((q.x - q.y) * 1.7);',
  '  return pow(1.0 - abs(a * 0.6 + b * 0.4), 7.0);',
  '}',
  'void main(){',
  '  float c = caus(vXY, uT * 0.9) * 0.8 + caus(vXY * 1.7 + 3.0, -uT * 0.7) * 0.4;',
  '  vec2 tl = abs(fract(vXY * 0.5) - 0.5);',
  '  float tile = smoothstep(0.46, 0.5, max(tl.x, tl.y)) * 0.10;',
  '  vec3 col = mix(cA, cB, 0.35 + 0.25 * sin(vXY.x * 0.3 + vXY.y * 0.5)) - tile;',
  '  col += vec3(0.80, 1.0, 1.0) * c * (0.55 + 0.45 * uNight);',
  '  col = col * (0.85 + 0.15 * (1.0 - uNight)) + cB * 0.32 * uNight;',
  '  float a = vXY.y < 0.0 ? 0.30 + 0.35 * c : 1.0;',
  '  gl_FragColor = vec4(col, a);',
  '}'
].join('\n');

/* nguoi, ghe, du: InstancedMesh, anh sang don gian theo uSun/uAmb dung chung voi khoi toa */
var VERT_INST = [
  'varying vec3 vC, vN; varying float vZ;',
  'void main(){',
  '  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);',
  '  vC = instanceColor; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vZ = wp.z;',
  '  gl_Position = projectionMatrix * viewMatrix * wp;',
  '}'
].join('\n');
var FRAG_INST = [
  'precision highp float;',
  'uniform float uCut, uNight; uniform vec3 uSun, uSunCol, uAmb, uAmbGround;',
  'varying vec3 vC, vN; varying float vZ;',
  'void main(){',
  '  if (vZ > uCut) discard;',
  '  vec3 n = normalize(vN);',
  '  vec3 col = vC * (mix(uAmbGround, uAmb, n.z * 0.5 + 0.5) + uSunCol * max(dot(n, uSun), 0.0));',
  '  col += vC * 0.5 * uNight;',
  '  gl_FragColor = vec4(col, 1.0);',
  '}'
].join('\n');

function hash(a, b) { var x = Math.sin(a * 127.1 + b * 311.7 + 0.37) * 43758.5453; return x - Math.floor(x); }
function hexV(h) { var c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); }

function distSeg(px, py, ax, ay, bx, by) {
  var dx = bx - ax, dy = by - ay, t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1); t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
/* luoi o vuong phu cac hinh chu nhat, moi dinh co khoang cach toi mep ho (aEdge) */
function luoiNuoc(rects, outline, z, step) {
  var P = [], E = [], I = [];
  function ed(x, y) { var m = 1e9; for (var i = 0; i < outline.length; i++) { var a = outline[i], b = outline[(i + 1) % outline.length]; m = Math.min(m, distSeg(x, y, a[0], a[1], b[0], b[1])); } return m; }
  rects.forEach(function (r) {
    var nx = Math.max(1, Math.round((r[2] - r[0]) / step)), ny = Math.max(1, Math.round((r[3] - r[1]) / step)), o = P.length / 3;
    for (var j = 0; j <= ny; j++) for (var i = 0; i <= nx; i++) { var x = r[0] + (r[2] - r[0]) * i / nx, y = r[1] + (r[3] - r[1]) * j / ny; P.push(x, y, z); E.push(ed(x, y)); }
    for (var j2 = 0; j2 < ny; j2++) for (var i2 = 0; i2 < nx; i2++) { var a = o + j2 * (nx + 1) + i2, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  });
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(E, 1));
  g.setIndex(I); return g;
}

function luoiDaGiac(poly, z, step) {
  var P = [], E = [], I = [], x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  poly.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
  function inside(x, y) { var c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) { var a = poly[i], b = poly[j]; if (((a[1] > y) !== (b[1] > y)) && (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])) c = !c; } return c; }
  function ed(x, y) { var m = 1e9; for (var i = 0; i < poly.length; i++) { var a = poly[i], b = poly[(i + 1) % poly.length]; m = Math.min(m, distSeg(x, y, a[0], a[1], b[0], b[1])); } return m; }
  for (var y = y0; y < y1; y += step) for (var x = x0; x < x1; x += step) {
    var cx = x + step / 2, cy = y + step / 2; if (!inside(cx, cy)) continue;
    var o = P.length / 3; [[x, y], [x + step, y], [x + step, y + step], [x, y + step]].forEach(function (q) { P.push(q[0], q[1], z); E.push(ed(q[0], q[1])); });
    I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(E, 1)); g.setIndex(I); return g;
}

/* opts: { shared:{uSun,uSunCol,uAmb,uAmbGround,uNight,uView,uSky}, dai, sau, tabRong, tabNhoRa, zSan, zNuoc, zVien, soNguoi, seed,
           mauNuoc, mauNuocSang, mauVien } */
export function taoHoBoi(opts) {
  var sh = opts.shared, L = opts.dai || 34, D = opts.sau || 5.6, tw = opts.tabRong || 11, tn = opts.tabNhoRa || 2.6, tx = opts.tabTam || 0, DS = opts.deckSau || 5.0;
  var zF = opts.zSan === undefined ? 0.25 : opts.zSan, zW = opts.zNuoc === undefined ? 1.4 : opts.zNuoc, zR = opts.zVien === undefined ? 1.62 : opts.zVien;
  var cA = hexV(opts.mauNuoc || '#10b6cf'), cB = hexV(opts.mauNuocSang || '#7cecef');
  var group = new THREE.Group();
  var cut = { value: 1e5 };

  var rects = [[-L / 2, 0, L / 2, D], [tx - tw / 2, -tn, tx + tw / 2, 0]];
  var outline = [[-L / 2, 0], [tx - tw / 2, 0], [tx - tw / 2, -tn], [tx + tw / 2, -tn], [tx + tw / 2, 0], [L / 2, 0], [L / 2, D], [-L / 2, D]];
  var U = { uT: { value: 0 }, uNight: sh.uNight, uSun: sh.uSun, uView: sh.uView, uSky: sh.uSky, cA: { value: cA }, cB: { value: cB } };
  var matNuoc = new THREE.ShaderMaterial({ vertexShader: VERT_NUOC, fragmentShader: FRAG_MAT, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  var matDay = new THREE.ShaderMaterial({ vertexShader: VERT_NUOC, fragmentShader: FRAG_DAY, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  var day = new THREE.Mesh(luoiNuoc(rects, outline, zF, 1.5), matDay); day.renderOrder = 1; group.add(day);
  var nuoc = new THREE.Mesh(luoiNuoc(rects, outline, zW, 1.0), matNuoc); nuoc.renderOrder = 2; group.add(nuoc);

  /* thanh kinh: kinh trong, mep sang, tru dung. Chi o phia truoc (y <= 0) va hai canh be cua phan chia ra */
  var glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#a8ecf7'), transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide });
  var edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#e4fbff') });
  var copMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#d9ccb8') });
  var soVien = [[-L / 2, 0, tx - tw / 2, 0], [tx - tw / 2, 0, tx - tw / 2, -tn], [tx - tw / 2, -tn, tx + tw / 2, -tn], [tx + tw / 2, -tn, tx + tw / 2, 0], [tx + tw / 2, 0, L / 2, 0]];
  function seg(a, mat, z0, z1, th) {
    var dx = a[2] - a[0], dy = a[3] - a[1], len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    var m = new THREE.Mesh(new THREE.BoxGeometry(len, th, z1 - z0), mat); m.position.set((a[0] + a[2]) / 2, (a[1] + a[3]) / 2, (z0 + z1) / 2); m.rotation.z = ang; return m;
  }
  soVien.forEach(function (a) {
    var w = seg(a, glassMat, zF, zR, 0.06); w.renderOrder = 3; group.add(w);
    group.add(seg(a, edgeMat, zR - 0.05, zR + 0.04, 0.16));
    group.add(seg(a, edgeMat, zF - 0.06, zF + 0.04, 0.16));
    var n = Math.max(2, Math.round(Math.hypot(a[2] - a[0], a[3] - a[1]) / 2.4));
    for (var i = 0; i <= n; i++) { var px = a[0] + (a[2] - a[0]) * i / n, py = a[1] + (a[3] - a[1]) * i / n; var p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, zR - zF), edgeMat); p.position.set(px, py, (zF + zR) / 2); group.add(p); }
  });
  (opts.phu || []).forEach(function (pb) {
    var d2 = new THREE.Mesh((pb.poly ? luoiDaGiac(pb.poly, zF, 0.7) : luoiNuoc(pb.rects, pb.outline, zF, 1.5)), matDay); d2.renderOrder = 1; group.add(d2);
    var n2 = new THREE.Mesh((pb.poly ? luoiDaGiac(pb.poly, zW, 0.7) : luoiNuoc(pb.rects, pb.outline, zW, 1.0)), matNuoc); n2.renderOrder = 2; group.add(n2);
    var ol = pb.poly || pb.outline;
    for (var i = 0; i < ol.length; i++) {
      var a = ol[i], b = ol[(i + 1) % ol.length];
      group.add(seg([a[0], a[1], b[0], b[1]], copMat, zF - 0.2, zW + 0.22, 0.35));
      group.add(seg([a[0], a[1], b[0], b[1]], edgeMat, zW + 0.2, zW + 0.26, 0.38));
    }
  });
  // be ben va mep sau: xay dac, mep kem
  [[-L / 2, 0, -L / 2, D], [L / 2, 0, L / 2, D], [-L / 2, D, L / 2, D]].forEach(function (a) { group.add(seg(a, copMat, zF - 0.2, zR - 0.04, 0.3)); });

  /* ---- InstancedMesh: hop, cau, tru ---- */
  var soNguoi = opts.soNguoi === undefined ? 8 : opts.soNguoi, seed = opts.seed || 1;
  var NBOX = soNguoi * 6 + 40, NSPH = soNguoi * 2 + 4, NCYL = 12;
  function instMat() {
    return new THREE.ShaderMaterial({
      vertexShader: VERT_INST, fragmentShader: FRAG_INST,
      uniforms: { uCut: cut, uNight: sh.uNight, uSun: sh.uSun, uSunCol: sh.uSunCol, uAmb: sh.uAmb, uAmbGround: sh.uAmbGround }
    });
  }
  function inst(geo, n) {
    var m = new THREE.InstancedMesh(geo, instMat(), n); m.frustumCulled = false; m.count = 0;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); group.add(m); return m;
  }
  var gBox = new THREE.BoxGeometry(1, 1, 1);
  var gSph = new THREE.IcosahedronGeometry(0.5, 1);
  var gCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12); gCyl.rotateX(Math.PI / 2);
  var gCone = new THREE.ConeGeometry(0.5, 1, 14); gCone.rotateX(Math.PI / 2);
  var iBox = inst(gBox, NBOX), iSph = inst(gSph, NSPH), iCyl = inst(gCyl, NCYL), iCone = inst(gCone, 6);
  var tmpC = new THREE.Color(), M = new THREE.Matrix4(), ML = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();

  function setI(im, i, parent, px, py, pz, rx, ry, rz, sx, sy, sz, hex) {
    E.set(rx, ry, rz, 'ZYX'); Q.setFromEuler(E); V.set(px, py, pz); S.set(sx, sy, sz);
    ML.compose(V, Q, S); M.multiplyMatrices(parent, ML); im.setMatrixAt(i, M);
    if (hex !== undefined) { tmpC.set(hex); im.instanceColor.setXYZ(i, tmpC.r, tmpC.g, tmpC.b); }
  }
  var ID = new THREE.Matrix4();

  /* khung co dinh: san go phia sau ho, ghe dai, du che */
  var nb = 0, nc = 0;
  var zD = zR - 0.04;
  setI(iBox, nb++, ID, 0, D + DS / 2, zD / 2, 0, 0, 0, L, DS, zD, '#b08a62');                    // san go
  var gheMau = ['#f3efe6', '#f3efe6', '#e9e3d6'];
  var nGhe = Math.max(4, Math.round(L / 4.4)), nghe = 0;
  for (var gi = 0; gi < nGhe; gi++) {
    var gx = -L / 2 + 2.2 + gi * ((L - 4.4) / Math.max(1, nGhe - 1)), gy = D + Math.min(1.5, DS * 0.55);
    setI(iBox, nb++, ID, gx, gy, zD + 0.22, 0, 0, 0, 0.72, 1.9, 0.12, '#7d6a58');             // khung ghe
    setI(iBox, nb++, ID, gx, gy, zD + 0.32, 0, 0, 0, 0.66, 1.84, 0.07, gheMau[gi % 3]);       // dem
    setI(iBox, nb++, ID, gx, gy + 0.78, zD + 0.58, 0.8, 0, 0, 0.66, 0.8, 0.07, gheMau[gi % 3]); // lung ghe nghieng (xoay quanh x)
    nghe++;
  }
  var duX = [-L * 0.28, L * 0.24], ndu = 0;
  duX.forEach(function (x) {
    setI(iBox, nb++, ID, x, D + DS * 0.5, zD + 1.2, 0, 0, 0, 0.07, 0.07, 2.4, '#4a4038');
    setI(iCone, ndu++, ID, x, D + DS * 0.5, zD + 2.5, 0, 0, 0, 3.0, 3.0, 0.7, ndu === 1 ? '#f0ece2' : '#d9a24a');
    setI(iBox, nb++, ID, x + 1.1, D + DS * 0.4, zD + 0.35, 0, 0, 0.3, 0.5, 0.5, 0.06, '#f3efe6');   // ban nho
  });
  iCone.count = ndu;

  /* nguoi: thanh phan co the xoay. Goc nguoi dung: z len, +x ra truoc nguc, y la ngang. Chan o z = 0 */
  var da = ['#e8b794', '#d9a07a', '#c68a63', '#f0c9a8'], toc = ['#2b221d', '#3a2a22', '#1e1a18', '#5a3f2c'];
  var ao = ['#ff5d73', '#ffd23f', '#2ec4b6', '#ff8a3d', '#7a5cff', '#f4f1ea', '#3a86ff', '#ff6fb5'];
  var NG = [];  // danh sach nguoi
  function ng(kind, i) { var o = { kind: kind, skin: da[i % 4], hair: toc[(i * 3) % 4], suit: ao[(i * 5 + seed) % 8], suit2: ao[(i * 3 + 2) % 8], ph: hash(seed, i) * 6.28, s: 1.18 }; NG.push(o); return o; }
  // boi sai x2, boi ech x1, tua thanh x2, ngoi mep ho x2, nam phao x1
  var swA = ng('sai', 0), swB = ng('sai', 1), swC = ng('ech', 2);
  var tua1 = ng('tua', 3), tua2 = ng('tua', 4), ng1 = ng('ngoi', 5), ng2 = ng('ngoi', 6), phao = ng('phao', 7);
  NG.length = Math.min(NG.length, soNguoi);
  var R = new THREE.Matrix4(), T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), RY = new THREE.Matrix4(), RZ = new THREE.Matrix4();

  /* rieng ve tung chi tiet voi khop xoay dung: ham giup xoay quanh diem khop (jx,jy,jz) mot goc ry quanh truc y */
  function khop(im, parent, jx, jy, jz, ry, rx, len, wid, hex, base) {
    // chi tiet treo xuong tu khop, xoay quanh y (ry) roi quanh x (rx)
    var cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    // vector chi: (0,0,-len/2) -> xoay x -> xoay y
    var vx0 = 0, vy0 = (len / 2) * sx, vz0 = -(len / 2) * cx;
    var vx1 = vx0 * cy + vz0 * sy, vy1 = vy0, vz1 = -vx0 * sy + vz0 * cy;
    setI(im, base, parent, jx + vx1, jy + vy1, jz + vz1, rx, ry, 0, wid, wid, len, undefined);
  }
  function nguoiMat(o, root, t, i0) {
    // tra ve chi so hop dung den. root: ma tran goc nguoi (chan o z=0, dung)
    var sc = o.s, kind = o.kind, b = i0, sp = 0;
    var ar0, ar1, lg0, lg1, rx0 = 0, rx1 = 0;
    if (kind === 'sai') { ar0 = t * 5.0 + o.ph; ar1 = ar0 + Math.PI; lg0 = 0.3 * Math.sin(t * 15 + o.ph); lg1 = -lg0; }
    else if (kind === 'ech') { var w = t * 2.1 + o.ph, a = Math.PI * (0.72 + 0.2 * Math.sin(w)); ar0 = ar1 = a; rx0 = 0.55 * (0.5 + 0.5 * Math.sin(w)); rx1 = -rx0; lg0 = lg1 = 0.34 * Math.sin(w + 1.6); }
    else if (kind === 'tua') { ar0 = -1.15; ar1 = -1.2; lg0 = lg1 = 0; rx0 = -0.1; rx1 = 0.1; }
    else if (kind === 'ngoi') { ar0 = 0.2 * Math.sin(t * 0.7 + o.ph) - 0.2; ar1 = -0.25; lg0 = -0.28 + 0.22 * Math.sin(t * 2.6 + o.ph); lg1 = -0.28 + 0.22 * Math.sin(t * 2.6 + o.ph + 2.4); rx0 = -0.1; rx1 = 0.1; }
    else { ar0 = ar1 = 0.35; lg0 = lg1 = 0.06; rx0 = -0.25; rx1 = 0.25; }
    var hipZ = 0.9 * sc;
    // than tren, hong
    setI(iBox, b++, root, 0, 0, 1.27 * sc, 0, 0, 0, 0.22 * sc, 0.38 * sc, 0.52 * sc, kind === 'tua' || kind === 'sai' ? o.suit : o.suit);
    setI(iBox, b++, root, 0, 0, 0.93 * sc, 0, 0, 0, 0.24 * sc, 0.38 * sc, 0.2 * sc, o.suit2);
    khop(iBox, root, 0, -0.1 * sc, hipZ, lg0, 0, 0.9 * sc, 0.13 * sc, 0, b); setCol(iBox, b++, o.skin);
    khop(iBox, root, 0, 0.1 * sc, hipZ, lg1, 0, 0.9 * sc, 0.13 * sc, 0, b); setCol(iBox, b++, o.skin);
    khop(iBox, root, 0, -0.25 * sc, 1.5 * sc, ar0, rx0, 0.66 * sc, 0.1 * sc, 0, b); setCol(iBox, b++, o.skin);
    khop(iBox, root, 0, 0.25 * sc, 1.5 * sc, ar1, rx1, 0.66 * sc, 0.1 * sc, 0, b); setCol(iBox, b++, o.skin);
    return b;
  }
  function setCol(im, i, hex) { tmpC.set(hex); im.instanceColor.setXYZ(i, tmpC.r, tmpC.g, tmpC.b); }
  var nbStatic = nb;

  function gocNguoi(x, y, z, yaw, lean, dz) { // R = T(x,y,z) * Rz(yaw) * Ry(lean) * T(0,0,dz)
    R.makeTranslation(x, y, z); RZ.makeRotationZ(yaw); R.multiply(RZ); RY.makeRotationY(lean); R.multiply(RY); T1.makeTranslation(0, 0, dz); R.multiply(T1); return R;
  }
  function update(t) {
    U.uT.value = t;
    var b = nbStatic, sphI = 0, cylI = 0;
    function dau(rt, o, sc, ox) {
      setI(iSph, sphI, rt, ox || 0, 0, 1.66 * sc, 0, 0, 0, 0.25 * sc, 0.24 * sc, 0.27 * sc, o.skin); sphI++;
      setI(iSph, sphI, rt, -0.035 * sc + (ox || 0), 0, 1.7 * sc, 0, 0, 0, 0.27 * sc, 0.26 * sc, 0.26 * sc, o.hair); sphI++;
    }
    NG.forEach(function (o, i) {
      var sc = o.s, rt;
      if (o.kind === 'sai' || o.kind === 'ech') {
        var cx = 0, cy = D * 0.52, ax = L / 2 - 3.2, by = D / 2 - 1.1, sg = (i % 2 === 0) ? 1 : -1, off = o.kind === 'ech' ? 0.22 : (i === 1 ? -0.1 : 0.0);
        var sp = o.kind === 'ech' ? 0.20 : 0.3, th = sg * (t * sp + o.ph) , k = o.kind === 'ech' ? 0.62 : 1.0;
        var x = cx + Math.cos(th) * ax * k, y = cy + Math.sin(th) * by * (o.kind === 'ech' ? 0.8 : 1.0) + off * by;
        var dx = -Math.sin(th) * ax * k * sg, dy = Math.cos(th) * by * sg;
        var yaw = Math.atan2(dy, dx), bob = 0.025 * Math.sin(t * 2 + o.ph);
        rt = gocNguoi(x, y, zW - 0.12 + bob, yaw, Math.PI / 2, -0.85 * sc);
      } else if (o.kind === 'tua') {
        var tx = (i === 3 ? -L * 0.16 : L * 0.2) + 0.3 * Math.sin(t * 0.3 + o.ph);
        rt = gocNguoi(tx, 0.55, zF + 0.0, -Math.PI / 2, 0, 0);
      } else if (o.kind === 'ngoi') {
        var gx2 = (i === 5 ? -L * 0.36 : L * 0.08);
        rt = gocNguoi(gx2, D + 0.28, zR - 0.04 - 0.84 * sc + 0.06 * sc, -Math.PI / 2, 0, 0);
      } else { // nam phao
        var th2 = t * 0.12 + o.ph, fx = L * 0.12 + Math.cos(th2) * 5, fy = D * 0.5 + Math.sin(th2 * 1.3) * 1.3;
        setI(iCyl, cylI++, ID, fx, fy, zW + 0.04, 0, 0, th2, 1.45, 1.1, 0.12, '#ff9ecb');
        setI(iCyl, cylI++, ID, fx + 0.0, fy, zW + 0.1, 0, 0, th2, 1.1, 0.78, 0.1, '#ffe8f1');
        rt = gocNguoi(fx, fy, zW + 0.17, th2 + 0.0, -Math.PI / 2, -0.92 * sc);
      }
      b = nguoiMat(o, rt.clone(), t, b);
      dau(rt.clone(), o, sc);
    });
    iBox.count = b; iSph.count = sphI; iCyl.count = cylI;
    iBox.instanceMatrix.needsUpdate = true; iBox.instanceColor.needsUpdate = true;
    iSph.instanceMatrix.needsUpdate = true; iSph.instanceColor.needsUpdate = true;
    iCyl.instanceMatrix.needsUpdate = true; iCyl.instanceColor.needsUpdate = true;
    iCone.instanceMatrix.needsUpdate = true; iCone.instanceColor.needsUpdate = true;
  }
  update(0);
  return {
    group: group, update: update,
    setCut: function (h) { cut.value = h; },
    soNguoi: NG.length, soGhe: nghe, soDu: ndu,
    kichThuoc: { dai: L, sau: D, tabRong: tw, tabNhoRa: tn }
  };
}
