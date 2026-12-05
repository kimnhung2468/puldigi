/* Huong ban cong va nang theo tung can (04/12/2026).
   Doc (khong sua) du lieu cua phong dung toa nha: data/mat-ngoai.json (ban cong tung can), data/khoi-toa.json (khoi hai thap + canh noi).
   Khoi doi hinh dang thi chi can tai lai trang, moi thu tinh lai tu hai file do.

   1. Huong ban cong: moi can co mot canh mat ngoai co doan "logia" (ban cong). Phap tuyen huong ra ngoai cua canh do, doi ra 8 huong la huong ban cong.
   2. Nang: tia tu ban cong toi mat troi (SunCalc trong mat-troi.js). Can duoc nang khi mat troi cao hon 2 do, nam o nua truoc cua mat ban cong,
      va tia khong cat khoi che nao (thap kia, canh noi, khoi de) o do cao nho hon chieu cao khoi.
      CHUA tinh nha xung quanh, may, mai che ban cong va lan can. Chieu cao khoi lay theo tang 25 (hai thap, canh noi) va tang 5 (khoi de).
   3. Tinh san theo luoi gio (moi 15 phut tu 5h den 19h) cho tung ngay duoc chon, chi tinh mot lan roi tra cuu, nen keo thanh gio hay bam Play khong tinh lai.
   4. Lop lam mo: dai mong ngoai mat tien cua cac can khong co nang (fill-extrusion cua ban do, ve tren khoi toa nha). */
export var HUONG8 = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
export var T0 = 5, DT = 0.25, NT = 57;     // luoi gio: 5:00 den 19:00
export var NGAY = [['homnay', 'Hôm nay'], ['xuan', '21/3'], ['he', '21/6'], ['dong', '21/12']];

function huong8(b) { return HUONG8[Math.round(((b % 360) + 360) % 360 / 45) % 8]; }
export function hh(g) { var h = Math.floor(g), m = Math.round((g - h) * 60); if (m === 60) { h++; m = 0; } return h + ':' + (m < 10 ? '0' : '') + m; }
function vnNow() { var d = new Date(Date.now() + 7 * 3600000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), gio: d.getUTCHours() + d.getUTCMinutes() / 60 }; }
export function ngayCua(key) { var n = vnNow(); return key === 'xuan' ? [n.y, 3, 21] : key === 'he' ? [n.y, 6, 21] : key === 'dong' ? [n.y, 12, 21] : [n.y, n.m, n.d]; }
export function tIdx(t) { return Math.max(0, Math.min(NT - 1, Math.round((t - T0) / DT))); }

/* o = { map, matNgoai, khoi, units (geojson 30 can), floors, rotDeg, GHIM, Sun, info: function () -> facade.info (lon0, lat0) } */
export function createCanNang(o) {
  var rot = (o.rotDeg || 0) * Math.PI / 180, cr = Math.cos(rot), sr = Math.sin(rot);
  function R(x, y) { return [x * cr - y * sr, x * sr + y * cr]; }          // toa do khoi -> toa do that (Dong, Bac)
  var mbF = o.floors.filter(function (f) { return f.mb; });                  // cac tang co mat bang can
  var fiOf = {}; mbF.forEach(function (f, k) { fiOf[f.i] = k; });
  var fl = function (ten) { return o.floors.filter(function (f) { return f.ten === ten; })[0]; };
  var zTow = (fl('25') || o.floors[o.floors.length - 1]).top, zDe = (fl('5') || { top: 20 }).top;

  // ---- ban cong tung can ----
  var maList = o.units.features.map(function (u) { return u.properties.ma; });
  var info = {};     // ma -> { bearing, huong, rong, pts: [{x, y, nx, ny}] }  (toa do that, met, goc = tam hai thap)
  (function () {
    var by = {};
    (o.matNgoai.vong || []).forEach(function (v) {
      var p = v.p, n = p.length, ar = 0, i;
      for (i = 0; i < n; i++) ar += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1];
      var ccw = ar > 0;
      for (i = 0; i < n; i++) {
        var a = p[i], b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L;
        var nx = ccw ? ty : -ty, ny = ccw ? -tx : tx;
        (v.mat[i] || []).forEach(function (r) {
          if (r[2] !== 'logia' || r[1] - r[0] < 0.9) return;
          var mid = (r[0] + r[1]) / 2, ma = null, c = v.can[i] || [], k;
          for (k = 0; k < c.length; k++) if (mid >= c[k][0] - 0.15 && mid <= c[k][1] + 0.15) { ma = c[k][2]; break; }
          if (!ma) return;
          var ek = v.khu + ':' + i;
          (by[ma] = by[ma] || {})[ek] = by[ma][ek] || { w: 0, pts: [], nx: nx, ny: ny };
          var e = by[ma][ek]; e.w += r[1] - r[0];
          e.pts.push({ x: a[0] + tx * mid, y: a[1] + ty * mid, nx: nx, ny: ny });
        });
      }
    });
    Object.keys(by).forEach(function (ma) {
      var best = null; Object.keys(by[ma]).forEach(function (k) { if (!best || by[ma][k].w > best.w) best = by[ma][k]; });
      var nr = R(best.nx, best.ny), b = Math.atan2(nr[0], nr[1]) * 180 / Math.PI;
      info[ma] = { bearing: (b + 360) % 360, huong: huong8(b), rong: best.w, pts: best.pts.map(function (q) { var c = R(q.x, q.y), nn = R(q.nx, q.ny); return { x: c[0], y: c[1], nx: nn[0], ny: nn[1] }; }) };
    });
  })();

  // ---- khoi che nang: canh cua cac khoi, dang phang de tinh nhanh ----
  var edges = [];     // [x1, y1, x2, y2, cao]
  [['vong_de', zDe], ['vong_A', zTow], ['vong_B', zTow], ['vong_canh', zTow]].forEach(function (c) {
    var r = o.khoi[c[0]]; if (!r) return;
    for (var i = 0; i < r.length; i++) { var a = R(r[i][0], r[i][1]), b = R(r[(i + 1) % r.length][0], r[(i + 1) % r.length][1]); edges.push([a[0], a[1], b[0], b[1], c[1]]); }
  });
  var NEAR = 2.5, FAR = 260;      // bo qua mep khoi ngay sat ban cong (tuong cua chinh toa nha), chi xet den 260 m

  function bi_che(px, py, pz, hx, hy, tanAlt) {
    for (var k = 0; k < edges.length; k++) {
      var e = edges[k], ex = e[2] - e[0], ey = e[3] - e[1], den = hx * ey - hy * ex;
      if (Math.abs(den) < 1e-9) continue;
      var ax = e[0] - px, ay = e[1] - py, u = (ax * ey - ay * ex) / den, w = (ax * hy - ay * hx) / den;
      if (u > NEAR && u < FAR && w >= 0 && w <= 1 && pz + u * tanAlt < e[4]) return true;
    }
    return false;
  }

  // ---- tinh san theo ngay ----
  var cache = {}, sunCache = {};
  function mat_troi(key) {
    if (sunCache[key]) return sunCache[key];
    var d = ngayCua(key), arr = [];
    for (var t = 0; t < NT; t++) arr.push(o.Sun.viTri(o.Sun.ngayGio(d[0], d[1], d[2], T0 + t * DT), o.GHIM[1], o.GHIM[0]));
    return (sunCache[key] = arr);
  }
  function tinh(key) {
    if (cache[key]) return cache[key];
    var sun = mat_troi(key), NF = mbF.length, g = new Uint8Array(maList.length * NF * NT);
    maList.forEach(function (ma, ui) {
      var b = info[ma]; if (!b) return;
      for (var fi = 0; fi < NF; fi++) {
        var z = mbF[fi].base + 1.2;
        for (var t = 0; t < NT; t++) {
          var s = sun[t]; if (s.alt < 2) continue;
          var az = s.az * Math.PI / 180, hx = Math.sin(az), hy = Math.cos(az), tn = Math.tan(s.alt * Math.PI / 180), lit = false;
          for (var q = 0; q < b.pts.length && !lit; q++) {
            var pt = b.pts[q]; if (pt.nx * hx + pt.ny * hy < 0.05) continue;
            if (!bi_che(pt.x + pt.nx * 0.35, pt.y + pt.ny * 0.35, z, hx, hy, tn)) lit = true;
          }
          if (lit) g[(ui * NF + fi) * NT + t] = 1;
        }
      }
    });
    return (cache[key] = g);
  }
  var uiOf = {}; maList.forEach(function (m, i) { uiOf[m] = i; });
  function slice(key, ma, floorI) {
    var g = tinh(key), fi = fiOf[floorI]; if (fi === undefined || uiOf[ma] === undefined) return null;
    var off = (uiOf[ma] * mbF.length + fi) * NT; return g.subarray(off, off + NT);
  }

  var api = {
    maList: maList, mbF: mbF,
    ban_cong: function (ma) { return info[ma] || null; },
    huong: function (ma) { return info[ma] ? info[ma].huong : null; },
    /* gio nang cua mot can o mot tang: { khoang: [[t0, t1], ...] (gio thap phan), gio: tong so gio } hoac null neu khong co du lieu ban cong */
    nang: function (key, ma, floorI) {
      var s = slice(key, ma, floorI); if (!s) return null;
      var kh = [], st = -1, tong = 0;
      for (var t = 0; t < NT; t++) {
        if (s[t]) { tong++; if (st < 0) st = t; }
        if ((!s[t] || t === NT - 1) && st >= 0) { kh.push([T0 + st * DT, T0 + (s[t] ? t + 1 : t) * DT]); st = -1; }
      }
      return { khoang: kh, gio: tong * DT };
    },
    dangNang: function (key, ma, floorI, t) { var s = slice(key, ma, floorI); return s ? !!s[tIdx(t)] : false; },
    /* dem theo thoi diem: tong so can co du lieu ban cong, so can dang co nang, chia theo 8 huong */
    dem: function (key, t) {
      var g = tinh(key), ti = tIdx(t), NF = mbF.length, r = { tong: 0, nang: 0, huong: {} };
      HUONG8.forEach(function (h) { r.huong[h] = [0, 0]; });
      maList.forEach(function (ma, ui) {
        var b = info[ma]; if (!b) return;
        for (var fi = 0; fi < NF; fi++) {
          r.tong++; r.huong[b.huong][1]++;
          if (g[(ui * NF + fi) * NT + ti]) { r.nang++; r.huong[b.huong][0]++; }
        }
      });
      return r;
    },
    matTroi: function (key, t) { return mat_troi(key)[tIdx(t)]; },
    soCanKhongCoBanCong: function () { return maList.filter(function (m) { return !info[m]; }); }
  };

  // ---- lop lam mo can khong co nang (ve tren ban do) ----
  var dim = (function () {
    var map = o.map, on = false, strips = null, key = 'homnay', t = 12, SRC = 'can-mo';
    function build() {
      var inf = o.info && o.info(); if (strips || !inf) return;
      var kx = 111320 * Math.cos(inf.lat0 * Math.PI / 180), ky = 111320;
      strips = {};      // 'ma|fi' -> [ring lon/lat ...]
      (o.matNgoai.vong || []).forEach(function (v) {
        var p = v.p, n = p.length, ar = 0, i;
        for (i = 0; i < n; i++) ar += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1];
        var ccw = ar > 0;
        for (i = 0; i < n; i++) {
          var a = p[i], b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L, nx = ccw ? ty : -ty, ny = ccw ? -tx : tx;
          (v.can[i] || []).forEach(function (r) {
            if (r[2] === undefined || r[1] - r[0] < 0.3) return;
            var q = [[r[0], 0.06], [r[1], 0.06], [r[1], 0.3], [r[0], 0.3]].map(function (z) {
              var c = R(a[0] + tx * z[0] + nx * z[1], a[1] + ty * z[0] + ny * z[1]); return [inf.lon0 + c[0] / kx, inf.lat0 + c[1] / ky];
            });
            q.push(q[0]); (strips[r[2]] = strips[r[2]] || []).push(q);
          });
        }
      });
    }
    function ensure() {
      if (map.getSource(SRC)) return;
      map.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: SRC, type: 'fill-extrusion', source: SRC, paint: { 'fill-extrusion-color': '#101b33', 'fill-extrusion-opacity': 0.58, 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-vertical-gradient': false } });
    }
    function ve() {
      if (!on) { if (map.getSource(SRC)) map.getSource(SRC).setData({ type: 'FeatureCollection', features: [] }); return; }
      build(); if (!strips) return; ensure();
      var g = tinh(key), ti = tIdx(t), NF = mbF.length, feats = [];
      maList.forEach(function (ma, ui) {
        var polys = strips[ma]; if (!polys || !info[ma]) return;
        for (var fi = 0; fi < NF; fi++) {
          if (g[(ui * NF + fi) * NT + ti]) continue;
          feats.push({ type: 'Feature', properties: { base: mbF[fi].base + 0.05, top: mbF[fi].top - 0.05 }, geometry: { type: 'MultiPolygon', coordinates: polys.map(function (q) { return [q]; }) } });
        }
      });
      map.getSource(SRC).setData({ type: 'FeatureCollection', features: feats });
    }
    return {
      set: function (v, k, tt) { on = v; key = k; t = tt; ve(); },
      cap_nhat: function (k, tt) { if (!on) return; if (k === key && tIdx(tt) === tIdx(t)) return; key = k; t = tt; ve(); },
      bat: function () { return on; }
    };
  })();
  api.mo = dim;
  return api;
}
