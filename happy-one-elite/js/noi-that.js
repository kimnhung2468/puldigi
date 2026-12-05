/* Mat cat "nha bup be" cua tang dang boc (three.js r160 gan vao MapLibre bang custom layer).
   Du lieu: data/noi-that.json, sinh boi cong-cu/noi-that.py tu mat bang tang dien hinh CDT:
     tuong, do dac, kinh vien ngoai lay dung vi tri theo net mat bang; san la anh mat bang to lai mau go / gach.
   Toa do cuc bo giong khoi-toa.js: x = Dong, y = Bac (met), goc = tam hai thap (lon0, lat0 lay tu facade.info).
   API: add(), show(zSan, th) (th = 'A' | 'B' | null = ca hai), hide(), setUnit(uid, trangThai), clearUnits(), setNight(0..1). */
import * as THREE from '../vendor/three.module.min.js';
import { layBoVe, veChung } from './bo-ve-chung.js';

var MAU = {
  tuong: '#f5f2ec', dinhTuong: '#d8d0c4', doDac: '#ece7df', doDacToi: '#d9d2c7', giuong: '#f7f5f1',
  kinh: '#a8c8d8', khungKinh: '#f3efe7',
  sel: '#8e1b2e', hot: '#f1d680', hover: '#ffffff', tint: '#f1d680'
};

function ccw(r) { var a = 0; for (var i = 0; i < r.length; i++) { var p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a > 0 ? r : r.slice().reverse(); }
function shapeOf(poly) {
  var s = new THREE.Shape(ccw(poly[0]).map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
  for (var i = 1; i < poly.length; i++) s.holes.push(new THREE.Path(ccw(poly[i]).slice().reverse().map(function (p) { return new THREE.Vector2(p[0], p[1]); })));
  return s;
}
/* to mau dinh va nuong san bong: mat tren sang nhat, mat dung toi dan theo huong nang (Tay Nam xuong) */
var LD = new THREE.Vector3(-0.45, -0.6, 0.66).normalize();
function colorize(g, hex, k) {
  var c = new THREE.Color(hex).multiplyScalar(k || 1), n = g.attributes.position.count, a = new Float32Array(n * 3);
  var nor = g.attributes.normal, v = new THREE.Vector3();
  for (var i = 0; i < n; i++) {
    var f = 1;
    if (nor) { v.fromBufferAttribute(nor, i); f = v.z > 0.5 ? 1 : 0.70 + 0.26 * Math.max(0, v.dot(LD) / 0.75) + 0.04 * Math.abs(v.x); }
    a[i * 3] = c.r * f; a[i * 3 + 1] = c.g * f; a[i * 3 + 2] = c.b * f;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
function merge(list) {
  if (!list.length) return null;
  var pos = [], nor = [], col = [];
  list.forEach(function (g) {
    var gg = g.index ? g.toNonIndexed() : g;
    pos.push(gg.attributes.position.array); nor.push(gg.attributes.normal.array); col.push(gg.attributes.color.array);
    if (gg !== g) gg.dispose(); g.dispose();
  });
  function cat(arrs) { var n = 0; arrs.forEach(function (a) { n += a.length; }); var o = new Float32Array(n), k = 0; arrs.forEach(function (a) { o.set(a, k); k += a.length; }); return o; }
  var out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(cat(pos), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(cat(nor), 3));
  out.setAttribute('color', new THREE.BufferAttribute(cat(col), 3));
  return out;
}
function hash(a, b) { var x = Math.sin(a * 127.1 + b * 311.7 + 0.37) * 43758.5453; return x - Math.floor(x); }

/* opts: { map, maplibregl, data (noi-that.json), lon0, lat0, rotDeg, beforeId } */
export function createNoiThat(opts) {
  var map = opts.map, D = opts.data, H = D.cao_tuong || 2.55;
  var scene = new THREE.Scene(), root = new THREE.Group(); root.rotation.z = (opts.rotDeg || 0) * Math.PI / 180; scene.add(root);
  var lift = new THREE.Group(); root.add(lift);
  var towers = { A: new THREE.Group(), B: new THREE.Group() };
  lift.add(towers.A); lift.add(towers.B);
  var matSolid = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  var stats = { tuong: 0, doDac: 0, kinh: 0 };

  /* ---- san: anh mat bang to mau, mot tam phu ca hai thap, cat theo thap bang shader ---- */
  var g0 = D.san.goc, sanTex = new THREE.TextureLoader().load(D.san.anh, function () { map.triggerRepaint(); });
  sanTex.anisotropy = 8; sanTex.colorSpace = THREE.NoColorSpace;
  var gS = new THREE.BufferGeometry();
  gS.setAttribute('position', new THREE.Float32BufferAttribute([g0[0][0], g0[0][1], 0.03, g0[1][0], g0[1][1], 0.03, g0[2][0], g0[2][1], 0.03, g0[3][0], g0[3][1], 0.03], 3));
  gS.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  gS.setIndex([0, 2, 1, 0, 3, 2]);
  var ph = (D.xoay_bac_deg || 0) * Math.PI / 180;
  var sanU = { map: { value: sanTex }, uShowA: { value: 1 }, uShowB: { value: 1 }, uSplit: { value: D.tach_thap_x_m || 0 }, uCS: { value: new THREE.Vector2(Math.cos(ph), Math.sin(ph)) }, uNight: { value: 0 } };
  var sanMat = new THREE.ShaderMaterial({
    uniforms: sanU, transparent: true, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec2 vP; void main(){ vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform sampler2D map; uniform float uShowA, uShowB, uSplit, uNight; uniform vec2 uCS; varying vec2 vUv; varying vec2 vP;',
      'void main(){',
      '  float isB = dot(vP, uCS) < uSplit ? 0.0 : 1.0;',
      '  if ((isB < 0.5 && uShowA < 0.5) || (isB > 0.5 && uShowB < 0.5)) discard;',
      '  vec4 c = texture2D(map, vUv); if (c.a < 0.35) discard;',
      '  vec3 col = c.rgb * mix(1.0, 0.55, uNight) + vec3(0.10, 0.07, 0.02) * uNight;',
      '  gl_FragColor = vec4(col, c.a);',
      '}'].join('\n')
  });
  var sanMesh = new THREE.Mesh(gS, sanMat); sanMesh.renderOrder = 1; lift.add(sanMesh);

  /* ---- tuong: dung theo net mat bang ---- */
  ['A', 'B'].forEach(function (th) {
    var list = [];
    (D.tuong[th] || []).forEach(function (poly) {
      try {
        var g = new THREE.ExtrudeGeometry(shapeOf(poly), { depth: H, bevelEnabled: false, curveSegments: 1 });
        list.push(colorize(g, MAU.tuong));
        var gt = new THREE.ShapeGeometry(shapeOf(poly)); gt.translate(0, 0, H + 0.005); list.push(colorize(gt, MAU.dinhTuong));
      } catch (e) { /* bo qua da giac loi */ }
    });
    var m = merge(list); if (m) { towers[th].add(new THREE.Mesh(m, matSolid)); stats.tuong += m.attributes.position.count / 3; }
  });

  /* ---- do dac 3D: dung dung vi tri, kich thuoc, huong theo net ve mat bang (cong-cu/noi-that.py phan loai) ----
     o = { t: loai, c: [x, y] tam, g: goc truc u (rad), L: dai doc u, W: rong doc q, dau / lung: phia dau giuong, lung sofa }
     giuong, sofa, ban: dung mo hinh; ghe, tu, tbvs, khoi: dung theo dung vien net ve. Chieu cao la UOC TINH. */
  var MD = {
    khungGiuong: '#a8835f', dauGiuong: '#7d6248', nem: '#f7f5f1', goi: '#ffffff', chan: ['#b9c6cf', '#d3c2aa', '#c7b9c9', '#b8c4b0'],
    sofa: '#8f9aa1', sofaNem: '#a3adb3', matBan: '#b48a63', chanBan: '#6f5640', tu: '#efebe4', matTu: '#cfc7bb',
    ghe: '#d8cfc2', tbvs: '#fbfbfa', khoi: '#e6e0d6', tuAo: '#c9ad8a'
  };
  function boxAt(list, o, du, dq, lu, wq, z0, z1, hex) {          // hop xoay theo truc do dac
    if (lu <= 0.01 || wq <= 0.01 || z1 <= z0) return;
    var g = new THREE.BoxGeometry(lu, wq, z1 - z0), ca = Math.cos(o.g), sa = Math.sin(o.g);
    g.rotateZ(o.g); g.translate(o.c[0] + ca * du - sa * dq, o.c[1] + sa * du + ca * dq, 0.03 + (z0 + z1) / 2);
    list.push(colorize(g, hex));
  }
  function extrudeAt(list, poly, h, hex) {
    try { var g = new THREE.ExtrudeGeometry(shapeOf([poly]), { depth: h, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, 0.03); list.push(colorize(g, hex)); } catch (e) { /* bo qua */ }
  }
  var dem = { giuong: 0, sofa: 0, ban: 0, khac: 0 };
  ['A', 'B'].forEach(function (th) {
    var list = [];
    (D.do_dac[th] || []).forEach(function (o, i) {
      var L = o.L, W = o.W, hd = o.dau || 1;
      if (o.t === 'giuong') {
        var h = L / 2 * hd;                                          // dau giuong o +u * hd
        boxAt(list, o, 0, 0, L, W, 0, 0.28, MD.khungGiuong);
        boxAt(list, o, -0.03 * hd, 0, L - 0.1, W - 0.08, 0.28, 0.47, MD.nem);
        boxAt(list, o, -hd * (L / 2 - L * 0.31), 0, L * 0.62, W - 0.02, 0.47, 0.52, MD.chan[i % MD.chan.length]);   // chan dap phu phia cuoi giuong
        boxAt(list, o, h - 0.04 * hd, 0, 0.08, W + 0.08, 0, 1.05, MD.dauGiuong);                                      // dau giuong
        var np = W >= 1.15 ? 2 : 1, pw = (W - 0.3) / np;
        for (var k = 0; k < np; k++) boxAt(list, o, h - 0.34 * hd, -W / 2 + 0.15 + pw * (k + 0.5), 0.32, pw - 0.08, 0.47, 0.6, MD.goi);
        dem.giuong++;
      } else if (o.t === 'sofa') {
        var lg = o.lung || 1;
        boxAt(list, o, 0, 0, L, W, 0, 0.24, MD.sofa);
        boxAt(list, o, 0, -lg * 0.08, L - 0.36, W - 0.3, 0.24, 0.42, MD.sofaNem);
        boxAt(list, o, 0, lg * (W / 2 - 0.1), L, 0.2, 0.24, 0.8, MD.sofa);                    // lung tua
        [-1, 1].forEach(function (sd) { boxAt(list, o, sd * (L / 2 - 0.09), 0, 0.18, W, 0.24, 0.6, MD.sofa); });  // tay vin
        dem.sofa++;
      } else if (o.t === 'banan' || o.t === 'ban') {                // bo ban an: mat ban go, ghe hai ben canh dai
        var Lt = Math.max(0.8, L - 0.15), Wt = o.t === 'ban' ? W : Math.max(0.7, Math.min(1.0, W - 0.85));
        boxAt(list, o, 0, 0, Lt, Wt, 0.72, 0.76, MD.matBan);
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { boxAt(list, o, q[0] * (Lt / 2 - 0.08), q[1] * (Wt / 2 - 0.08), 0.05, 0.05, 0, 0.72, MD.chanBan); });
        if (o.t === 'banan') {
          var nc = Math.max(1, Math.round(Lt / 0.62));
          [-1, 1].forEach(function (sd) {
            for (var c = 0; c < nc; c++) {
              var du = -Lt / 2 + Lt * (c + 0.5) / nc, dq = sd * (Wt / 2 + 0.24);
              boxAt(list, o, du, dq, 0.42, 0.42, 0, 0.46, MD.ghe);                                   // mat ngoi
              boxAt(list, o, du, dq + sd * 0.19, 0.42, 0.05, 0.46, 0.86, MD.chanBan);                  // tua lung
            }
          });
        }
        dem.ban++;
      } else if (o.t === 'tu') {                                    // tu bep / ke thap
        boxAt(list, o, 0, 0, L, W, 0, 0.86, MD.tu);
        boxAt(list, o, 0, 0, L + 0.02, W + 0.03, 0.86, 0.9, MD.matTu);
        dem.khac++;
      } else if (o.t === 'tuao') {                                  // tu ao: cao bang tuong mat cat
        boxAt(list, o, 0, 0, L, W, 0, H - 0.02, MD.tuAo);
        dem.khac++;
      } else if (o.p) {
        extrudeAt(list, o.p, o.t === 'tbvs' ? 0.42 : 0.45, o.t === 'tbvs' ? MD.tbvs : (o.t === 'ghe' ? MD.ghe : MD.khoi));
        dem.khac++;
      }
    });
    var m = merge(list); if (m) { towers[th].add(new THREE.Mesh(m, matSolid)); stats.doDac += m.attributes.position.count / 3; }
  });
  stats.mon = dem;

  /* ---- kinh vien ngoai: cua so, vach kinh o cac doan khong co tuong ---- */
  var kinhMat = new THREE.MeshBasicMaterial({ color: MAU.kinh, transparent: true, opacity: 0.30, side: THREE.DoubleSide, depthWrite: false });
  ['A', 'B'].forEach(function (th) {
    var P = [], idx = [], frames = [];
    (D.kinh_ngoai[th] || []).forEach(function (run) {
      for (var i = 0; i < run.length - 1; i++) {
        var a = run[i], b = run[i + 1], o = P.length / 3;
        P.push(a[0], a[1], 0.05, b[0], b[1], 0.05, b[0], b[1], H, a[0], a[1], H);
        idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      // khung tren va bau cua mau trang
      [0.05, H - 0.06].forEach(function (z) {
        for (var j = 0; j < run.length - 1; j++) {
          var p = run[j], q = run[j + 1], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); if (L < 0.01) continue;
          var g = new THREE.BoxGeometry(L, 0.08, 0.08); g.rotateZ(Math.atan2(dy, dx)); g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z + 0.04);
          frames.push(colorize(g, MAU.khungKinh));
        }
      });
    });
    if (P.length) {
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
      var m = new THREE.Mesh(g, kinhMat); m.renderOrder = 3; towers[th].add(m); stats.kinh += idx.length / 3;
    }
    var fm = merge(frames); if (fm) towers[th].add(new THREE.Mesh(fm, matSolid));
  });

  /* ---- lop to mau can khi chon / re chuot / loc loai ---- */
  var unitMesh = {};
  (D.can || []).forEach(function (u) {
    if (u.uid === null || u.uid === undefined) return;
    var g = new THREE.ShapeGeometry(shapeOf([u.p])); g.translate(0, 0, 0.06);
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: MAU.sel, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 2; towers[u.th].add(m); unitMesh[u.uid] = { m: m, s: {} };
  });
  function paintUnit(rec) {
    var s = rec.s, c = s.sel ? MAU.sel : (s.hot || s.tint ? MAU.hot : (s.hover ? MAU.hover : null));
    rec.m.visible = !!c; if (c) { rec.m.material.color.set(c); rec.m.material.opacity = s.sel ? 0.45 : (s.hover && !s.hot && !s.tint ? 0.35 : 0.5); }
  }

  lift.visible = false;
  var state = { on: false, th: null };

  /* ---- custom layer ---- */
  var renderer = null, camera = null, mc = null, scale = 1;
  var layer = {
    id: 'noi-that', type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      renderer = layBoVe(m, gl);
      camera = new THREE.Camera();
      mc = opts.maplibregl.MercatorCoordinate.fromLngLat([opts.lon0, opts.lat0], 0);
      scale = mc.meterInMercatorCoordinateUnits();
    },
    render: function (gl, matrix) {
      if (!state.on) return;
      var mm = matrix && matrix.length === 16 ? matrix : (matrix && (matrix.defaultProjectionData ? matrix.defaultProjectionData.mainMatrix : matrix.modelViewProjectionMatrix));
      var l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(scale, -scale, scale));
      camera.projectionMatrix.fromArray(mm).multiply(l);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      try {
        veChung(renderer, gl, scene, camera, THREE.LinearSRGBColorSpace);
      } catch (e) { console.error('Noi that 3D loi khi ve', e); state.on = false; }
    }
  };

  return {
    layer: layer,
    stats: stats,
    add: function () { map.addLayer(layer, opts.beforeId); },
    /* hien mat cat o cao do zSan (mat tren san, met). th: 'A' | 'B' | null */
    show: function (zSan, th) {
      state.on = true; state.th = th || null; lift.visible = true; lift.position.z = zSan;
      towers.A.visible = !th || th === 'A'; towers.B.visible = !th || th === 'B';
      sanU.uShowA.value = towers.A.visible ? 1 : 0; sanU.uShowB.value = towers.B.visible ? 1 : 0;
      map.triggerRepaint();
    },
    hide: function () { state.on = false; lift.visible = false; this.clearUnits(); map.triggerRepaint(); },
    /* trang thai: { sel, hot, tint, hover } (gop voi trang thai cu) */
    setUnit: function (uid, st) { var r = unitMesh[uid]; if (!r) return; for (var k in st) r.s[k] = st[k]; paintUnit(r); map.triggerRepaint(); },
    clearUnits: function () { for (var k in unitMesh) { unitMesh[k].s = {}; unitMesh[k].m.visible = false; } },
    setNight: function (n) {
      sanU.uNight.value = n; matSolid.color.setScalar(1 - 0.5 * n); kinhMat.opacity = 0.30 + 0.25 * n;
      map.triggerRepaint();
    }
  };
}
