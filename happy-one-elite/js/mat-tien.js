/* Mat tien 3D bang shader (three.js r160) gan vao MapLibre bang custom layer.
   Moi thong so mau, nhip nam trong data/mat-tien.json. Toa do cuc bo: x = Dong, y = Bac, z = cao (met). */
import * as THREE from '../vendor/three.module.min.js';

THREE.ColorManagement.enabled = false; // mau viet theo sRGB, xuat thang, khong doi khong gian mau

var VERT = [
  'varying vec3 vP; varying float vU; varying vec3 vN; attribute float aU;',
  'void main(){ vP = position; vU = aU; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
].join('\n');

var FRAG = [
  'precision highp float;',
  'uniform float uCut, uTop, uN, uNight, uSeed, uHoverLo, uHoverHi, uBay, uFrameW, uFrameH, uRad, uCreamR, uWinW, uWinH, uBalc, uGreenR, uBase, uSanh, uRoofH, uLitP;',
  'uniform float uFB[40]; uniform float uFK[40];',
  'uniform vec3 uSun, uSunCol, uAmb, uSky, uView;',
  'uniform vec3 cKem, cKemT, cNau, cNauT, cKinh, cKinhS, cRail, cCay, cCayT, cDen, cVien, cSanh, cMai;',
  'varying vec3 vP; varying float vU; varying vec3 vN;',
  'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)) + uSeed) * 43758.5453); }',
  'float sdRB(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - r; }',
  'float bx(float v, float a, float b, float w){ return smoothstep(a-w,a+w,v) * (1.0 - smoothstep(b-w,b+w,v)); }',
  'void main(){',
  '  if (vP.z > uCut) discard;',
  '  vec3 n = normalize(vN);',
  '  if (dot(n, uView) < -0.02) discard;',
  '  float z = vP.z;',
  '  float fb = 0.0, fh = 3.3, fk = 0.0, fi = 0.0;',
  '  for (int i = 0; i < 40; i++) { if (float(i) >= uN) break; if (z >= uFB[i]) { fb = uFB[i]; fi = float(i); fk = uFK[i]; fh = uFB[i+1] - uFB[i]; } }',
  '  bool roof = z >= uTop;',
  '  float y = clamp((z - fb) / fh, 0.0, 1.0);',
  '  float aaU = fwidth(vU) / uBay, aaZ = fwidth(z) / fh;',
  '  float wU = aaU * 0.8 + 0.002, wY = aaZ * 0.8 + 0.002;',
  '  float far = smoothstep(0.22, 0.6, max(aaU, aaZ));',
  '  float bi = floor(vU / uBay), bu = fract(vU / uBay);',
  /* khung kem bo goc om nhom tang */
  '  float fw = uBay * uFrameW; float cu = vU / fw; float ci = floor(cu);',
  '  float offs = floor(hash(vec2(ci, 7.0)) * uFrameH);',
  '  float gi = floor((fi + offs) / uFrameH);',
  '  float gy = fi + offs - gi * uFrameH + y;',
  '  vec2 pp = vec2((cu - ci - 0.5) * fw, (gy - uFrameH * 0.5) * 3.3);',
  '  vec2 bb = vec2(fw * 0.5 - 0.1, uFrameH * 1.65 - 0.1);',
  '  float sd = sdRB(pp, bb, uRad);',
  '  float inF = 1.0 - smoothstep(-0.04, 0.04, sd);',
  '  float creamCell = step(0.6 * hash(vec2(ci, 1.0)) + 0.4 * hash(vec2(ci, gi + 13.0)), uCreamR);',
  '  float cream = inF * creamCell;',
  '  vec3 col = cNau * (0.9 + 0.2 * hash(vec2(bi, fi)));',
  '  col = mix(col, cNauT, 0.35 * (1.0 - inF) * step(0.5, hash(vec2(ci, gi + 3.0))));',
  '  col = mix(col, cKem * (0.95 + 0.07 * hash(vec2(ci, gi))), cream);',
  '  float rim = (1.0 - smoothstep(0.0, 0.34, abs(sd + 0.14))) * cream;',
  /* cua so, lan can kinh */
  '  float wx = bx(bu, 0.5 - uWinW * 0.5, 0.5 + uWinW * 0.5, wU);',
  '  float win = wx * bx(y, 0.30, 0.30 + uWinH, wY);',
  '  float rail = bx(bu, 0.04, 0.96, wU) * bx(y, 0.06, 0.28, wY) * step(hash(vec2(ci, gi + 5.0)), uBalc);',
  '  float slab = 1.0 - smoothstep(0.05, 0.05 + wY * 2.0, y);',
  '  col = mix(col, cKem, slab * 0.9);',
  /* cay xanh */
  '  float gp = step(hash(vec2(bi + 11.0, fi + 3.0)), uGreenR) * bx(y, 0.04, 0.24, wY);',
  '  float garden = step(2.5, fk) * step(fk, 3.5);',
  '  gp = max(gp, garden * bx(y, 0.0, 0.7, wY) * (0.55 + 0.45 * hash(vec2(bi, 91.0))));',
  '  vec3 leaf = mix(cCayT, cCay, hash(vec2(bi * 3.1, fi + vU)));',
  /* de thuong mai: op kem, sanh kinh sang vang */
  '  float inBase = step(fi + 0.5, uBase);',
  '  float lam = step(0.5, fract(vU / 0.7)) * 0.07;',
  '  vec3 baseCol = cKem * (0.9 - lam);',
  '  float sf = bx(bu, 0.05, 0.95, wU) * bx(y, 0.08, 0.86, wY) * step(fi + 0.5, uSanh);',
  '  float bwin = bx(bu, 0.18, 0.82, wU) * bx(y, 0.25, 0.8, wY) * (1.0 - step(fi + 0.5, uSanh));',
  '  if (roof) {',
  '    float rz = z - uTop;',
  '    col = cKem * (0.96 - 0.12 * (1.0 - smoothstep(0.0, 0.9, rz)));',
  '    float lf = step(hash(vec2(bi, 2.0)), 0.6) * smoothstep(uRoofH * 0.55, uRoofH * 0.75, rz);',
  '    col = mix(col, leaf, lf * 0.9);',
  '    rim = smoothstep(uRoofH - 0.5, uRoofH, rz);',
  '    win = 0.0; rail = 0.0; gp = 0.0; sf = 0.0; bwin = 0.0;',
  '  } else if (inBase > 0.5) {',
  '    col = baseCol; rim = 0.0; win = 0.0; rail = 0.0; gp *= 0.0;',
  '  }',
  /* anh sang */
  '  float dif = max(dot(n, uSun), 0.0);',
  '  vec3 light = uAmb + uSunCol * dif;',
  '  vec3 color = col * light;',
  '  color = mix(color, leaf * light * 0.95, gp);',
  /* kinh */
  '  float fres = pow(1.0 - clamp(dot(n, uView), 0.0, 1.0), 2.5);',
  '  vec3 glass = mix(cKinh, cKinhS, y * 0.7 + 0.1);',
  '  glass = mix(glass, uSky, 0.1 + 0.4 * fres);',
  '  glass *= mix(1.0, 0.32, uNight);',
  '  vec3 gl = glass * (uAmb * 1.15 + uSunCol * dif * 0.35);',
  '  color = mix(color, gl, win * (1.0 - gp));',
  '  vec3 rl = mix(cRail, uSky, 0.25 + 0.4 * fres) * mix(1.0, 0.4, uNight);',
  '  color = mix(color, rl * (uAmb * 1.2 + uSunCol * dif * 0.4), rail * 0.8 * (1.0 - win) * (1.0 - gp));',
  '  color = mix(color, glass * (uAmb + uSunCol * dif * 0.3) * 0.9, bwin);',
  /* sanh sang vang */
  '  color = mix(color, cSanh * (0.72 + 0.4 * uNight), sf * 0.9);',
  /* ban dem */
  '  float on = step(hash(vec2(bi * 1.7 + 3.0, fi * 2.3 + 1.0)), uLitP);',
  '  float flick = 0.7 + 0.5 * hash(vec2(bi + 5.0, fi));',
  '  vec3 em = cDen * on * flick * (win + bwin * 0.9) * (1.0 - gp) * uNight;',
  '  em += cVien * rim * uNight * 1.3;',
  '  em += cSanh * sf * uNight * 0.5;',
  '  color += em;',
  '  color = mix(color, mix(cNau, cKem, uCreamR * 0.8) * light * 0.95, far * 0.6);',
  '  if (z >= uHoverLo && z <= uHoverHi) color = mix(color, vec3(0.95, 0.84, 0.5), 0.42);',
  '  gl_FragColor = vec4(color, 1.0);',
  '}'
].join('\n');

var WATER_FRAG = [
  'precision highp float; uniform float uT, uDay; uniform vec3 cA, cB; varying vec3 vP;',
  'void main(){ vec2 p = vP.xy * 0.45;',
  '  float c = abs(sin(p.x*3.1 + uT) + sin(p.y*2.7 - uT*1.3) + sin((p.x+p.y)*2.2 + uT*0.7)) / 3.0;',
  '  vec3 col = mix(cA, cB, pow(1.0 - c, 3.0)); col *= 0.85 + 0.15 * uDay;',
  '  gl_FragColor = vec4(col, 1.0); }'
].join('\n');
var WATER_VERT = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';

function hexV(h) { var c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); }

function dpSimplify(pts, tol) {
  function dist(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (!l) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    var t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function rec(a, b, out) {
    var m = -1, md = 0;
    for (var i = a + 1; i < b; i++) { var d = dist(pts[i], pts[a], pts[b]); if (d > md) { md = d; m = i; } }
    if (md > tol) { rec(a, m, out); out.push(pts[m]); rec(m, b, out); }
  }
  var out = [pts[0]]; rec(0, pts.length - 1, out); out.push(pts[pts.length - 1]); return out;
}

/* opts: { map, maplibregl, vien, floors:[{base,top,nhom}], roofTop, topFloors, cfg, beforeId } */
export function createFacade(opts) {
  var map = opts.map, cfg = opts.cfg, nh = cfg.nhip, mau = cfg.mau;
  // goc toa do = tam hai thap
  var all = [];
  opts.vien.features.forEach(function (f) { f.geometry.coordinates[0].forEach(function (p) { all.push(p); }); });
  var lon0 = 0, lat0 = 0; all.forEach(function (p) { lon0 += p[0]; lat0 += p[1]; }); lon0 /= all.length; lat0 /= all.length;
  var kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 111320;
  function loc(p) { return [(p[0] - lon0) * kx, (p[1] - lat0) * ky]; }

  var rawRings = opts.vien.features.map(function (f) { var r = f.geometry.coordinates[0].map(loc); r.pop(); return r; });
  var scene = new THREE.Scene();
  var roofTop = opts.roofTop, topF = opts.topFloors;

  // ---- uniform chung ----
  var fb = new Array(40).fill(1e5), fk = new Array(40).fill(0);
  var kindOf = { 'thuong-mai': 0, 'thuong-mai-officetel': 1, 'officetel': 1, 'can-ho': 2, 'vuon': 3, 'space-villa': 4, 'tien-ich': 5 };
  opts.floors.forEach(function (f, i) { fb[i] = f.base; fk[i] = kindOf[f.nhom] || 0; });
  fb[opts.floors.length] = topF;
  var U = {
    uCut: { value: 1e5 }, uTop: { value: topF }, uN: { value: opts.floors.length }, uNight: { value: 0 }, uSeed: { value: 3.7 },
    uHoverLo: { value: -1 }, uHoverHi: { value: -1 }, uBay: { value: nh.buoc_cua_m }, uFrameW: { value: nh.khung_rong_buoc }, uFrameH: { value: nh.khung_cao_tang },
    uRad: { value: nh.ban_kinh_bo_goc_m }, uCreamR: { value: nh.ty_le_khung_kem }, uWinW: { value: nh.ty_le_cua_ngang }, uWinH: { value: nh.ty_le_cua_doc },
    uBalc: { value: nh.ty_le_ban_cong_kinh }, uGreenR: { value: nh.ty_le_cay_bac }, uBase: { value: nh.so_tang_de }, uSanh: { value: nh.so_tang_sanh },
    uRoofH: { value: roofTop - topF }, uLitP: { value: nh.xac_suat_den_dem },
    uFB: { value: fb }, uFK: { value: fk },
    uSun: { value: new THREE.Vector3(0.3, 0.3, 0.9) }, uSunCol: { value: new THREE.Vector3(0.7, 0.65, 0.55) }, uAmb: { value: new THREE.Vector3(0.5, 0.54, 0.62) },
    uSky: { value: hexV(cfg.anh_sang.bau_troi_ngay) }, uView: { value: new THREE.Vector3(0, -0.5, 0.85) },
    cKem: { value: hexV(mau.kem) }, cKemT: { value: hexV(mau.kem_toi) }, cNau: { value: hexV(mau.nau) }, cNauT: { value: hexV(mau.nau_toi) },
    cKinh: { value: hexV(mau.kinh) }, cKinhS: { value: hexV(mau.kinh_sang) }, cRail: { value: hexV(mau.lan_can_kinh) },
    cCay: { value: hexV(mau.cay) }, cCayT: { value: hexV(mau.cay_toi) }, cDen: { value: hexV(mau.den_cua_so) }, cVien: { value: hexV(mau.vien_khung_dem) },
    cSanh: { value: hexV(mau.sanh) }, cMai: { value: hexV(mau.mai) }
  };
  var wallMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, side: THREE.DoubleSide, extensions: { derivatives: true } });

  // ---- tuong ----
  var roofMats = [];
  rawRings.forEach(function (raw) {
    var pts = dpSimplify(raw.concat([raw[0]]), 0.6); pts.pop();
    var ar = 0; for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; ar += a[0] * b[1] - b[0] * a[1]; }
    if (ar < 0) pts.reverse(); // nguoc chieu kim dong ho -> phap tuyen ra ngoai = (dy, -dx)
    var pos = [], nor = [], au = [], idx = [], u = 0;
    for (var j = 0; j < pts.length; j++) {
      var p = pts[j], q = pts[(j + 1) % pts.length], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1e-6;
      var nx = dy / len, ny = -dx / len, o = pos.length / 3;
      pos.push(p[0], p[1], 0, q[0], q[1], 0, q[0], q[1], roofTop, p[0], p[1], roofTop);
      for (var k = 0; k < 4; k++) nor.push(nx, ny, 0);
      au.push(u, u + len, u + len, u); u += len;
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(au, 1));
    g.setIndex(idx);
    var m = new THREE.Mesh(g, wallMat); m.frustumCulled = false; scene.add(m);
    // mai
    var shape = new THREE.Shape(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    var rm = new THREE.MeshBasicMaterial({ color: new THREE.Color(mau.mai), side: THREE.DoubleSide });
    var rmesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), rm); rmesh.position.z = roofTop; rmesh.frustumCulled = false;
    scene.add(rmesh); roofMats.push(rm); (createFacade._roofs = createFacade._roofs || []).push(rmesh);
  });
  var roofMeshes = createFacade._roofs; createFacade._roofs = null;

  // ---- ho boi day kinh tren mai, bac ngang khe giua hai thap ----
  var pool = null, poolInfo = null;
  (function () {
    var A = rawRings[0], B = rawRings[1], seam = [];
    A.forEach(function (p) { var d = 1e9; B.forEach(function (q) { d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1])); }); if (d < 1.5) seam.push(p); });
    var cx, cy, ang;
    if (seam.length >= 3) {
      cx = 0; cy = 0; seam.forEach(function (p) { cx += p[0]; cy += p[1]; }); cx /= seam.length; cy /= seam.length;
      var sxx = 0, sxy = 0, syy = 0; seam.forEach(function (p) { var a = p[0] - cx, b = p[1] - cy; sxx += a * a; sxy += a * b; syy += b * b; });
      var th = 0.5 * Math.atan2(2 * sxy, sxx - syy); // huong khe
      ang = th + Math.PI / 2; // truc dai ho boi vuong goc voi khe
    } else {
      var ca = A.reduce(function (s, p) { return [s[0] + p[0] / A.length, s[1] + p[1] / A.length]; }, [0, 0]);
      var cb = B.reduce(function (s, p) { return [s[0] + p[0] / B.length, s[1] + p[1] / B.length]; }, [0, 0]);
      cx = (ca[0] + cb[0]) / 2; cy = (ca[1] + cb[1]) / 2; ang = Math.atan2(cb[1] - ca[1], cb[0] - ca[0]);
    }
    var hp = cfg.ho_boi, g = new THREE.Group();
    var glass = new THREE.Mesh(new THREE.BoxGeometry(hp.dai_m, hp.rong_m, hp.cao_thanh_m),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(mau.nuoc), transparent: true, opacity: 0.55, depthWrite: false }));
    glass.position.z = hp.cao_thanh_m / 2; glass.renderOrder = 3; g.add(glass);
    var wm = new THREE.ShaderMaterial({ vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, uniforms: { uT: { value: 0 }, uDay: { value: 1 }, cA: { value: hexV(mau.nuoc) }, cB: { value: hexV(mau.nuoc_sang) } } });
    var water = new THREE.Mesh(new THREE.PlaneGeometry(hp.dai_m - 0.7, hp.rong_m - 0.7), wm);
    water.position.z = hp.cao_thanh_m - 0.3; g.add(water);
    var rimM = new THREE.MeshBasicMaterial({ color: new THREE.Color(mau.kem) });
    [[0, hp.rong_m / 2, hp.dai_m + 0.4, 0.4], [0, -hp.rong_m / 2, hp.dai_m + 0.4, 0.4], [hp.dai_m / 2, 0, 0.4, hp.rong_m], [-hp.dai_m / 2, 0, 0.4, hp.rong_m]].forEach(function (r) {
      var b = new THREE.Mesh(new THREE.BoxGeometry(r[2], r[3], 0.45), rimM); b.position.set(r[0], r[1], hp.cao_thanh_m); g.add(b);
    });
    g.position.set(cx, cy, roofTop - 0.2); g.rotation.z = ang; scene.add(g);
    pool = { g: g, wm: wm, rimM: rimM, glassM: glass.material };
    var gx = lon0 + cx / kx, gy = lat0 + cy / ky;
    poolInfo = { lon: gx, lat: gy, huong_deg: Math.round((ang * 180 / Math.PI) % 180), diem_khe: seam.length };
  })();

  // ---- custom layer ----
  var renderer = null, camera = null, mc = null, scale = 1;
  var layer = {
    id: 'mat-tien', type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false; renderer.setPixelRatio(1);
      camera = new THREE.Camera();
      mc = opts.maplibregl.MercatorCoordinate.fromLngLat([lon0, lat0], 0);
      scale = mc.meterInMercatorCoordinateUnits();
    },
    render: function (gl, matrix) {
      var mm = matrix && matrix.length === 16 ? matrix : (matrix && (matrix.defaultProjectionData ? matrix.defaultProjectionData.mainMatrix : matrix.modelViewProjectionMatrix));
      var l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(scale, -scale, scale));
      camera.projectionMatrix.fromArray(mm).multiply(l);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      // huong nhin (xap xi truc giao): tu be mat ve phia may anh
      var b = map.getBearing() * Math.PI / 180, p = map.getPitch() * Math.PI / 180;
      U.uView.value.set(-Math.sin(b) * Math.sin(p), -Math.cos(b) * Math.sin(p), Math.cos(p));
      if (pool) pool.wm.uniforms.uT.value = performance.now() / 1000 * 1.6;
      try {
        renderer.resetState();
        renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        renderer.render(scene, camera);
      } catch (e) { console.error('Mat tien 3D loi khi ve', e); if (opts.onFail) opts.onFail(); }
    }
  };

  var api = {
    layer: layer,
    add: function () { map.addLayer(layer, opts.beforeId); },
    setCut: function (h) {
      var v = (h === null || h === undefined) ? 1e5 : h;
      U.uCut.value = v;
      var showRoof = v >= roofTop;
      roofMeshes.forEach(function (r) { r.visible = showRoof; });
      if (pool) pool.g.visible = showRoof; map.triggerRepaint();
    },
    setHover: function (lo, hi) { U.uHoverLo.value = lo === null ? -1 : lo; U.uHoverHi.value = lo === null ? -1 : hi; map.triggerRepaint(); },
    // az: do tu Bac theo chieu kim dong ho; alt: do cao mat troi (do)
    setSun: function (az, alt) {
      var a = az * Math.PI / 180, h = alt * Math.PI / 180;
      U.uSun.value.set(Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)).normalize();
      var day = Math.max(0, Math.min(1, (alt + 2) / 10));              // 0 khi mat troi duoi chan troi
      var night = 1 - Math.max(0, Math.min(1, (alt + 6) / 8));         // dem hoan toan khi alt < -6
      var low = 1 - Math.max(0, Math.min(1, alt / 40));                 // nang thap: am hon
      var inten = day * (0.66 + 0.5 * Math.min(1, Math.sin(Math.max(h, 0)) * 1.4));
      U.uSunCol.value.set(inten * (1.0), inten * (0.97 - 0.2 * low), inten * (0.92 - 0.38 * low));
      var amb = [0.57, 0.6, 0.68], nb = [0.22, 0.26, 0.42], t = night;
      U.uAmb.value.set(amb[0] + (nb[0] - amb[0]) * t, amb[1] + (nb[1] - amb[1]) * t, amb[2] + (nb[2] - amb[2]) * t);
      var sd = new THREE.Color(cfg.anh_sang.bau_troi_ngay), sn = new THREE.Color(cfg.anh_sang.bau_troi_dem);
      U.uSky.value.set(sd.r + (sn.r - sd.r) * t, sd.g + (sn.g - sd.g) * t, sd.b + (sn.b - sd.b) * t);
      U.uNight.value = night;
      var rc = new THREE.Color(mau.mai).multiplyScalar(0.55 + 0.5 * (1 - night));
      roofMats.forEach(function (m) { m.color.copy(rc).multiply(new THREE.Color(0.75 + 0.25 * inten + 0.2, 0.75 + 0.2 * inten + 0.2, 0.75 + 0.15 * inten + 0.2)); });
      if (pool) { pool.wm.uniforms.uDay.value = 1 - night; }
      map.triggerRepaint();
      return night;
    },
    info: { lon0: lon0, lat0: lat0, ho_boi: poolInfo }
  };
  return api;
}
