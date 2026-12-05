/* Nha xung quanh day dac tu Overture Maps (04/12/2026).
   Doc data/nha-xung-quanh.json (sinh boi cong-cu/nha-xung-quanh.py, ban kinh 2 km, da bo nha trong ranh du an), ve bang fill-extrusion mau be nhat nhu nha OSM co san.
   Chieu cao: neu du lieu co thi dung; thieu thi la UOC TINH (so tang x 3,3 m, hoac mot muc thap 6 m). Gan het nha quanh day khong co chieu cao.
   Trong ban kinh nay lop nha OSM (quanh.js) chi con ve nha cao tu 9 m tro len, de khong ve chong hai lop. */
var MAU = ['interpolate', ['linear'], ['get', 'h'], 0, '#efdfc2', 30, '#e8d3ae', 90, '#dfc79e'];

export function initNhaXq(o) {
  var map = o.map;
  return fetch('data/nha-xung-quanh.json').then(function (r) { return r.json(); }).then(function (d) {
    var k = d.dv || 1e-5, mac = d.h_mac_dinh || 6, feats = [], n = d.nha, i, j;
    for (i = 0; i < n.length; i++) {
      var a = n[i], h = a[0], est = h <= 0 ? 1 : 0, x = a[1], y = a[2], ring = [[x * k, y * k]];
      for (j = 3; j + 1 < a.length; j += 2) { x += a[j]; y += a[j + 1]; ring.push([x * k, y * k]); }
      ring.push(ring[0]);
      feats.push({ type: 'Feature', properties: { h: h === 0 ? mac : Math.abs(h), e: est }, geometry: { type: 'Polygon', coordinates: [ring] } });
    }
    map.addSource('nha-xq', { type: 'geojson', data: { type: 'FeatureCollection', features: feats }, maxzoom: 16, buffer: 16, tolerance: 0.3 });
    map.addLayer({
      id: 'nha-xq', type: 'fill-extrusion', source: 'nha-xq', minzoom: 14.5,
      paint: { 'fill-extrusion-color': MAU, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.7, 'fill-extrusion-vertical-gradient': false }
    }, o.before && map.getLayer(o.before) ? o.before : undefined);
    window.__nhaXq = { so_nha: feats.length, nguon: d.nguon_so_nha, ban: d.ban_phat_hanh };
  }).catch(function (e) { console.warn('Nha Overture loi', e); });
}
