/* Tia sang "bling bling" chay len, chi huong ket noi (three.js r160 qua custom layer cua MapLibre).
   Du lieu: data/tia-ket-noi.json (sinh boi cong-cu/tia-ket-noi-tao.py).
   Dung:  var tia = taoTiaKetNoi({ maplibregl: maplibregl, url: 'data/tia-ket-noi.json' });
          tia.add(map); tia.setVisible(true|false); tia.setAnim(true|false); tia.remove();
   Hien khi nhin toan canh (zoom 12.6 den 16), mo dan khi zoom sat (het o 17.6). Be rong tia, kich thuoc mui ten, nhan co dinh theo pixel man hinh. */
import * as THREE from '../vendor/three.module.min.js';
import { layBoVe, veChung } from './bo-ve-chung.js';

THREE.ColorManagement.enabled = false;

var VERT_BEAM = [
  'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
].join('\n');
var FRAG_BEAM = [
  'precision highp float; varying vec2 vUv; uniform float uOp, uT, uPh; uniform vec3 uCol;',
  'void main(){',
  '  float e = abs(vUv.x * 2.0 - 1.0);',
  '  float core = pow(1.0 - e, 4.0), halo = pow(1.0 - e, 2.0) * 0.34;',
  '  float fade = pow(1.0 - vUv.y, 1.35) * smoothstep(0.0, 0.03, vUv.y);',
  '  float shim = 0.82 + 0.18 * sin(vUv.y * 38.0 - uT * 3.0 + uPh);',
  '  float a = clamp((core * 0.98 + halo * 1.5) * fade * shim * uOp, 0.0, 1.0);',
  '  vec3 c = mix(vec3(0.93, 0.66, 0.2), uCol, clamp(core * 1.4, 0.0, 1.0));',
  '  gl_FragColor = vec4(c, a);',
  '}'
].join('\n');
/* mui ten phat sang: dau mui ten + than mo dan ve sau */
var FRAG_ARROW = [
  'precision highp float; varying vec2 vUv; uniform float uOp, uF; uniform vec3 uCol;',
  'void main(){',
  '  float x = abs(vUv.x - 0.5) * 2.0, y = vUv.y;',
  '  float head = step(0.50, y) * step(x, (1.0 - y) * 2.0 * 0.5 + 0.02) ;',
  '  float inner = step(0.50, y) * smoothstep(0.0, 0.5, ((1.0 - y) * 1.0 - x * 0.5));',
  '  float tail = (1.0 - step(0.5, y)) * smoothstep(0.30, 0.0, x) * smoothstep(0.0, 0.5, y);',
  '  float glow = exp(-pow(x * 1.5, 2.0)) * exp(-pow((y - 0.55) * 2.2, 2.0)) * 0.45;',
  '  float k = max(head * (0.55 + 0.45 * inner), tail * 0.75) + glow;',
  '  float env = sin(3.14159 * clamp(uF, 0.0, 1.0)); env = pow(env, 0.6);',
  '  float a = clamp(k * env * uOp, 0.0, 1.0);',
  '  vec3 c = mix(vec3(0.95, 0.68, 0.22), uCol, clamp(k * 1.2, 0.0, 1.0));',
  '  gl_FragColor = vec4(c, a);',
  '}'
].join('\n');
var VERT_SPARK = [
  'attribute float aPh; attribute float aZ; attribute vec2 aXY; uniform float uT, uH, uW, uPx; varying float vA;',
  'void main(){',
  '  float tw = 0.5 + 0.5 * sin(uT * (1.6 + aPh * 2.0) + aPh * 40.0);',
  '  float drift = fract(aZ + uT * 0.035 * (0.5 + aPh));',
  '  vec3 p = vec3(aXY * uW, drift * uH);',
  '  vA = pow(tw, 2.0) * (1.0 - drift) * smoothstep(0.0, 0.06, drift);',
  '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
  '  gl_PointSize = uPx * (0.7 + aPh * 0.9);',
  '}'
].join('\n');
var FRAG_SPARK = [
  'precision highp float; varying float vA; uniform vec3 uCol; uniform float uOp;',
  'void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; float a = pow(max(1.0 - r, 0.0), 2.0) * vA * uOp; gl_FragColor = vec4(uCol * a, a); }'
].join('\n');
var FRAG_HALO = [
  'precision highp float; varying vec2 vUv; uniform float uOp, uT; uniform vec3 uCol;',
  'void main(){ vec2 d = vUv - 0.5; float r = length(d) * 2.0; float pulse = 0.85 + 0.15 * sin(uT * 2.0);',
  '  float a = (pow(max(1.0 - r, 0.0), 2.2) * 0.8 + smoothstep(0.08, 0.0, abs(r - 0.78)) * 0.35) * uOp * pulse; gl_FragColor = vec4(mix(vec3(0.93, 0.66, 0.2), uCol, 0.6), clamp(a, 0.0, 1.0)); }'
].join('\n');
var VERT_LABEL = [
  'varying vec2 vUv; uniform vec3 uPos; uniform vec2 uSize, uVp; uniform float uLift;',
  'void main(){ vUv = uv; vec4 c = projectionMatrix * modelViewMatrix * vec4(uPos, 1.0);',
  '  vec2 off = (uv - vec2(0.5, 0.0)) * uSize; off.y += uLift;',
  '  c.xy += off * 2.0 / uVp * c.w; gl_Position = c; }'
].join('\n');
var FRAG_LABEL = [
  'precision highp float; varying vec2 vUv; uniform sampler2D uTex; uniform float uOp;',
  'void main(){ vec4 t = texture2D(uTex, vUv); gl_FragColor = vec4(t.rgb, t.a * uOp); if (gl_FragColor.a < 0.01) discard; }'
].join('\n');

function dinhDang(n) { return String(n).replace('.', ','); }

function veNhan(d) {
  var dpr = 2, f1 = 'bold 26px "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif', f2 = '20px "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif';
  var sub = [];
  if (d.km) sub.push(dinhDang(d.km) + ' km'); if (d.phut) sub.push(d.phut + ' phút');
  var s2 = sub.join('  ·  '), cv = document.createElement('canvas'), cx = cv.getContext('2d');
  cx.font = f1; var w1 = cx.measureText(d.nhan).width; cx.font = f2; var w2 = s2 ? cx.measureText(s2).width : 0;
  var W = Math.ceil(Math.max(w1, w2)) + 28, Hh = s2 ? 76 : 46;
  cv.width = W * dpr; cv.height = Hh * dpr; cx = cv.getContext('2d'); cx.scale(dpr, dpr); cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillStyle = 'rgba(14,34,72,0.74)'; var rr = 12; cx.beginPath(); cx.moveTo(rr, 0); cx.lineTo(W - rr, 0); cx.quadraticCurveTo(W, 0, W, rr); cx.lineTo(W, Hh - rr); cx.quadraticCurveTo(W, Hh, W - rr, Hh); cx.lineTo(rr, Hh); cx.quadraticCurveTo(0, Hh, 0, Hh - rr); cx.lineTo(0, rr); cx.quadraticCurveTo(0, 0, rr, 0); cx.fill();
  cx.shadowColor = 'rgba(0,0,0,.45)'; cx.shadowBlur = 3; cx.shadowOffsetY = 1;
  cx.font = f1; cx.fillStyle = '#ffffff'; cx.fillText(d.nhan, W / 2, s2 ? 22 : 24);
  if (s2) { cx.font = f2; cx.fillStyle = '#ffe9b0'; cx.fillText(s2, W / 2, 54); }
  var tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  return { tex: tex, w: W, h: Hh };
}

export function taoTiaKetNoi(opts) {
  opts = opts || {};
  var url = opts.url || 'data/tia-ket-noi.json', mlgl = opts.maplibregl || window.maplibregl;
  var map = null, data = null, scene = new THREE.Scene(), camera = null, renderer = null, mc = null, scale = 1;
  var vis = true, anim = true, added = false, removed = false, timer = 0, layerOn = false, rays = [], disposables = [];
  var lon0 = 0, lat0 = 0, kx = 1, ky = 111320, ID = 'tia-ket-noi';
  var uT = { value: 0 }, uVp = { value: new THREE.Vector2(1, 1) };
  var COL = new THREE.Color(1.0, 0.93, 0.72);
  var PX = { rong: 4.6, mui: 15, cao_mui: 34 };

  function loc(lon, lat) { return [(lon - lon0) * kx, (lat - lat0) * ky]; }
  function crossed(w, h) {      // hai tam giao nhau de nhin tu moi goc, goc duoi o z = 0
    var P = [], UV = [], I = [], k;
    for (k = 0; k < 2; k++) {
      var o = P.length / 3, c = k ? [0, 1] : [1, 0];
      P.push(-0.5 * c[0], -0.5 * c[1], 0, 0.5 * c[0], 0.5 * c[1], 0, 0.5 * c[0], 0.5 * c[1], h, -0.5 * c[0], -0.5 * c[1], h);
      UV.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    return g;
  }
  function mat(frag, uniforms, extra) {
    var m = new THREE.ShaderMaterial(Object.assign({ vertexShader: VERT_BEAM, fragmentShader: frag, uniforms: uniforms, transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide }, extra || {}));
    disposables.push(m); return m;
  }

  function build() {
    lon0 = data.tam[0]; lat0 = data.tam[1]; kx = 111320 * Math.cos(lat0 * Math.PI / 180);
    var gBeam = crossed(1, 1); disposables.push(gBeam);
    var plane = new THREE.PlaneGeometry(1, 1); disposables.push(plane);
    data.diem.forEach(function (d, idx) {
      var p = loc(d.lon, d.lat), ph = idx * 1.37, r = {};
      r.d = d; r.pos = p; r.H = d.cao_m || 220; r.kh = 1 + 0.45 * (idx % 4); r.ph = idx * 0.173 % 1;
      var op = { value: 1 };
      r.op = op;
      r.beam = new THREE.Mesh(gBeam, mat(FRAG_BEAM, { uOp: op, uT: uT, uPh: { value: ph }, uCol: { value: COL } }));
      r.beam.position.set(p[0], p[1], 0); r.beam.frustumCulled = false; r.beam.renderOrder = 5; scene.add(r.beam);
      var gA = crossed(1, 1); disposables.push(gA);
      r.uF = { value: 0 };
      r.arrow = new THREE.Mesh(gA, mat(FRAG_ARROW, { uOp: op, uF: r.uF, uCol: { value: new THREE.Color(1, 0.97, 0.86) } }));
      r.arrow.frustumCulled = false; r.arrow.renderOrder = 6; scene.add(r.arrow);
      r.halo = new THREE.Mesh(plane, mat(FRAG_HALO, { uOp: op, uT: uT, uCol: { value: new THREE.Color(1, 0.9, 0.62) } }));
      r.halo.position.set(p[0], p[1], 0.5); r.halo.frustumCulled = false; r.halo.renderOrder = 4; scene.add(r.halo);
      // hat lap lanh
      var N = 14, aPh = [], aZ = [], aXY = [], pos = [], i;
      for (i = 0; i < N; i++) { aPh.push((Math.sin(i * 12.9 + idx * 4.1) * 0.5 + 0.5)); aZ.push((i + 0.5) / N); aXY.push(Math.sin(i * 7.7 + idx) * 0.9, Math.cos(i * 5.3 + idx * 2.0) * 0.9); pos.push(0, 0, 0); }
      var gs = new THREE.BufferGeometry(); gs.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gs.setAttribute('aPh', new THREE.Float32BufferAttribute(aPh, 1)); gs.setAttribute('aZ', new THREE.Float32BufferAttribute(aZ, 1)); gs.setAttribute('aXY', new THREE.Float32BufferAttribute(aXY, 2)); disposables.push(gs);
      r.uH = { value: 100 }; r.uW = { value: 1 };
      r.spark = new THREE.Points(gs, new THREE.ShaderMaterial({ vertexShader: VERT_SPARK, fragmentShader: FRAG_SPARK, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
        uniforms: { uT: uT, uH: r.uH, uW: r.uW, uPx: { value: 4.5 }, uOp: op, uCol: { value: new THREE.Color(1, 0.96, 0.8) } } }));
      disposables.push(r.spark.material); r.spark.position.set(p[0], p[1], 0); r.spark.frustumCulled = false; r.spark.renderOrder = 6; scene.add(r.spark);
      // nhan
      var lb = veNhan(d); disposables.push(lb.tex); r.lw = lb.w; r.lh = lb.h;
      r.uPos = { value: new THREE.Vector3(p[0], p[1], r.H) }; r.uLift = { value: 6 };
      r.label = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: VERT_LABEL, fragmentShader: FRAG_LABEL, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTex: { value: lb.tex }, uOp: op, uPos: r.uPos, uSize: { value: new THREE.Vector2(lb.w, lb.h) }, uVp: uVp, uLift: r.uLift } }));
      disposables.push(r.label.material); r.label.frustumCulled = false; r.label.renderOrder = 9; scene.add(r.label);
      rays.push(r);
    });
  }

  function mpp(z) { return 78271.51696 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, z); }
  var layer = {
    id: ID, type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      renderer = layBoVe(m, gl);
      camera = new THREE.Camera(); mc = mlgl.MercatorCoordinate.fromLngLat([lon0, lat0], 0); scale = mc.meterInMercatorCoordinateUnits();
    },
    render: function (gl, matrix) {
      var z = map.getZoom(), now = performance.now() / 1000;
      var fade = Math.min(1, Math.max(0, (z - 12.4) / 0.8)) * Math.min(1, Math.max(0, (17.6 - z) / 1.6));
      var show = vis && fade > 0.01;
      if (!show) return;
      var m1 = mpp(z);   // met tren mot pixel CSS (gan dung o tam man hinh)
      var pr = map.getCanvas().width / Math.max(1, map.getCanvas().clientWidth); uVp.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
      var dprPx = pr;
      if (anim) uT.value = now % 3600;
      var mm = matrix && matrix.length === 16 ? matrix : (matrix && (matrix.defaultProjectionData ? matrix.defaultProjectionData.mainMatrix : matrix.modelViewProjectionMatrix));
      var l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(scale, -scale, scale));
      camera.projectionMatrix.fromArray(mm).multiply(l); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      rays.forEach(function (r) {
        var H = Math.max(r.H, 150 * m1 * r.kh), w = PX.rong * m1;
        r.op.value = fade;
        r.beam.scale.set(w, w, H); r.beam.visible = true;
        var f = anim ? ((now * 0.19 + r.ph) % 1) : 0.5;
        r.uF.value = f;
        var aw = PX.mui * m1, ah = PX.cao_mui * m1;
        r.arrow.scale.set(aw, aw, ah); r.arrow.position.set(r.pos[0], r.pos[1], f * (H - ah) + 0.2);
        r.halo.scale.set(34 * m1, 34 * m1, 1);
        r.spark.material.uniforms.uPx.value = 4.2 * dprPx; r.uH.value = H; r.uW.value = w * 1.6;
        r.uPos.value.set(r.pos[0], r.pos[1], H); r.uLift.value = 5 * dprPx;
        r.label.material.uniforms.uSize.value.set(r.lw * dprPx * 0.5, r.lh * dprPx * 0.5);
      });
      try { veChung(renderer, gl, scene, camera, THREE.LinearSRGBColorSpace); }
      catch (e) { console.error('Tia ket noi loi khi ve', e); }
      if (anim && layerOn && !document.hidden && map.getZoom() >= 17.8 && !(window.__yeu && window.__yeu.dung_hoat_canh)) xinNhip(map);
    }
  };

  var api = {
    add: function (m) {
      if (added) return api; added = true; map = m;
      fetch(url).then(function (r) { return r.json(); }).then(function (d) {
        if (removed) return; data = d; build(); map.addLayer(layer, opts.beforeId); layerOn = true; map.triggerRepaint();
      }).catch(function (e) { console.error('Tia ket noi: khong nap duoc du lieu', e); });
      return api;
    },
    setVisible: function (b) { vis = !!b; if (map) map.triggerRepaint(); },
    setAnim: function (b) { anim = !!b; if (map) map.triggerRepaint(); },
    remove: function () {
      removed = true; if (timer) { clearTimeout(timer); timer = 0; }
      if (map && layerOn && map.getLayer(ID)) map.removeLayer(ID);
      layerOn = false; disposables.forEach(function (d) { if (d.dispose) d.dispose(); }); disposables = []; rays = [];
    },
    info: function () { return data ? { tia: data.diem.length } : null; }
  };
  return api;
}

/* nhip ve chung cho moi hoat canh: mot bo hen gio duy nhat (30 lan/giay, may yeu 20) thay cho moi module tu dat setTimeout rieng */
function xinNhip(map) { var N = window.__nhip || (window.__nhip = { t: 0, last: 0 }); if (N.t) return; var Y = window.__yeu || {}, gap = (!map.isMoving() && map.getPixelRatio() > 1.2) ? 100 : (Y.yeu ? 50 : 33); /* dung yen ve net gap doi: hoat canh cham lai 10 lan/giay */ N.t = setTimeout(function () { N.t = 0; N.last = performance.now(); map.triggerRepaint(); }, Math.max(0, gap - (performance.now() - N.last))); }
