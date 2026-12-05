/* Happy One Elite - bản đồ 3D (đợt 2). HTML + JS thuần, MapLibre GL JS 4.7.1 (bản dựng sẵn trong vendor/).
   Số liệu: data/can-tang-dien-hinh.geojson (căn), data/vien-thap.geojson (viền tháp), data/tang.json (chiều cao tầng, SỐ ƯỚC TÍNH). */
import { createKhoi } from './khoi-toa.js';
import { createNoiThat } from './noi-that.js';
import { createCan3D } from './can-3d.js';
import { createTangAnh } from './tang-1.js';
import { taoCanhQuan } from './canh-quan.js';
import { taoDuongXe } from './duong-xe.js';
import * as Sun from './mat-troi.js';
import { initTabs } from './tabs.js';
import { createXemCan, labelPoint } from './xem-can.js';
import { initQuanh } from './quanh.js';
import { initDieuHuong } from './dieu-huong.js';
import { maCan, phanTichMa, GHI_CHU_MA } from './ma-can.js';
import { createCanNang, hh as gioHH } from './can-nang.js';
import { initSoSanh, saoChepLink, toast } from './so-sanh.js';

(function () {
  'use strict';
  var GHIM = [106.73996577608058, 10.858274582755953];
  var TOWER = { A: 'Sonic', B: 'Lumic' };
  var PASTEL = { '1BR': '#f6e2a0', '1BR+': '#f5c6a0', '2BR': '#b9d8ee', '2BR+': '#c3c8ea' };
  var COLORS = { '1BR': '#f4d35e', '1BR+': '#ee964b', '2BR': '#7bafd4', '2BR+': '#3d5a99' };
  var NHOM = {
    'thuong-mai': 'Thương mại dịch vụ, sinh hoạt cộng đồng',
    'thuong-mai-officetel': 'Thương mại và officetel',
    'officetel': 'Officetel',
    'can-ho': 'Căn hộ',
    'vuon': 'Vườn treo kiêm tầng lánh nạn',
    'space-villa': 'Căn Space Villa',
    'tien-ich': 'Tiện ích mái, hồ bơi đáy kính'
  };
  var KEYS = { '1': 'Sảnh', '12A': 'Vườn', '26': 'Hồ bơi' };
  var $ = function (id) { return document.getElementById(id); };
  var SLAB = 0.3;

  function getJSON(u) { return fetch(u).then(function (r) { return r.json(); }); }

  Promise.all([getJSON('data/tang.json'), getJSON('data/can-tang-dien-hinh.geojson'), getJSON('data/vien-thap.geojson'), getJSON('data/mat-tien.json'), getJSON('data/khoi-toa.json'), getJSON('data/vi-tri.json'), getJSON('data/noi-that.json').catch(function () { return null; }), getJSON('data/anh-noi-that.json').catch(function () { return null; }), getJSON('data/mat-ngoai.json').catch(function () { return null; }), getJSON('data/mau-can.json').catch(function () { return null; }), getJSON('data/tang-de.json').catch(function () { return null; })]).then(start).catch(function (e) {
    console.error(e); $('hero').querySelector('.hero-load').textContent = 'Không tải được dữ liệu';
  });

  function start(res) {
    var hashDau = location.hash;     // link toi can (#can=A-19.14): doc ngay luc vao trang
    var cfg = res[0], units = res[1], vien = res[2], matTien = res[3], viTri = res[5];

    // ---- bảng tầng: cao độ đáy, nắp ----
    var floors = [], z = 0;
    cfg.tang.forEach(function (t, i) {
      floors.push({ i: i, ten: t.ten, base: z, top: z + t.cao, nhom: t.nhom, mb: !!t.mat_bang });
      z += t.cao;
    });
    var roofTop = z + cfg.mai;
    var Z26 = (floors.filter(function (f) { return f.ten === '26'; })[0] || { base: z }).base, mai26 = false;   // san mai tien ich tang 26 (CDT): luon hien tren mai, an khi cat thap hon

    // ---- đối tượng 3D của tháp: mỗi tầng 2 khối (sàn navy mỏng + thân trắng) ----
    var feats = [], idOf = {}, nid = 1;
    function addFloor(th, ring, name, base, top, tag) {
      var key = th + '-' + name; idOf[key] = [];
      [['san', base, Math.min(base + SLAB, top)], ['than', Math.min(base + SLAB, top), top]].forEach(function (k) {
        var id = nid++; idOf[key].push(id);
        feats.push({ type: 'Feature', id: id, properties: { th: th, ten: name, kind: k[0], base: k[1], top: k[2], key: key, tag: tag }, geometry: { type: 'Polygon', coordinates: [ring] } });
      });
    }
    vien.features.forEach(function (f) {
      var th = f.properties.th, ring = f.geometry.coordinates[0];
      floors.forEach(function (fl) { addFloor(th, ring, fl.ten, fl.base, fl.top, fl.nhom); });
      addFloor(th, ring, 'Mái', z, roofTop, 'mai');
    });

    var tangFC = { type: 'FeatureCollection', features: feats };

    // ---- bản đồ ----
    var coarse = window.matchMedia('(pointer: coarse)').matches;
    var gpuYeu = (function () {   // card tich hop / di dong: Intel UHD, HD, Iris, Mali, Adreno, PowerVR
      try { var c = document.createElement('canvas'), g = c.getContext('webgl'), e = g && g.getExtension('WEBGL_debug_renderer_info'), n = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; return /Intel|Mali|Adreno|PowerVR|Apple GPU|SwiftShader|Microsoft Basic/i.test(n) && !/Arc|Iris Xe Max/i.test(n); } catch (er) { return false; }
    })();
    window.__yeu = { yeu: false, dung_hoat_canh: false, bo_chi_tiet: false };
    var weak = coarse || gpuYeu || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    if (weak) window.__yeu.yeu = true;
    // prGoc: do phan giai khi dang keo / xoay; prNet: khi ban do dung yen thi ve gap doi roi thu nho (supersampling)
    var prGoc = Math.min(window.devicePixelRatio || 1, weak ? 1.25 : 2), prNet = Math.min(2, prGoc * 2);   // dung yen: ve gap doi roi thu nho, ca may yeu
    var map = new maplibregl.Map({
      container: 'map',
      style: 'https://tiles.openfreemap.org/styles/positron',
      center: [106.66, 10.78], zoom: 9.3, pitch: 0, bearing: 0, maxPitch: 75,
      cooperativeGestures: false, // trang la ban do toan man hinh, khong cuon trang nen mot ngon keo duoc ban do
      locale: {
        'CooperativeGesturesHandler.WindowsHelpText': 'Giữ Ctrl và cuộn để thu phóng bản đồ',
        'CooperativeGesturesHandler.MacHelpText': 'Giữ ⌘ và cuộn để thu phóng bản đồ',
        'CooperativeGesturesHandler.MobileHelpText': 'Dùng hai ngón tay để di chuyển bản đồ'
      },
      pixelRatio: prGoc,
      antialias: true,
      fadeDuration: 0,    // nhan/bieu tuong khong mo dan: neu co, maplibre tu ve lai lien tuc cung hoat canh va nhan doi so lan ve   // khu rang cua: mep toa nha, khung cua, lan can min hon; may yeu tat de giu muot
      attributionControl: { compact: true, customAttribution: '© OpenStreetMap contributors' }
    });
    /* Net gap doi khi dung yen: dang keo, xoay, bay camera thi ve o do phan giai thuong cho muot; dung khoang nua giay
       thi ve lai o do phan giai gap doi roi trinh duyet thu nho vua man hinh, mep nha, khung cua, lan can, chu deu min.
       Gioi han khoang 8,3 trieu diem anh (bang man 4K) de khong qua tai card do hoa. May yeu va dien thoai: tat. */
    (function () {
      if (prNet <= prGoc + 0.01) return;
      var hen = 0, dangDoi = false;
      function datPR(v) {
        var c = map.getCanvas(), dt = Math.max(1, c.clientWidth * c.clientHeight);
        if (v * v * dt > 8.3e6) v = Math.max(prGoc, Math.sqrt(8.3e6 / dt));
        if (Math.abs(map.getPixelRatio() - v) < 0.01) return;
        dangDoi = true;               // map.resize() tu ban movestart/moveend: bo qua de khong lap vong
        try { map.setPixelRatio(v); } finally { dangDoi = false; }
      }
      map.on('movestart', function () { if (dangDoi) return; clearTimeout(hen); datPR(prGoc); });
      function doiNet() { if (map.isMoving()) return; if (!window.__phanPhuXong) { hen = setTimeout(doiNet, 900); return; } datPR(prNet); }   /* 05/12: doi lon sau khi phan phu nap xong (doi do phan giai luc mo trang don them tai len card do hoa) */
      map.on('moveend', function () {
        if (dangDoi) return; clearTimeout(hen);
        hen = setTimeout(doiNet, 450);
      });
    })();
    window.__map = map;
    /* do fps: ?fps=1 hien o goc man hinh; tu nhan may yeu: khi dang keo/xoay ma fps < 30 lien tuc thi ha do phan giai ve 0,75, bot hoat canh */
    (function () {
      var hien = /[?&]fps=1/.test(location.search), box = null, dem = 0, t1 = performance.now(), tLast = 0, gap = 0, thap = 0, buoc = 0, fpsNow = 0, tamGiac = 0;
      if (hien) { box = document.createElement('div'); box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;background:rgba(0,0,0,.72);color:#9f9;font:12px/1.4 monospace;padding:4px 8px;border-radius:4px;pointer-events:none'; document.body.appendChild(box); }
      map.on('render', function () { var n = performance.now(); if (tLast) gap = Math.max(gap, n - tLast); tLast = n; dem++; });
      function nhip() {
        var n = performance.now(), dt = (n - t1) / 1000; t1 = n;
        if (!document.hidden && dt > 0.5 && dt < 2) {
          fpsNow = dem / dt; var dong = map.isMoving(), nghi = gap > 400 && !dong;   // khung bi han thi gap lon: khong tin
          if (dong && gap < 400) { thap = fpsNow < 30 ? thap + 1 : 0; if (thap >= 3 && buoc < 2) { buoc++; thap = 0; window.__yeu.yeu = true; if (buoc === 1) window.__yeu.dung_hoat_canh = true; else window.__yeu.bo_chi_tiet = true; /* khong ha do phan giai (gay soc): tat hoat canh truoc, roi bo chi tiet */ map.triggerRepaint(); } }
        }
        dem = 0; gap = 0;
        if (box) { var r = window.__triKhoi || 0; box.textContent = Math.round(fpsNow) + ' fps | ' + r + ' tam giac khoi | pr ' + map.getPixelRatio().toFixed(2) + (window.__yeu.yeu ? ' | may yeu' : '') + (document.hidden ? ' | AN' : ''); }
        setTimeout(nhip, 1000);
      }
      setTimeout(nhip, 1000);
    })();

    var noiThat = null, NT_H = 2.55, canhQuan = null, duongXe = null, tangAnh = {};
    var dieuHuong = null, facade = null, sel = null, hoverKey = null, selUnit = null, userTouched = false, t0 = performance.now();

    var CN = createCanNang({ map: map, matNgoai: res[8] || { vong: [] }, khoi: res[4], units: units, floors: floors, rotDeg: viTri.xoay_bac_deg - res[4].xoay_bac_deg, GHIM: GHIM, Sun: Sun, info: function () { return facade ? facade.info : null; } });
    window.__cn = CN;
    var maDD = function (ma) { return sel !== null ? maCan(ma, floors[sel].ten) : ma; };       // ma day du theo tang dang boc
    var huongCan = function (p) { return CN.huong(p.ma) || p.huong || ''; };

    map.on('load', function () {
      map.addSource('tang', { type: 'geojson', data: tangFC });
      map.addSource('can', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'tang', type: 'fill-extrusion', source: 'tang',
        paint: {
          'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'top'],
          'fill-extrusion-color': ['case', ['boolean', ['feature-state', 'hover'], false], '#f1d680',
            ['==', ['get', 'kind'], 'san'], '#0f2a52', '#ffffff'],
          'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true
        }
      });
      map.addLayer({
        id: 'can', type: 'fill-extrusion', source: 'can',
        paint: {
          'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'top'],
          'fill-extrusion-color': ['case',
            ['boolean', ['feature-state', 'sel'], false], '#8e1b2e',
            ['any', ['boolean', ['feature-state', 'hot'], false], ['boolean', ['feature-state', 'tint'], false]],
              ['match', ['get', 'loai'], '1BR', PASTEL['1BR'], '1BR+', PASTEL['1BR+'], '2BR', PASTEL['2BR'], '2BR+', PASTEL['2BR+'], '#cccccc'],
            ['boolean', ['feature-state', 'hover'], false], '#ffffff',
            ['==', ['get', 'kind'], 'san'], '#dfe3ea',
            '#e9ebef'],
          'fill-extrusion-opacity': 1
        }
      });
      map.addSource('truc', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'truc', type: 'fill-extrusion', source: 'truc', paint: { 'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-color': '#f3c623', 'fill-extrusion-opacity': 0.5 } });
      map.addSource('dem-the-gioi', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-179, -84], [179, -84], [179, 84], [-179, 84], [-179, -84]]] } } });
      map.addLayer({ id: 'dem-tint', type: 'fill', source: 'dem-the-gioi', paint: { 'fill-color': '#0b1a3a', 'fill-opacity': 0, 'fill-antialias': false } }, 'tang');
      // Mat bang tang 1 trai xuong mat dat (anh cat theo ranh, ngoai ranh trong suot).
      // DOI ANH O DAY: thay file img/mat-bang-tang-1-trai.png (anh hien tai cat tu mat bang cua dai ly khac, chi dung thu tren may),
      // 4 goc nam trong data/mat-bang-trai.json, sinh boi cong-cu/dat-ranh-tien-ich.py.
      Promise.all([getJSON('data/ranh-dat.geojson'), getJSON('data/mat-bang-trai.json')]).then(function (res) {
        var r = res[0], tr = res[1];
        map.addSource('ranh', { type: 'geojson', data: r });
        map.addSource('mat-bang-trai', { type: 'image', url: tr.anh, coordinates: tr.goc });
        map.addLayer({ id: 'mat-bang-trai', type: 'raster', source: 'mat-bang-trai', minzoom: tr.zoom_tu || 15,
          paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], tr.zoom_tu || 15, 0, (tr.zoom_tu || 15) + 0.8, 1], 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, 'dem-tint');
        map.addLayer({ id: 'ranh-fill', type: 'fill', source: 'ranh', paint: { 'fill-color': '#8e1b2e', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14.9, 0.06, 15.8, 0] } }, 'dem-tint');
        map.addLayer({ id: 'ranh-line', type: 'line', source: 'ranh', layout: { 'line-join': 'round' }, paint: { 'line-color': '#8e1b2e', 'line-width': 1.4, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 15.5, 0.7, 16.6, 0.3, 17.4, 0], 'line-blur': ['interpolate', ['linear'], ['zoom'], 15.5, 0, 17.4, 5] } }, 'dem-tint');
      }).catch(function (e) { console.warn('Khong tai duoc ranh dat', e); });
      try {
        facade = createKhoi({ map: map, maplibregl: maplibregl, vien: vien, floors: floors, roofTop: roofTop, cfg: matTien, khoi: res[4], xoayBacDeg: viTri.xoay_bac_deg, matDung: res[6] ? res[6].mat_dung : null, bongCo: weak ? 1024 : 2048, matNgoai: res[8], canDH: res[1], tangDe: res[10],
          onFail: function () { facade = null; map.setPaintProperty('tang', 'fill-extrusion-opacity', 1); setTimeout(function () { if (map.getLayer('mat-tien')) map.removeLayer('mat-tien'); }, 0); } });
        facade.add();
        map.setPaintProperty('tang', 'fill-extrusion-opacity', 0); // khoi trang chi con de bat chuot, mat tien do shader ve
        var setSun0 = facade.setSun;                                  // ban dem: lam toi ca mat cat noi that
        facade.setSun = function (az, alt) { var n = setSun0(az, alt); if (noiThat) noiThat.setNight(n); for (var k in tangAnh) tangAnh[k].setNight(n); return n; };
      } catch (e) { console.error('Mat tien 3D loi, dung khoi trang', e); facade = null; }
      /* phan phu (canh quan, duong xe, tang 3D) nap sau khi toa da hien va ban do dung yen */
      var phanPhu = [], phanPhuXong = false;
      function chayPhanPhu() { if (phanPhuXong) return; phanPhuXong = true; var i = 0; (function buoc() { if (i >= phanPhu.length) { window.__phanPhuXong = true; return; } try { phanPhu[i++](); } catch (e) { console.error('Phan phu loi', e); } setTimeout(buoc, 160); })(); }   /* 05/12: moi viec mot luot cach 160 ms (truoc: chay lien mot cuc, giat 1-2 giay tren may yeu) */
      map.once('idle', function () { setTimeout(function () { if (map.isMoving()) map.once('moveend', function () { setTimeout(chayPhanPhu, 600); }); else chayPhanPhu(); }, 1500); });
      setTimeout(chayPhanPhu, 9000);
      phanPhu.push(function () {   // tien ich tang 1: cong vien, ho nuoc, ho boi, san choi (canh-quan.js), nam tren khoi thap
        try { canhQuan = taoCanhQuan({ maplibregl: maplibregl, url: 'data/canh-quan.json' }); canhQuan.add(map); window.__cq = canhQuan; }
        catch (e) { console.error('Canh quan loi', e); canhQuan = null; }
      });
      if (facade && res[6]) {
        try {   // mat cat nha bup be: tuong, do dac, san theo dung mat bang tang dien hinh
          // co data/mau-can.json: mat cat dung theo tung can (tuong thang truc, san go, do vat khoi); khong co thi dung mat cat cu
          if (res[9] && res[9].can) { noiThat = createCan3D({ map: map, maplibregl: maplibregl, data: res[9], lon0: facade.info.lon0, lat0: facade.info.lat0 }); NT_H = res[9].cao_tuong || NT_H; getJSON('data/layout-loai-can.json').then(function (L) { if (L && L.cao_tuong) NT_H = L.cao_tuong; }).catch(function () {}); }   /* nhan ma can ha theo chieu cao tuong ruot can moi (1,2 m), khong theo 2,2 m cua mau-can.json */
          else { noiThat = createNoiThat({ map: map, maplibregl: maplibregl, data: res[6], lon0: facade.info.lon0, lat0: facade.info.lat0, rotDeg: viTri.xoay_bac_deg - res[4].xoay_bac_deg }); NT_H = res[6].cao_tuong || NT_H; }
          phanPhu.unshift(function () { if (noiThat) noiThat.add(); });   /* them lop luc ranh; boc tang som hon thi noiThat.show tu them */
        } catch (e) { console.error('Noi that 3D loi, dung mat cat phang', e); noiThat = null; }
      }
      try { map.setLight({ anchor: 'viewport', position: [1.4, 210, 50], intensity: 0.5, color: '#ffffff' }); } catch (e) {}
      overlay = createXemCan({ map: map, maplibregl: maplibregl, labBox: $('xc-labels'), towerBox: (function () { var b = document.createElement('div'); b.className = 'xc-labels tw-box'; document.body.appendChild(b); return b; })(), svg: $('xc-svg'), dot: $('xc-dot'), anchor: function () { return cardAnchor(); } });
      overlay.setTowers(vien.features.map(function (f) { return { th: f.properties.th, text: 'Tháp ' + TOWER[f.properties.th] + ' (' + f.properties.th + ')', ll: towerCen[f.properties.th], alt: roofTop + 2 }; }).concat([{ th: '*', text: 'Happy One Elite', ll: GHIM, alt: roofTop * 0.5 }]));
      bindEvents(); crumb(); renderList();
      phanPhu.push(function () { try { initQuanh({ map: map, maplibregl: maplibregl, GHIM: GHIM }); } catch (e) { console.error('Lop quanh loi', e); } });
      try { dieuHuong = initDieuHuong({ map: map, maplibregl: maplibregl, GHIM: GHIM }); } catch (e) { console.error('Dieu huong loi', e); }
      phanPhu.push(function () { getJSON('data/duong-noi-bo.json').then(function (d) {   // duong noi bo truoc du an: vach son + xe chay cham
        duongXe = taoDuongXe({ map: map, maplibregl: maplibregl, GHIM: GHIM, duong: d.duong, soXe: 8, beforeId: 'tang' }); window.__dx = duongXe;
      }).catch(function (e) { console.error('Duong noi bo loi', e); }); });
      [['26', 'data/tang-26-3d.json', 'tang-26-3d', 0], ['12A', 'data/tang-12a-3d.json', 'tang-12a-3d', 4000], ['1', 'data/tang-1-3d.json', 'tang-1-3d', 5500]].forEach(function (t) { phanPhu.push(function () { setTimeout(function () {   /* 26 hien tren mai nen nap truoc; 12A va tang 1 chi can khi mo Tien ich, nap tre 4-5,5 giay de khong chong len luc moi mo */
        getJSON(t[1]).then(function (d) {   // tang dung 3D theo anh mat bang (hien khi xem tien ich tang 1, 12A)
          try { var m = createTangAnh({ map: map, maplibregl: maplibregl, data: d, id: t[2] }); m.add(); tangAnh[t[0]] = m; if (t[0] === '26') { mai26 = true; m.show(Z26); } } catch (e) { console.error('Tang ' + t[0] + ' 3D loi', e); }
        }).catch(function (e) { console.error('Khong tai duoc ' + t[1], e); });
      }, t[3]); }); });
      var wait = Math.max(0, 1100 - (performance.now() - t0));
      setTimeout(function () {
        $('hero').classList.add('off');
        var coLink = /^#can=/.test(hashDau);
        if (coLink) { userTouched = true; setTimeout(function () { moTuHash(hashDau); }, 700); } else setTimeout(fly, 500);
        if (!coLink && !stepsStored()) setTimeout(function () { stepsShow(true); }, 1400);
      }, wait);
    });

    // ---- xem tang 1 (tien ich noi khu): an khoi thap va san cat, hien tang 1 dung theo mat bang ----
    // ten = '1': an het khoi thap va mat cat, chi con tang 1 dung theo mat bang (mat bang trai duoi dat lam san)
    // ten = '12A' | '26': giu toa cat toi tang do, an san xam va noi that dien hinh, trai mat bang CDT (kem tuong, cay, lan can) o cao do z
    // ten = null: tra lai binh thuong
    function xemTang(ten, z) {
      var an = ten === '1' ? ['khoi-toa', 'noi-that', 'tang', 'can', 'truc'] : (ten ? ['noi-that', 'can', 'truc'] : []);
      if (ten === '1') selectTower(null, { noFly: true });
      ['khoi-toa', 'noi-that', 'tang', 'can', 'truc'].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', an.indexOf(id) >= 0 ? 'none' : 'visible'); });
      document.body.classList.toggle('tang1-on', ten === '1');
      for (var k in tangAnh) { if (k === ten) tangAnh[k].show(z || 0); else if (k === '26' && !ten) tangAnh[k].show(Z26); else tangAnh[k].hide(); }
      return !!(ten && tangAnh[ten]);
    }

    // ---- bay vào dự án, lượn quanh ----
    window.__userTouch = function () { userTouched = true; };
    function fly() {
      if (userTouched) return;
      map.flyTo({ center: GHIM, zoom: window.innerWidth < 720 ? 16.5 : 17.1, pitch: 62, bearing: -20, duration: 4200, essential: true });
      map.once('moveend', function () {
        if (userTouched) return;
        map.easeTo({ bearing: map.getBearing() + 50, duration: 6000, easing: function (t) { return t; }, essential: true });
      });
    }
    $('tabs').addEventListener('click', function () { userTouched = true; }, true);
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {   /* 05/12: cham bat ky dau tren trang (danh sach, thuoc tang, nut) cung dung chuyen bay mo dau, tra quyen thao tac ngay */
      document.addEventListener(ev, function (e) { if (userTouched) return; if (e.target && e.target.closest && e.target.closest('#hero')) return; userTouched = true; try { map.stop(); } catch (er) {} }, { passive: true, capture: true });
    });
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(function (ev) {
      $('map').addEventListener(ev, function () { if (userTouched) return; userTouched = true; map.stop(); }, { passive: true });
    });

    // ---- trạng thái luồng xem căn ----
    var selTower = null, selUid = null, filterLoai = null, towerHoverTh = null, curList = [], overlay = null, hoverUid = null;
    var narrowNow = function () { return window.innerWidth < 720; };
    var unitById = {}; units.features.forEach(function (u) { unitById[u.id] = u; u.ll = labelPoint(u.geometry.coordinates[0]); });
    var towerCen = {};
    vien.features.forEach(function (f) {
      var r = f.geometry.coordinates[0], n = r.length - 1, cx = 0, cy = 0; for (var i = 0; i < n; i++) { cx += r[i][0]; cy += r[i][1]; }
      towerCen[f.properties.th] = [cx / n, cy / n];
    });
    var tName = function (th) { return 'Tháp ' + TOWER[th] + ' (' + th + ')'; };
    var shortOf = function (ma) { return ma.slice(1); };
    var mbFloors = floors.filter(function (f) { return f.mb; });
    function towerUnits(th) { return units.features.filter(function (u) { return !th || u.properties.th === th; }); }
    function setCutAll(h, th) {
      if (!facade) return;
      facade.setCut(null); facade.setCut(null, 'A'); facade.setCut(null, 'B');
      if (h !== null) { if (th) facade.setCut(h, th); else facade.setCut(h); }
      if (mai26 && tangAnh['26']) { if (h === null || h >= Z26 + 0.5) tangAnh['26'].show(Z26); else tangAnh['26'].hide(); }
    }
    function padFor(floorOpen, h, zoom, pitch) {
      var p = narrowNow() ? { top: 120, bottom: floorOpen ? 330 : 40, left: 10, right: 70 } : { top: 70, bottom: 90, left: floorOpen ? 320 : 20, right: 110 };
      if (h) { // sàn cao h mét nhìn nghiêng sẽ nằm cao hơn điểm chạm đất, nên hạ điểm ngắm xuống cho sàn nằm giữa khung
        var mpp = 156543 * Math.cos(GHIM[1] * Math.PI / 180) / Math.pow(2, zoom), d = h * Math.sin(pitch * Math.PI / 180) / mpp;
        p.top += Math.round(Math.min(d, 220) * 2);
      }
      return p;
    }
    function camTower(th, floorOpen, h) {
      var c = th ? towerCen[th] : GHIM, z = narrowNow() ? (floorOpen ? 18 : 17.6) : (floorOpen ? 18.6 : 18), pt = floorOpen ? 52 : 58;
      map.flyTo({ center: c, zoom: z, pitch: pt, bearing: map.getBearing(), padding: padFor(floorOpen, h, z, pt), duration: 1300, essential: true });
    }

    // ---- rê chuột, bấm ----
    function facadeHover(ten, th) {
      if (!facade) return;
      var fl = ten ? floors.filter(function (x) { return x.ten === ten; })[0] : null;
      if (fl) facade.setHover(fl.base, fl.top, th); else facade.setHover(null);
    }
    function setHover(key) {
      if (key === hoverKey) return;
      facadeHover(key ? key.split('-')[1] : null, key ? key.split('-')[0] : undefined);
      if (hoverKey && idOf[hoverKey]) idOf[hoverKey].forEach(function (id) { map.setFeatureState({ source: 'tang', id: id }, { hover: false }); });
      hoverKey = key;
      if (key && idOf[key]) idOf[key].forEach(function (id) { map.setFeatureState({ source: 'tang', id: id }, { hover: true }); });
    }
    function setTowerHover(th) {
      if (th === towerHoverTh) return;
      towerHoverTh = th;
      if (facade && facade.setTowerHover) facade.setTowerHover(th);
      else if (!facade) ['A', 'B'].forEach(function (t) { floors.forEach(function (fl) { (idOf[t + '-' + fl.ten] || []).forEach(function (id) { map.setFeatureState({ source: 'tang', id: id }, { hover: t === th }); }); }); });
    }
    var flCard = document.createElement('div'); flCard.className = 'fl-card'; flCard.hidden = true; document.body.appendChild(flCard);
    function floorCardShow(e, p) {
      var fl = floors.filter(function (x) { return x.ten === p.ten; })[0];
      var h = '<h4>' + (fl ? 'Tầng ' + fl.ten : 'Mái') + '</h4><p class="s">' + tName(p.th) + '</p>';
      if (!fl) { flCard.innerHTML = h; }
      else {
        var a = fl.i, b = fl.i; while (a > 0 && floors[a - 1].nhom === fl.nhom) a--; while (b < floors.length - 1 && floors[b + 1].nhom === fl.nhom) b++;
        if (b > a) h += '<p class="r2">Cùng mặt bằng: tầng ' + floors[a].ten + ' đến ' + floors[b].ten + '</p>';
        if (fl.mb) {
          var us = towerUnits(p.th), cnt = {}; us.forEach(function (u) { cnt[u.properties.loai] = (cnt[u.properties.loai] || 0) + 1; });
          h += '<p class="r2"><b>' + us.length + ' căn</b></p><div class="chips">';
          ['1BR', '1BR+', '2BR', '2BR+'].forEach(function (k) { if (cnt[k]) h += '<span><i style="background:' + PASTEL[k] + '"></i>' + k + ' ' + cnt[k] + '</span>'; });
          h += '</div><p class="go">Bấm để mở tầng</p>';
        } else h += '<p class="nomb">Chưa có mặt bằng căn</p><p class="go">Bấm để mở tầng</p>';
      }
      flCard.innerHTML = h; flCard.hidden = false;
      var x = e.originalEvent.clientX, y = e.originalEvent.clientY, w = 236 + 20, hh = flCard.offsetHeight + 20;
      flCard.style.left = Math.min(x, window.innerWidth - w) + 'px'; flCard.style.top = Math.min(y, window.innerHeight - hh) + 'px';
    }
    function tipText(p) {
      var g = p.ten === 'Mái' ? 'Mái' : 'Tầng ' + p.ten;
      return tName(p.th) + ' · ' + g;
    }
    /* can tren mat ngoai: tim khoi can o diem chuot, to can do tren mat ngoai (shader khoi-toa), the nho thong tin can */
    var trucCan = {}; if (res[9] && res[9].can) res[9].can.forEach(function (c) { trucCan[c.ma] = c.truc; });
    var cnHoverId = null;
    /* tim can o diem chuot: tia nhin (khoi-toa.tia) di tu camera vao, buoc 0,25 m, diem dau tien roi vao vien mot can
       o mot tang co mat bang (va chua bi cat) la can can tim. Thap che nhau, khe giua can deu tu dung. */
    var canLocal = null;
    function chuanBiCan() {
      if (canLocal || !facade) return;
      var kx = 111320 * Math.cos(facade.info.lat0 * Math.PI / 180), ky = 111320;
      canLocal = units.features.map(function (u) {
        var r = u.geometry.coordinates[0].map(function (p) { return [(p[0] - facade.info.lon0) * kx, (p[1] - facade.info.lat0) * ky]; });
        var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; r.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
        return { u: u, r: r, bb: [x0, x1, y0, y1] };
      });
    }
    function trongVong(x, y, r) { var c = false; for (var i = 0, j = r.length - 1; i < r.length; j = i++) { if ((r[i][1] > y) !== (r[j][1] > y) && x < r[j][0] + (y - r[j][1]) * (r[i][0] - r[j][0]) / (r[i][1] - r[j][1])) c = !c; } return c; }
    function canNgoaiAt(point) {
      if (!facade || !facade.tia) return null;
      chuanBiCan(); if (!canLocal) return null;
      var t = facade.tia(point.x, point.y); if (!t) return null;
      var a = t.a, b = t.b, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]); d = [d[0] / L, d[1] / L, d[2] / L];
      var mb = floors.filter(function (f) { return f.mb; }); if (!mb.length) return null;
      var zLo = mb[0].base, zHi = mb[mb.length - 1].top;
      // doan tia nam trong hop bao toa nha (x, y trong +-70 m, z trong khoang cac tang co mat bang)
      var t0 = 0, t1 = L;
      [[0, -75, 75], [1, -75, 75], [2, zLo, zHi]].forEach(function (k) {
        var i = k[0]; if (Math.abs(d[i]) < 1e-9) { if (a[i] < k[1] || a[i] > k[2]) t1 = -1; return; }
        var ta = (k[1] - a[i]) / d[i], tb = (k[2] - a[i]) / d[i]; if (ta > tb) { var tm = ta; ta = tb; tb = tm; }
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      });
      if (t1 <= t0) return null;
      var cut = sel !== null ? floors[sel] : null;
      for (var tt = t0; tt <= t1; tt += 0.25) {
        var x = a[0] + d[0] * tt, y = a[1] + d[1] * tt, z = a[2] + d[2] * tt;
        var fl = null; for (var k = 0; k < mb.length; k++) if (z >= mb[k].base && z < mb[k].top) { fl = mb[k]; break; }
        if (!fl) continue;
        for (var c = 0; c < canLocal.length; c++) {
          var cl = canLocal[c], bb = cl.bb; if (x < bb[0] || x > bb[1] || y < bb[2] || y > bb[3]) continue;
          if (!trongVong(x, y, cl.r)) continue;
          var p = cl.u.properties;
          if (cut && (!selTower || selTower === p.th) && fl.base >= cut.base - 0.001) break;   // tang bi cat bo: tia di tiep
          return { id: fl.i * 1000 + cl.u.id, properties: { uid: cl.u.id, th: p.th, ma: p.ma, loai: p.loai, dt: p.dt, fi: fl.i, ten: fl.ten, base: fl.base, top: fl.top } };
        }
      }
      return null;
    }
    function canNgoaiHover(f) {
      var id = f ? f.id : null; if (id === cnHoverId) return; cnHoverId = id;
      if (!facade || !facade.setUnitHover) return;
      if (!f) { facade.setUnitHover(null); return; }
      var u = unitById[f.properties.uid];
      facade.setUnitHover(u.geometry.coordinates[0], trucCan[u.properties.ma] || 0, f.properties.base, f.properties.top);
    }
    function canCardShow(e, p) {
      var h = '<h4>Căn ' + maCan(p.ma, p.ten) + '</h4><p class="s">Tầng ' + p.ten + ' · ' + tName(p.th) + '</p>';
      h += '<div class="chips"><span><i style="background:' + (PASTEL[p.loai] || '#ccc') + '"></i>' + p.loai + '</span><span>' + String(p.dt).replace('.', ',') + ' m²</span></div><p class="go">Bấm để xem căn</p>';
      flCard.innerHTML = h; flCard.hidden = false; $('hover-tip').hidden = true;
      var x = e.originalEvent.clientX, y = e.originalEvent.clientY, w = 236 + 20, hh = flCard.offsetHeight + 20;
      flCard.style.left = Math.min(x, window.innerWidth - w) + 'px'; flCard.style.top = Math.min(y, window.innerHeight - hh) + 'px';
    }
    function unitAt(point) { return map.queryRenderedFeatures(point, { layers: ['can'] }).filter(function (f) { return f.properties.kind === 'can'; })[0]; }
    function bindEvents() {
      map.on('mousemove', function (e) {
        var inView = document.body.dataset.tab === 'toa-nha';
        var cu = unitAt(e.point);
        if (hoverUnit && (!cu || cu.id !== hoverUnit)) { canState(hoverUnit, { hover: false }); hoverUnit = null; }
        if (cu) {
          if (cu.id !== hoverUnit) { hoverUnit = cu.id; canState(hoverUnit, { hover: true }); }
          setHover(null); setTowerHover(null); showTip(e, 'Căn ' + maDD(cu.properties.ma) + ' · ' + cu.properties.loai); map.getCanvas().style.cursor = 'pointer'; return;
        }
        var cn = canNgoaiAt(e.point);
        if (cn && !(inView && selTower !== cn.properties.th)) {
          setHover(null); setTowerHover(null); canNgoaiHover(cn); canCardShow(e, cn.properties);
          map.getCanvas().style.cursor = 'pointer'; return;
        }
        canNgoaiHover(null);
        var f = map.queryRenderedFeatures(e.point, { layers: ['tang'] })[0];
        if (!f) { setHover(null); setTowerHover(null); hideTip(); map.getCanvas().style.cursor = ''; return; }
        var th = f.properties.th;
        if (inView && selTower !== th) {
          setHover(null); setTowerHover(th);
          showTip(e, selTower ? 'Bấm để chuyển sang ' + tName(th) : tName(th) + ' · ' + floors.length + ' tầng · Bấm để chọn toà');
        } else { setTowerHover(null); setHover(f.properties.key); hideTip(); floorCardShow(e, f.properties); }
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseout', function () { setHover(null); setTowerHover(null); canNgoaiHover(null); hideTip(); });
      map.on('click', function (e) {
        var cu = unitAt(e.point);
        if (cu) { pickUnit(cu.properties.uid); return; }
        var cn = canNgoaiAt(e.point);
        if (cn && !(document.body.dataset.tab === 'toa-nha' && selTower !== cn.properties.th)) {
          var pc = cn.properties; canNgoaiHover(null); hideTip();
          if (selTower !== pc.th) selectTower(pc.th, { noFly: true });
          selectFloor(pc.fi); pickUnit(pc.uid); return;
        }
        var f = map.queryRenderedFeatures(e.point, { layers: ['tang'] })[0];
        if (!f) return;
        if (document.body.dataset.tab === 'toa-nha' && selTower !== f.properties.th) { setTowerHover(null); selectTower(f.properties.th); return; }
        if (f.properties.ten !== 'Mái') { var fl = floors.filter(function (x) { return x.ten === f.properties.ten; })[0]; if (fl) selectFloor(fl.i); }
        else selectFloor(floors.length - 1);
      });
    }
    var hoverUnit = null;
    function showTip(e, txt) {
      flCard.hidden = true;
      var t = $('hover-tip'); t.textContent = txt; t.hidden = false;
      t.style.left = e.originalEvent.clientX + 'px'; t.style.top = e.originalEvent.clientY + 'px';
    }
    function hideTip() { $('hover-tip').hidden = true; flCard.hidden = true; }

    // ---- chọn toà ----
    function selectTower(th, o) {
      o = o || {};
      clearFloor();
      selTower = th || null; mode = 'tang'; setTruc(null);
      document.body.classList.toggle('has-tower', !!selTower);
      setTowerHover(null);
      renderList(); crumb(); stepsUpdate();
      if (o.noFly) return;
      if (selTower) { camTower(selTower, false); note('Chọn một tầng ở thước bên phải'); }
      else { $('note').hidden = true; map.flyTo({ center: GHIM, zoom: narrowNow() ? 16.5 : 17.1, pitch: 62, bearing: -20, padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 1400, essential: true }); }
    }
    function clearFloor() {
      closeCard(); if (overlay) overlay.clear();
      sel = null; filterLoai = null;
      document.querySelectorAll('.r').forEach(function (r) { r.classList.remove('sel', 'under'); });
      $('btn-all').classList.add('on'); $('note').hidden = true;
      map.setFilter('tang', null); setCan([]); setCutAll(null); if (overlay) overlay.hideTower(null); if (noiThat) noiThat.hide();
    }

    // ---- bóc tầng ----
    function insetRing(ring, k) {
      var cx = 0, cy = 0, n = ring.length - 1;
      for (var i = 0; i < n; i++) { cx += ring[i][0]; cy += ring[i][1]; }
      cx /= n; cy /= n;
      return ring.map(function (p) { return [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]; });
    }
    function selectFloor(i, o) {
      o = o || {};
      if (o.both && selTower) { selTower = null; document.body.classList.remove('has-tower'); }
      if (i === null) {
        clearFloor(); renderList(); crumb(); stepsUpdate();
        if (selTower && !o.silent) { camTower(selTower, false); note('Chọn một tầng ở thước bên phải'); }
        return;
      }
      closeCard(); filterLoai = null;
      sel = i;
      var fl = floors[i], th = selTower;
      document.querySelectorAll('.r').forEach(function (r) { r.classList.toggle('sel', r.dataset.i === String(i)); r.classList.remove('under'); });
      $('btn-all').classList.remove('on'); $('note').hidden = true;
      map.setFilter('tang', th ? ['any', ['!=', ['get', 'th'], th], ['<=', ['get', 'top'], fl.base + 0.001]] : ['<=', ['get', 'top'], fl.base + 0.001]);
      setCutAll(fl.base + 0.001, th); overlay.hideTower(th || 'both');
      var cf = [], list = [];
      vien.features.forEach(function (f) {
        if (th && f.properties.th !== th) return;
        cf.push({ type: 'Feature', id: 9000 + (f.properties.th === 'A' ? 1 : 2), properties: { kind: 'san', base: fl.base, top: fl.base + SLAB }, geometry: f.geometry });
      });
      var nt = !!(noiThat && fl.mb);
      if (noiThat) { if (nt) noiThat.show(fl.base + SLAB, th, fl.ten); else noiThat.hide(); }
      if (fl.mb) {
        towerUnits(th).forEach(function (u) {
          // co noi that: khoi can chi con la tam mong duoi san de bat chuot, mau do lop noi that ve
          cf.push({ type: 'Feature', id: u.id, properties: { kind: 'can', uid: u.id, th: u.properties.th, ma: u.properties.ma, loai: u.properties.loai, base: fl.base + SLAB, top: fl.base + SLAB + (nt ? 0.02 : 1.2) },
            geometry: { type: 'Polygon', coordinates: [insetRing(u.geometry.coordinates[0], 0.95)] } });
          list.push({ uid: u.id, ll: u.ll, short: shortOf(u.properties.ma), loai: u.properties.loai });
        });
        if (!o.silent) note('Bấm vào một căn để xem thẻ căn');
      }
      curList = list;
      setCan(cf);
      overlay.show(list, fl.base + SLAB + (nt ? NT_H + 0.45 : 1.45));
      renderList(); crumb(); stepsUpdate();
      if (!o.silent) camTower(th, true, fl.base);
      else map.easeTo({ pitch: Math.min(map.getPitch(), 52), zoom: Math.max(map.getZoom(), narrowNow() ? 17.5 : 18.2), duration: 900 });
    }
    function setCan(arr) { selUid = null; map.removeFeatureState({ source: 'can' }); if (noiThat) noiThat.clearUnits(); map.getSource('can').setData({ type: 'FeatureCollection', features: arr }); }
    function canState(id, st) { map.setFeatureState({ source: 'can', id: id }, st); if (noiThat) noiThat.setUnit(id, st); }
    function note(t) { var n = $('note'); n.textContent = t; n.hidden = false; }

    // ---- khung trái: danh sách toà, theo tầng, theo trục căn ----
    var mode = 'tang', trucSel = null, hotUid = null;
    function trucKey(u) { return u.properties.ma.slice(1); }
    function trucOrder(a, b) { return (parseInt(trucKey(a), 10) - parseInt(trucKey(b), 10)) || trucKey(a).localeCompare(trucKey(b)); }
    function renderList() {
      var ds = $('ds');
      if (!selTower && sel === null) { ds.hidden = true; ds.innerHTML = ''; return; }
      var us = towerUnits(selTower).slice().sort(trucOrder), cnt = {};
      us.forEach(function (u) { cnt[u.properties.loai] = (cnt[u.properties.loai] || 0) + 1; });
      var h = '';
      if (selTower) h += '<button type="button" class="ds-back" id="ds-back">← Danh sách toà</button>';
      h += '<div class="ds-head"><div><p class="ds-sub">Happy One Elite</p><h3>' + (selTower ? tName(selTower) : 'Cả hai tháp') + '</h3></div><span class="ds-n">' + (selTower ? floors.length + ' tầng' : '') + '</span></div>';
      if (selTower) h += '<div class="ds-mode"><button type="button" data-m="tang" class="' + (mode === 'tang' ? 'on' : '') + '">Theo tầng</button><button type="button" data-m="truc" class="' + (mode === 'truc' ? 'on' : '') + '">Theo trục căn</button></div>';
      h += '<div class="ds-chips">';
      ['1BR', '1BR+', '2BR', '2BR+'].forEach(function (k) { if (cnt[k]) h += '<button type="button" data-l="' + k + '" class="' + (filterLoai === k ? 'on' : '') + '"><b style="background:' + PASTEL[k] + '"></b>' + k + ' <em>' + cnt[k] + '</em></button>'; });
      h += '</div><div class="ds-rows">';
      if (mode === 'truc' && selTower) {
        us.forEach(function (u) {
          var p = u.properties;
          h += '<button type="button" class="ds-row' + (trucSel === trucKey(u) ? ' on' : '') + (filterLoai && p.loai !== filterLoai ? ' dim' : '') + '" data-t="' + trucKey(u) + '"><b>' + trucKey(u) + '</b><span><i style="background:' + PASTEL[p.loai] + '"></i>' + p.loai + '</span><em>' + String(p.dt).replace('.', ',') + ' m²' + (huongCan(p) ? '<br>' + huongCan(p) : '') + '</em></button>';
        });
        h += '</div><p class="ds-foot">Bấm một trục để làm nổi cả cột căn qua các tầng có mặt bằng.</p>';
      } else if (sel === null) {
        floors.slice().reverse().forEach(function (f) {
          h += '<button type="button" class="ds-row fl' + (f.mb ? '' : ' nomb') + '" data-f="' + f.i + '"><b>' + f.ten + '</b><span>Tầng ' + f.ten + '</span><em>' + (f.mb ? us.length + ' căn' : 'chưa có mặt bằng') + '</em></button>';
        });
        h += '</div>';
      } else {
        var fl = floors[sel];
        h += '</div><div class="ds-sel"><h4>Tầng ' + fl.ten + '</h4>' + (selTower ? '<button type="button" class="btn-link" id="ds-allfl">‹ Tất cả tầng</button>' : '') + '</div><div class="ds-rows">';
        if (!fl.mb) h += '<p class="card-msg">' + (NHOM[fl.nhom] ? NHOM[fl.nhom] + '. ' : '') + 'Chưa có mặt bằng căn tầng này.</p>';
        else us.forEach(function (u) {
          var p = u.properties;
          h += '<button type="button" class="ds-row' + (selUid === u.id ? ' on' : '') + (filterLoai && p.loai !== filterLoai ? ' dim' : '') + '" data-u="' + u.id + '"><b data-t="' + trucKey(u) + '" title="Xem cả trục ' + trucKey(u) + '">' + p.ma + '</b><span><i style="background:' + PASTEL[p.loai] + '"></i>' + p.loai + '</span><em>' + String(p.dt).replace('.', ',') + ' m²' + (huongCan(p) ? '<br>' + huongCan(p) : '') + '</em></button>';
        });
        h += '</div>';
      }
      ds.innerHTML = h; ds.hidden = false;
      var q = function (s) { return ds.querySelectorAll(s); };
      if ($('ds-back')) $('ds-back').addEventListener('click', function () { selectTower(null); });
      if ($('ds-allfl')) $('ds-allfl').addEventListener('click', function () { selectFloor(null); });
      q('.ds-mode button').forEach(function (b) { b.addEventListener('click', function () { mode = b.dataset.m; if (mode === 'tang') setTruc(null); renderList(); }); });
      q('.ds-chips button').forEach(function (b) { b.addEventListener('click', function () { setFilterLoai(b.dataset.l); }); });
      q('.ds-row[data-f]').forEach(function (b) { b.addEventListener('click', function () { selectFloor(parseInt(b.dataset.f, 10)); }); });
      q('.ds-row[data-t]').forEach(function (b) { b.addEventListener('click', function () { setTruc(trucSel === b.dataset.t ? null : b.dataset.t); renderList(); }); });
      q('.ds-row[data-u]').forEach(function (b) {
        var id = parseInt(b.dataset.u, 10);
        b.addEventListener('click', function () { pickUnit(id); });
        b.addEventListener('mouseenter', function () { setHot(id); });
        b.addEventListener('mouseleave', function () { setHot(null); });
        var t = b.querySelector('b[data-t]');
        if (t) t.addEventListener('click', function (e) { e.stopPropagation(); mode = 'truc'; setTruc(t.dataset.t); renderList(); });
      });
    }
    function setHot(id) {
      if (hotUid !== null) canState(hotUid, { hot: false });
      hotUid = id; if (id !== null) canState(id, { hot: true });
    }
    function setFilterLoai(l) {
      filterLoai = filterLoai === l ? null : l;
      curList.forEach(function (it) { canState(it.uid, { tint: !!filterLoai && it.loai === filterLoai }); });
      overlay.setDim(filterLoai); renderList();
    }
    // làm nổi cả cột căn (một trục) qua các tầng có mặt bằng
    function setTruc(key) {
      trucSel = key;
      var feats = [];
      if (key && selTower) {
        var lo = mbFloors[0], hi = mbFloors[mbFloors.length - 1];
        towerUnits(selTower).filter(function (u) { return trucKey(u) === key; }).forEach(function (u) {
          feats.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [insetRing(u.geometry.coordinates[0], 0.95)] }, base: 0 });
          feats[feats.length - 1].properties = { base: lo.base, top: hi.top };
        });
      }
      if (map.getSource('truc')) map.getSource('truc').setData({ type: 'FeatureCollection', features: feats });
      if (key && selTower && sel === null) selectFloor(mbFloors[mbFloors.length - 1].i);
    }

    // ---- giờ nắng ban công, so sánh căn, link căn ----
    function vnSo(x) { return (Math.round(x * 10) / 10).toString().replace('.', ','); }
    function textNang(r, ngan) {
      if (!r) return '<span class="mute">Chưa có dữ liệu ban công</span>';
      if (!r.khoang.length) return 'Không có nắng chiếu tới ban công';
      var kh = r.khoang.map(function (a) { return gioHH(a[0]) + ' đến ' + gioHH(a[1]); }).join(', ');
      return ngan ? '<b>' + vnSo(r.gio) + ' giờ</b><small>' + kh + '</small>' : vnSo(r.gio) + ' giờ<br><small>' + kh + '</small>';
    }
    var unitByMa = {}; units.features.forEach(function (u) { unitByMa[u.properties.ma] = u; });
    var SS = initSoSanh({
      mota: function (it) {
        var u = unitByMa[it.ma], p = u.properties, f = floors.filter(function (x) { return x.ten === it.tang; })[0];
        return { maDayDu: maCan(it.ma, it.tang), thapTen: tName(p.th), tang: it.tang, loai: p.loai, dt: String(p.dt).replace('.', ',') + ' m²', huong: huongCan(p), nangHe: textNang(CN.nang('he', p.ma, f.i)), nangDong: textNang(CN.nang('dong', p.ma, f.i)) };
      },
      mo: function (it) { moCan(it.th, it.tang, it.ma); }
    });
    function itemHienTai() { var u = unitById[selUid]; if (!u || sel === null) return null; return { th: u.properties.th, tang: floors[sel].ten, ma: u.properties.ma }; }
    function capNhatNutCard() { var it = itemHienTai(); $('card-cmp').textContent = it && SS.co(it) ? '✓ Đã chọn so sánh' : 'So sánh'; $('card-cmp').classList.toggle('on', !!(it && SS.co(it))); }
    $('card-cmp').addEventListener('click', function () { var it = itemHienTai(); if (!it) return; SS.them(it); capNhatNutCard(); });
    $('card-link').addEventListener('click', function () { var it = itemHienTai(); if (it) saoChepLink(maCan(it.ma, it.tang)); });
    function xoaHash() { if (location.hash) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} } }
    function datHash(ma, tang) { try { history.replaceState(null, '', location.pathname + location.search + '#can=' + encodeURIComponent(maCan(ma, tang))); } catch (e) {} }
    function moCan(th, tang, ma) {
      var u = unitByMa[ma], f = floors.filter(function (x) { return x.ten === tang; })[0]; if (!u || !f || !f.mb) return false;
      var doiTab = document.body.dataset.tab !== 'toa-nha'; if (doiTab) goTab('toa-nha');
      setTimeout(function () {
        if (selTower !== th) selectTower(th, { noFly: true });
        selectFloor(f.i, { silent: true }); camTower(th, true, f.base);
        setTimeout(function () { pickUnit(u.id); }, 350);
      }, doiTab ? 150 : 0);
      return true;
    }
    function moTuHash(h) {
      h = typeof h === 'string' ? h : location.hash;
      var m = h.match(/^#can=(.+)$/); if (!m) return false;
      var pt = phanTichMa(decodeURIComponent(m[1])); if (!pt) return false;
      var ok = moCan(pt.th, pt.tang, pt.ma);
      if (!ok) toast('Không tìm thấy căn ' + decodeURIComponent(m[1]));
      return ok;
    }
    window.addEventListener('hashchange', function () { moTuHash(); });

    // ---- thẻ căn ----
    function cardAnchor() {
      if (narrowNow() || !$('card').classList.contains('open')) return null;
      var r = $('card').getBoundingClientRect(); return { x: r.left, y: r.top + 34 };
    }
    function pickUnit(uid) {
      var u = unitById[uid]; if (!u || sel === null) return;
      var p = u.properties, fl = floors[sel];
      if (selUid !== null) canState(selUid, { sel: false });
      selUid = uid; canState(uid, { sel: true });
      $('card-sub').textContent = 'Tầng ' + fl.ten + ' · ' + tName(p.th);
      $('card-ma').textContent = 'Căn ' + maCan(p.ma, fl.ten);
      $('card-loai').textContent = p.loai;
      $('card-dt').textContent = String(p.dt).replace('.', ',') + ' m²';
      $('card-huong-row').hidden = !huongCan(p); $('card-huong').textContent = huongCan(p);
      $('card-nang').innerHTML = textNang(CN.nang('homnay', p.ma, fl.i), true);
      capNhatNutCard();
      showLayoutAndPhotos(p);
      openCard(); $('note').hidden = true;
      overlay.select(uid); datHash(p.ma, fl.ten);
      var row = document.querySelector('.ds-row[data-u="' + uid + '"]');
      document.querySelectorAll('.ds-row').forEach(function (r) { r.classList.toggle('on', r === row); });
      if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
      stepsUpdate();
      setTimeout(function () { overlay.refresh(); }, 280);
    }
    /* ban ve layout cua can ngay trong the, kem anh noi that that (anh CDT trong data/anh-noi-that.json, theo can hoac theo loai can) */
    var anhNT = res[7] || null;
    /* mat bang tang dien hinh giu nguyen ca tang (khong cat rieng tung can), to mau can dang chon bang vien trong data/vien-can-px.json */
    var vienPx = null;
    getJSON('data/vien-can-px.json').then(function (d) { vienPx = d; if (selUid !== null && unitById[selUid]) toMauCan($('card-svg'), unitById[selUid].properties.ma); }).catch(function () {});
    function toMauCan(svg, ma) {
      svg.innerHTML = '';
      if (!vienPx) return;
      svg.setAttribute('viewBox', '0 0 ' + vienPx.rong + ' ' + vienPx.cao);
      var p = vienPx.can[ma]; if (!p) return;
      var pg = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      pg.setAttribute('points', p.map(function (q) { return q[0] + ',' + q[1]; }).join(' '));
      svg.appendChild(pg);
    }
    function lightbox(src, cap, ma) {
      $('lb-img').src = src; $('lb-img').alt = cap; $('lb-cap').textContent = cap; $('lightbox').hidden = false;
      if (ma) toMauCan($('lb-svg'), ma); else $('lb-svg').innerHTML = '';
    }
    function anhMB(p) { return vienPx ? vienPx.anh : p.img; }
    function showLayoutAndPhotos(p) {
      $('card-img').src = vienPx ? vienPx.anh : 'img/mat-bang-dien-hinh.webp'; $('card-img').alt = 'Mặt bằng tầng điển hình, căn ' + p.ma + ' tô màu';
      toMauCan($('card-svg'), p.ma);
      var list = anhNT ? ((anhNT.theo_can || {})[p.ma] || (anhNT.theo_loai || {})[p.loai] || []) : [];
      var box = $('card-nt-list'); box.innerHTML = '';
      list.forEach(function (a) {
        var b = document.createElement('button'); b.type = 'button';
        var im = document.createElement('img'); im.src = a.anh; im.alt = a.ten || ''; im.loading = 'lazy'; b.appendChild(im);
        if (a.ten) { var t = document.createElement('i'); t.textContent = a.ten; b.appendChild(t); }
        b.addEventListener('click', function () { lightbox(a.anh, (a.ten ? a.ten + ' · ' : '') + 'Căn ' + p.ma + ' (' + p.loai + ')' + (anhNT.nguon ? ' · ' + anhNT.nguon : '')); });
        box.appendChild(b);
      });
      $('card-nt').hidden = !list.length;
      $('card-nt-nguon').textContent = list.length && anhNT.nhan ? '(' + anhNT.nhan + ')' : '';
    }
    $('card-thumb').addEventListener('click', function () { var u = unitById[selUid]; if (u) lightbox(anhMB(u.properties), 'Căn ' + u.properties.ma + ' trên mặt bằng tầng điển hình', u.properties.ma); });
    function openCard() { $('card').classList.add('open'); document.body.classList.add('card-open'); }
    function closeCard() {
      $('card').classList.remove('open'); document.body.classList.remove('card-open'); xoaHash();
      if (selUid !== null && map.getSource('can')) { canState(selUid, { sel: false }); }
      selUid = null;
      if (overlay) overlay.select(null);
      document.querySelectorAll('.ds-row.on').forEach(function (r) { r.classList.remove('on'); });
      stepsUpdate();
    }
    $('card-close').addEventListener('click', function () { closeCard(); if (sel !== null && floors[sel].mb) note('Bấm vào một căn để xem thẻ căn'); });
    $('card-list').addEventListener('click', function () {
      var id = selUid; closeCard();
      var row = id !== null && document.querySelector('.ds-row[data-u="' + id + '"]'); if (row) row.scrollIntoView({ block: 'nearest' });
    });
    $('card-layout').addEventListener('click', function () {
      var u = unitById[selUid]; if (!u) return;
      lightbox(anhMB(u.properties), 'Căn ' + u.properties.ma + ' trên mặt bằng tầng điển hình', u.properties.ma);
    });
    $('card-fly').addEventListener('click', function () {
      var u = unitById[selUid]; if (!u) return;
      map.flyTo({ center: u.ll, zoom: narrowNow() ? 20.2 : 20.8, pitch: 55, bearing: map.getBearing(), padding: padFor(true, floors[sel].base, 20.8, 55), duration: 1300, essential: true });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && selUid !== null) closeCard(); });

    // ---- thanh đường dẫn + ô tìm căn ----
    function crumb() {
      var h = '<button type="button" data-l="0"' + (selTower ? '' : ' hidden') + '><span class="full">Happy One Elite</span><span class="short">Dự án</span></button>';
      if (!selTower) h = '<span class="cur"><span class="full">Happy One Elite</span><span class="short">Dự án</span></span><i>›</i><span class="cur muted">Chọn toà trên bản đồ</span>';
      else {
        h += '<i>›</i>';
        h += sel === null ? '<span class="cur">' + tName(selTower) + '</span>' : '<button type="button" data-l="1">' + tName(selTower) + '</button><i>›</i><button type="button" data-l="2" class="cur">Tầng ' + floors[sel].ten + '</button>';
      }
      h += '<button type="button" class="help" id="crumb-help" title="Xem lại 3 bước" aria-label="Xem lại 3 bước">?</button>';
      $('crumb').innerHTML = h;
      $('crumb').querySelectorAll('button[data-l]').forEach(function (b) {
        b.addEventListener('click', function () {
          var l = b.dataset.l;
          if (l === '0') selectTower(null); else if (l === '1') selectFloor(null); else closeCard();
        });
      });
      $('crumb-help').addEventListener('click', function () { stepsShow(true); });
      $('crumb').appendChild(searchBox);
    }
    var searchBox = document.createElement('div'); searchBox.className = 'sr';
    searchBox.innerHTML = '<button type="button" class="sr-ico" aria-label="Tìm căn"><svg viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><input type="text" class="sr-in" placeholder="Tìm căn, ví dụ A-19.14" aria-label="Tìm căn" autocomplete="off" spellcheck="false"><div class="sr-list" hidden></div>';
    var srIn = searchBox.querySelector('.sr-in'), srList = searchBox.querySelector('.sr-list'), srSug = [];
    function norm(t) { return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
    function parseQ(q) {
      var t = norm(q).replace(/\b(tang|lau|t)\b/g, ' ').replace(/[,.]/g, ' ').trim(), code = null, fl = null;
      var m = t.match(/\b([ab]\d{0,2}a?)\b/); if (m) { code = m[1]; t = t.replace(m[0], ' '); }
      var m2 = t.match(/\b(\d{1,2}a?)\b/); if (m2) fl = m2[1];
      return { code: code, floor: fl };
    }
    function pad2(c) { return c.replace(/^([ab])(\d)(a?)$/, '$10$2$3'); }
    function runSearch() {
      var q = srIn.value.trim(), out = [], msg = '';
      if (q) {
        var np = phanTichMa(q), p = parseQ(q);
        if (np) { var nu = units.features.filter(function (u) { return u.properties.ma === np.ma; })[0], nf = mbFloors.filter(function (f) { return f.ten.toUpperCase() === np.tang; })[0]; if (nu && nf) out.push({ u: nu, f: nf }); else msg = nf ? 'Không có căn ' + np.ma : 'Tầng ' + np.tang + ' chưa có mặt bằng căn'; }
        else if (!p.code) msg = 'Gõ mã căn, ví dụ A-19.14 hoặc A01 18';
        else {
          var code = p.code, exact = pad2(code);
          var us = units.features.filter(function (u) { var ma = u.properties.ma.toLowerCase(); return ma === exact || ma.indexOf(code) === 0; });
          var fls = mbFloors.filter(function (f) { return !p.floor || f.ten.toLowerCase() === p.floor; });
          us.slice(0, 6).forEach(function (u) {
            var f = p.floor ? fls[0] : (sel !== null && floors[sel].mb ? floors[sel] : mbFloors[mbFloors.length - 1]);
            if (f) out.push({ u: u, f: f });
          });
          if (!out.length) msg = p.floor && !fls.length ? 'Tầng ' + p.floor.toUpperCase() + ' chưa có mặt bằng căn' : 'Không tìm thấy căn';
        }
      }
      srSug = out;
      if (!q) { srList.hidden = true; return; }
      srList.innerHTML = out.length ? out.map(function (x, i) { return '<button type="button" data-i="' + i + '"><b>Căn ' + maCan(x.u.properties.ma, x.f.ten) + '</b><span>Tầng ' + x.f.ten + ' · ' + tName(x.u.properties.th) + '</span></button>'; }).join('') : '<p>' + msg + '</p>';
      srList.hidden = false;
      srList.querySelectorAll('button').forEach(function (b) { b.addEventListener('mousedown', function (e) { e.preventDefault(); goSug(srSug[b.dataset.i]); }); });
    }
    function goSug(x) {
      if (!x) return;
      srList.hidden = true; srIn.value = ''; srIn.blur(); searchBox.classList.remove('open');
      if (selTower !== x.u.properties.th) selectTower(x.u.properties.th, { noFly: true });
      selectFloor(x.f.i, { silent: true });
      camTower(x.u.properties.th, true, x.f.base);
      setTimeout(function () { pickUnit(x.u.id); }, 350);
    }
    srIn.addEventListener('input', runSearch);
    srIn.addEventListener('focus', runSearch);
    srIn.addEventListener('blur', function () { setTimeout(function () { srList.hidden = true; if (!srIn.value) searchBox.classList.remove('open'); }, 120); });
    srIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { if (srSug.length) goSug(srSug[0]); } else if (e.key === 'Escape') { srIn.value = ''; srIn.blur(); } });
    searchBox.querySelector('.sr-ico').addEventListener('click', function () { searchBox.classList.add('open'); srIn.focus(); });

    // ---- popover 3 bước ----
    var STEP_KEY = 'hoe-xem-can-an';
    function stepsStored() { try { return localStorage.getItem(STEP_KEY) === '1'; } catch (e) { return false; } }
    function stepsShow(on) { $('steps').hidden = !on; document.body.classList.toggle('pop-open', on); stepsUpdate(); }
    function stepsUpdate() {
      var st = { 1: !!selTower, 2: sel !== null && !!selTower, 3: selUid !== null };
      document.querySelectorAll('#steps li').forEach(function (li) { li.classList.toggle('done', !!st[li.dataset.s]); });
      if (st[1] && st[2] && st[3] && !$('steps').hidden) setTimeout(function () { stepsShow(false); }, 1800);
    }
    $('steps-x').addEventListener('click', function () { stepsShow(false); });
    $('steps-never').addEventListener('click', function () { try { localStorage.setItem(STEP_KEY, '1'); } catch (e) {} stepsShow(false); });

    // ---- thước tầng ----
    var rows = $('ruler-rows');
    var order = floors.slice().reverse();
    order.forEach(function (fl) {
      var r = document.createElement('div'); r.className = 'r' + (KEYS[fl.ten] ? ' key' : '') + (fl.mb ? '' : ' nop'); r.dataset.i = fl.i;
      var lab = (fl.ten === '1' || fl.ten === '12A' || fl.ten === '26' || parseInt(fl.ten, 10) % 5 === 0) ? fl.ten : '';
      r.innerHTML = (KEYS[fl.ten] ? '<span class="mk">' + KEYS[fl.ten] + '</span>' : '<span class="mk">Tầng ' + fl.ten + '</span>') + lab + '<i></i>';
      rows.appendChild(r);
    });
    cfg.ham.forEach(function (b) {
      var r = document.createElement('div'); r.className = 'r under'; r.dataset.b = b; r.innerHTML = '<span class="mk">Tầng hầm ' + b + '</span>' + b + '<i></i>'; rows.appendChild(r);
    });
    var dragging = false;
    function rowAt(x, y) { var el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.r') : null; }
    function pickRow(r) {
      if (!r) return;
      if (r.dataset.b) { note('Tầng hầm ' + r.dataset.b + ' chưa dựng trong bản demo'); return; }
      var i = parseInt(r.dataset.i, 10); if (i !== sel) selectFloor(i);
    }
    rows.addEventListener('pointerdown', function (e) { dragging = true; rows.setPointerCapture(e.pointerId); pickRow(rowAt(e.clientX, e.clientY)); });
    rows.addEventListener('pointermove', function (e) {
      var r = rowAt(e.clientX, e.clientY);
      if (dragging) pickRow(r);
      else if (r && r.dataset.i) setHover2(floors[r.dataset.i].ten);
    });
    rows.addEventListener('pointerup', function () { dragging = false; });
    rows.addEventListener('pointerleave', function () { if (!dragging) setHover2(null); });
    function setHover2(ten) {
      facadeHover(ten, selTower || undefined);
      ['A', 'B'].forEach(function (t) { (idOf[t + '-' + (hoverTen || '')] || []).forEach(function (id) { map.setFeatureState({ source: 'tang', id: id }, { hover: false }); }); });
      hoverTen = ten;
      if (ten) ['A', 'B'].forEach(function (t) { (idOf[t + '-' + ten] || []).forEach(function (id) { map.setFeatureState({ source: 'tang', id: id }, { hover: true }); }); });
      hoverKey = null;
    }
    var hoverTen = null;
    $('btn-all').addEventListener('click', function () { selectFloor(null); });
    $('btn-all').classList.add('on');

    window.__xem = { map: map, ov: function () { return overlay; }, selectTower: selectTower, selectFloor: selectFloor, pickUnit: pickUnit, floors: floors };

    // ---- bảng căn: hàng là tầng, cột là trục căn, có bộ lọc tháp, số phòng ngủ, hướng ban công. Không giá, không tình trạng ----
    var bcF = { th: 'A', pn: '', hg: '' }, bcEl = document.createElement('aside'); bcEl.className = 'bc'; bcEl.hidden = true; document.body.appendChild(bcEl);
    function goTab(name) { var b = document.querySelector('#tabs button[data-tab="' + name + '"]'); if (b) b.click(); }
    function bcKhop(u) { var p = u.properties; return (!bcF.pn || p.loai.charAt(0) === bcF.pn) && (!bcF.hg || huongCan(p) === bcF.hg); }
    function bcChips(k, lab, opts) {
      return '<div class="bc-f"><span>' + lab + '</span><div class="bc-chips" data-f="' + k + '">' + opts.map(function (o) { return '<button type="button" data-v="' + o[0] + '" class="' + (bcF[k] === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
    }
    function bcRender() {
      var us = (bcF.th === 'AB' ? towerUnits(null).slice().sort(function (a, b) { return a.properties.th.localeCompare(b.properties.th) || trucOrder(a, b); }) : towerUnits(bcF.th).slice().sort(trucOrder)), two = bcF.th === 'AB';
      var hgs = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'].filter(function (h) { return units.features.some(function (u) { return huongCan(u.properties) === h; }); });
      var h = '<div class="bc-head"><div><h3>Bảng căn</h3><p class="ds-sub">Hàng là tầng, cột là trục căn. Không có giá và tình trạng.</p></div><button type="button" class="bc-x" aria-label="Đóng">×</button></div>';
      h += bcChips('th', 'Tháp', [['A', 'A · Sonic'], ['B', 'B · Lumic'], ['AB', 'Cả hai']]) + bcChips('pn', 'Phòng ngủ', [['', 'Tất cả'], ['1', '1 PN'], ['2', '2 PN']]) + bcChips('hg', 'Hướng ban công', [['', 'Tất cả']].concat(hgs.map(function (x) { return [x, x]; })));
      var nk = 0, nt = 0;
      h += '<div class="bc-scroll"><table class="bc-t"><thead><tr><th class="c0">Tầng</th>';
      us.forEach(function (u) { var k = bcKhop(u); h += '<th' + (k ? '' : ' class="off"') + '><button type="button" class="bc-col" data-t="' + trucKey(u) + '" data-th="' + u.properties.th + '" title="Xem cả trục">' + (two ? u.properties.ma : trucKey(u)) + '<small>' + u.properties.loai + '</small></button></th>'; });
      h += '</tr></thead><tbody>';
      floors.slice().reverse().forEach(function (f) {
        h += '<tr><th class="c0">' + f.ten + '</th>';
        if (!f.mb) h += '<td class="nomb" colspan="' + us.length + '">chưa có mặt bằng</td>';
        else us.forEach(function (u) {
          var k = bcKhop(u); nt++; if (k) nk++;
          h += '<td><button type="button" class="bc-cell' + (k ? '' : ' off') + '" data-u="' + u.id + '" data-f="' + f.i + '" style="background:' + PASTEL[u.properties.loai] + '" title="Căn ' + maCan(u.properties.ma, f.ten) + (huongCan(u.properties) ? ', ' + huongCan(u.properties) : '') + '">' + String(Math.round(u.properties.dt * 10) / 10).replace('.', ',') + '</button></td>';
        });
        h += '</tr>';
      });
      bcEl.innerHTML = h + '</tbody></table></div><div class="bc-leg">' + ['1BR', '1BR+', '2BR', '2BR+'].map(function (k) { return '<span><i style="background:' + PASTEL[k] + '"></i>' + k + '</span>'; }).join('') + '<em>Số trong ô là diện tích m²</em></div><p class="bc-n"><b>' + nk + '</b> / ' + nt + ' căn phù hợp. 1 PN gồm 1BR và 1BR+, 2 PN gồm 2BR và 2BR+. Hướng ban công tính từ mặt có ban công của căn. ' + GHI_CHU_MA + '</p>';
      bcEl.querySelector('.bc-x').addEventListener('click', function () { goTab('toa-nha'); });
      bcEl.querySelectorAll('.bc-chips button').forEach(function (b) { b.addEventListener('click', function () { bcF[b.parentNode.dataset.f] = b.dataset.v; bcRender(); }); });
      bcEl.querySelectorAll('.bc-cell').forEach(function (b) { b.addEventListener('click', function () {
        var uid = parseInt(b.dataset.u, 10), fi = parseInt(b.dataset.f, 10), th = unitById[uid].properties.th;
        goTab('toa-nha');
        setTimeout(function () { if (selTower !== th) selectTower(th, { noFly: true }); selectFloor(fi, { silent: true }); camTower(th, true, floors[fi].base); setTimeout(function () { pickUnit(uid); }, 350); }, 150);
      }); });
      bcEl.querySelectorAll('.bc-col').forEach(function (b) { b.addEventListener('click', function () {
        goTab('toa-nha');
        setTimeout(function () { selectTower(b.dataset.th); mode = 'truc'; setTruc(b.dataset.t); renderList(); }, 150);
      }); });
    }
    var bangCan = { open: function () { bcEl.hidden = false; bcRender(); }, close: function () { bcEl.hidden = true; } };

    // ---- cac tab ----
    var loaiBang = ['1BR', '1BR+', '2BR', '2BR+'].map(function (k) {
      var us = units.features.filter(function (u) { return u.properties.loai === k; }); if (!us.length) return null;
      var dts = us.map(function (u) { return u.properties.dt; });
      return { loai: k, min: Math.min.apply(null, dts), max: Math.max.apply(null, dts), tren_mb: us.length, dung: us.length * mbFloors.length };
    }).filter(Boolean);
    initTabs({ loaiBang: loaiBang, soTangMb: mbFloors.length, CN: CN, bangCan: bangCan, loaiCan: ['1BR', '1BR+', '2BR', '2BR+'].filter(function (k) { return units.features.some(function (u) { return u.properties.loai === k; }); }), map: map, maplibregl: maplibregl, floors: floors, TOWER: TOWER, GHIM: GHIM, selectFloor: selectFloor, xemTang: xemTang, resetXem: function () { selectTower(null, { noFly: true }); }, getSel: function () { return sel; },
      facade: function () { return facade; }, Sun: Sun, closeCard: closeCard, note: note, flyHome: function () {
        map.flyTo({ center: GHIM, zoom: window.innerWidth < 720 ? 16.5 : 17.1, pitch: 62, bearing: -20, padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 1400, essential: true }); } });
  }
})();
