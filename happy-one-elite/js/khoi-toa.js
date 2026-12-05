/* Khoi toa 3D that (three.js r160) gan vao MapLibre bang custom layer.
   Dung hinh khoi tu mat bang CDT (data/khoi-toa.json), mau tu anh phoi canh (data/mat-tien.json, muc khoi_toa).
   Toa do cuc bo: x = Dong, y = Bac, z = cao (met), goc = tam hai thap.
   Hinh hoc gop vao 2 mesh (vat ran, kinh) de xoay van muot. Shader chi cho anh sang co ban, kinh va den cua so ban dem.
   API giong mat-tien.js: add(), setCut(h), setHover(lo,hi), setSun(az,alt), info.
   Mat ngoai cac tang than (6-23): neu co opts.matDung (data/noi-that.json, muc mat_dung) thi doan tuong / kinh
   doc moi canh lay dung theo mat bang tang dien hinh (cong-cu/noi-that.py), khong rai cua so theo nhip nua. */
import * as THREE from '../vendor/three.module.min.js';
import { taoHoBoi } from './ho-boi.js';

THREE.ColorManagement.enabled = false;

/* Bong do len chinh toa nha (ban cong do bong xuong tuong, thap nay do bong len thap kia):
   ve do sau cua khoi nha nhin tu phia mat troi vao mot texture (shadow map), roi khi to mau moi diem thi so do sau
   de biet diem do co bi che nang khong. Lay mau 3 x 3 o lan can roi lay trung binh de mep bong mem, khong rang cua. */
var BONG_GLSL = [
  'uniform sampler2D uBong; uniform mat4 uMaBong; uniform float uCoBong; uniform vec2 uBongPx;',
  // so sanh do sau co noi suy song tuyen giua 4 diem anh bong: mep bong min, khong rang cua khi zoom gan
  'float soBong(vec2 uv, float z){ vec2 t = uv / uBongPx - 0.5, f = fract(t); vec2 b = (floor(t) + 0.5) * uBongPx;',
  '  float a = step(z, texture2D(uBong, b).r), c = step(z, texture2D(uBong, b + vec2(uBongPx.x, 0.0)).r);',
  '  float d = step(z, texture2D(uBong, b + vec2(0.0, uBongPx.y)).r), e = step(z, texture2D(uBong, b + uBongPx).r);',
  '  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y); }',
  'float bong(vec3 p, vec3 n){',
  '  if (uCoBong < 0.5) return 1.0;',
  // day diem lay mau ra theo phap tuyen, cang xien voi nang day cang xa (tranh vet soc lom dom tren mat dung)
  '  float cs = clamp(dot(n, uSun), 0.0, 1.0);',
  '  vec4 q4 = uMaBong * vec4(p + n * (0.16 + 0.34 * (1.0 - cs)), 1.0);',
  '  vec3 q = q4.xyz / q4.w * 0.5 + 0.5;',
  '  if (q.x < 0.002 || q.x > 0.998 || q.y < 0.002 || q.y > 0.998 || q.z > 1.0) return 1.0;',
  '  float z = q.z - 0.0012, o = 0.75;',
  '  return 0.25 * (soBong(q.xy + vec2(-o, -o) * uBongPx, z) + soBong(q.xy + vec2(o, -o) * uBongPx, z) + soBong(q.xy + vec2(-o, o) * uBongPx, z) + soBong(q.xy + vec2(o, o) * uBongPx, z));',
  '}'
].join('\n');
var VERT_BONG = [
  'uniform vec2 uCS; varying float vZ, vPg;',
  'void main(){ vZ = position.z; vPg = dot(position.xy, uCS); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
].join('\n');
var FRAG_BONG = [
  'precision highp float; uniform float uCutA, uCutB, uSplit; varying float vZ, vPg;',
  'void main(){ float tw = vPg < uSplit ? 0.0 : 1.0; if (vZ > (tw < 0.5 ? uCutA : uCutB)) discard; gl_FragColor = vec4(1.0); }'
].join('\n');

/* Bo cac khac lom rat nho (canh duoi 1,5 m va phan dien tich bo di duoi 0,8 m2) o vien khoi de va canh noi:
   cac khac nay do do vien tu anh sinh ra, khong phai khac that, lam mat ngoai bi gay vun. Vien than thap (vong_dien_hinh,
   vong_A, vong_B) giu nguyen vi cac buoc lui o do la ban cong / hoc tuong that theo mat bang. */
function lamMuotVien(r, minL, maxA) {
  r = r.map(function (p) { return [p[0], p[1]]; });
  function d(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  while (r.length > 4) {
    var best = -1, bA = 1e9;
    for (var i = 0; i < r.length; i++) {
      var a = r[(i - 1 + r.length) % r.length], b = r[i], c = r[(i + 1) % r.length];
      if (Math.min(d(a, b), d(b, c)) >= minL) continue;
      var A = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
      if (A < maxA && A < bA) { bA = A; best = i; }
    }
    if (best < 0) break;
    r.splice(best, 1);
  }
  return r;
}

/* tone mapping nhe (ACES xap xi, tron 55%) de mau diu nhu anh chup, va hat son/vua min theo khoang cach (tu nhat dan khi nhin xa) */
var TONE_GLSL = [
  'uniform sampler2D uTex, uNor, uSkyT, uTile, uTileN, uConc, uConcN, uWood, uWoodN; uniform float uTexOn, uSkyOn; uniform vec3 uDeCol, uConCol;',
  // phan chieu bau troi that (anh equirect), tron xam hoa de khong ngả xanh
  'vec3 skyTex(vec3 r){ vec2 uv = vec2(atan(r.y, r.x) / 6.2831853 + 0.5, clamp(0.5 + asin(clamp(r.z, -1.0, 1.0)) / 3.1415927, 0.02, 0.98)); vec3 c = texture2D(uSkyT, uv).rgb; float l = dot(c, vec3(0.333)); return mix(vec3(l), c, 0.22) * vec3(1.04, 1.0, 0.92); }',
  // van son/vua: lay do sang cua anh van (khong doi tong mau), phap tuyen gồ ghe, nhat dan khi xa
  'vec3 van(sampler2D T, sampler2D N, vec3 p, vec3 n, float sc, float amp, out float lum){ vec2 uv; vec3 tu, tv; if (abs(n.z) > 0.7) { uv = p.xy; tu = vec3(1.0, 0.0, 0.0); tv = vec3(0.0, 1.0, 0.0); } else { vec2 t = normalize(vec2(-n.y, n.x) + 1e-5); uv = vec2(dot(p.xy, t), p.z); tu = vec3(t, 0.0); tv = vec3(0.0, 0.0, 1.0); }',
  '  uv *= sc; float f = max(fwidth(uv.x), fwidth(uv.y)); float fade = uTexOn * (1.0 - smoothstep(0.10, 0.6, f));',
  '  vec3 d = texture2D(T, uv).rgb; vec3 nn = texture2D(N, uv).xyz * 2.0 - 1.0; lum = 1.0 + (dot(d, vec3(0.333)) - 0.5) * amp * fade;',
  '  return normalize(n + (tu * nn.x + tv * nn.y) * 0.8 * fade); }',
  'vec3 tone(vec3 c){ c *= mix(vec3(1.0), vec3(0.88, 0.95, 1.14), uNight); vec3 a = c * 1.10; vec3 t = clamp((a * (2.51 * a + 0.03)) / (a * (2.43 * a + 0.59) + 0.14), 0.0, 1.0) * 1.03; return mix(c, t, 0.35); }',
  'float hn(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }',
  'float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
  '  return mix(mix(mix(hn(i), hn(i + vec3(1,0,0)), f.x), mix(hn(i + vec3(0,1,0)), hn(i + vec3(1,1,0)), f.x), f.y), mix(mix(hn(i + vec3(0,0,1)), hn(i + vec3(1,0,1)), f.x), mix(hn(i + vec3(0,1,1)), hn(i + vec3(1,1,1)), f.x), f.y), f.z); }',
  // hat son/vua: hai tang song, bien do giam dan khi diem anh lon hon ~ 3 cm (nhin xa)
  'float hat(vec3 p){ float px = fwidth(p.x) + fwidth(p.y) + fwidth(p.z); float fade = 1.0 - smoothstep(0.04, 0.22, px);',
  '  float g = vnoise(p * 9.0) * 0.6 + vnoise(p * 31.0) * 0.4; return 1.0 + (g - 0.5) * 0.16 * fade; }'
].join('\n');
var VERT_SOLID = [
  'attribute vec3 color; attribute float aGlow, aW; uniform vec2 uCS; uniform float uVH;',
  'varying vec3 vC, vN, vP; varying float vZ, vG, vPg, vTh;',
  /* net manh (khung trang, vach dai): be rong tren man hinh = aW / (met moi diem anh); duoi ~1 diem anh thi mo dan ve mau tuong, het lom chom nhay soc khi toa nho */
  'void main(){ vC = color; vN = normal; vP = position; vZ = position.z; vG = aGlow; vPg = dot(position.xy, uCS); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
  '  float pxm = max(gl_Position.w, 1e-3) * 2.0 / (length(projectionMatrix[0].xy) * max(uVH, 1.0)); vTh = aW > 0.0 ? smoothstep(0.15, 0.6, aW / pxm) : 1.0; }'
].join('\n');
var FRAG_SOLID = [
  'precision highp float;',
  'uniform float uHlOn; uniform vec4 uHlBox; uniform vec2 uHlU, uHlZ; uniform vec3 cHl;',
  'uniform float uCutA, uCutB, uSplit, uTwH, uNight, uHoverLo, uHoverHi; uniform vec3 uSun, uSunCol, uAmb, uAmbGround, cVien;',
  'varying vec3 vC, vN, vP; varying float vZ, vG, vPg, vTh;',
  BONG_GLSL, TONE_GLSL,
  'void main(){',
  '  float tw = vPg < uSplit ? 0.0 : 1.0;',
  '  if (vZ > (tw < 0.5 ? uCutA : uCutB)) discard;',
  '  vec3 n0 = normalize(vN); float lumT = 1.0; vec3 n = van(uTex, uNor, vP, n0, 0.45, 0.7, lumT);',
  '  if (length(vC - uDeCol) < 0.035) n = van(uTile, uTileN, vP, n0, 1.65, 1.5, lumT);',
  '  else if (abs(n0.z) > 0.6 && length(vC - uConCol) < 0.035) n = van(uConc, uConcN, vP, n0, 1.0, 1.3, lumT);',
  '  float dif = max(dot(n, uSun), 0.0) * bong(vP, n0);',
  '  vec3 amb = mix(uAmbGround, uAmb, n0.z * 0.5 + 0.5);',
  '  amb *= mix(0.62, 1.0, smoothstep(0.0, 2.2, vZ)) * mix(0.55, 1.0, smoothstep(-0.9, -0.2, n0.z));',   // AO chan tuong sat dat
  '  vec2 qn = vP.xy * 1.3 + vP.z * 0.7; vec2 iq = floor(qn), fq = fract(qn); fq = fq * fq * (3.0 - 2.0 * fq);',
  '  float a0 = fract(sin(dot(iq, vec2(12.9898, 78.233))) * 43758.5453), a1 = fract(sin(dot(iq + vec2(1.0, 0.0), vec2(12.9898, 78.233))) * 43758.5453);',
  '  float a2 = fract(sin(dot(iq + vec2(0.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453), a3 = fract(sin(dot(iq + vec2(1.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453);',
  '  float nh = mix(mix(a0, a1, fq.x), mix(a2, a3, fq.x), fq.y);',
  '  vec3 col = vC * (amb + uSunCol * dif) * (0.975 + 0.05 * nh) * hat(vP) * lumT;',
  '  col = mix(vec3(0.62, 0.56, 0.48) * (amb + uSunCol * dif) * lumT, col, vTh);',
  '  col += cVien * vG * uNight * 0.85 * vTh;',
  '  if (vZ >= uHoverLo && vZ <= uHoverHi) col = mix(col, cHl, 0.38);',
  '  if (abs(tw - uTwH) < 0.5) col = mix(col, cHl, 0.16);',
    '  if (uHlOn > 0.5 && vZ >= uHlZ.x && vZ <= uHlZ.y) { vec2 dd = vP.xy - uHlBox.xy; if (abs(dot(dd, uHlU)) <= uHlBox.z && abs(dot(dd, vec2(-uHlU.y, uHlU.x))) <= uHlBox.w) col = mix(col, cHl, 0.62); }',
'  gl_FragColor = vec4(tone(col), 1.0);',
  '}'
].join('\n');

/* ---- shader mat ngoai theo tung can (cac o kinh cua so, cua kinh logia, lan can logia) ----
   Moi o mang: aUV (vi tri tren o, met), aKich (rong, cao cua o, met), aTin (tang, vat lieu, so ngau nhien cua o).
   Card do hoa tu ve chi tiet luc to mau, net ve tinh theo do rong diem anh (fwidth) nen mep min o moi muc zoom:
     vat lieu 1 kinh cua so: khung bao, do dung moi ~1,05 m, do ngang o 1 m, rem trong mot so o, vai o sang den ban dem
     vat lieu 2 cua kinh logia: khung bao, do dung moi ~1,5 m, toi hon vi lui sau
     vat lieu 3 lan can kinh logia: kinh mo co tay vin, song dung o gan, o xa tu mo thanh mang (khong nhap nhay)
   Kinh phan chieu bau troi theo goc nhin (nhin xien sang xanh, nhin thang thay toi vao trong nha), moi o lech nhe mot chut. */
var VERT_FAC = [
  'attribute vec3 color; attribute vec2 aUV, aKich; attribute vec3 aTin; uniform vec2 uCS;',
  'varying vec3 vC, vN, vP, vTin; varying vec2 vUV, vKich; varying float vZ, vPg;',
  'void main(){ vC = color; vN = normal; vP = position; vZ = position.z; vUV = aUV; vKich = aKich; vTin = aTin; vPg = dot(position.xy, uCS); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
].join('\n');
var FRAG_FAC_SRC = function () { return [
  'precision highp float;',
  'uniform float uHlOn; uniform vec4 uHlBox; uniform vec2 uHlU, uHlZ; uniform vec3 cHl;',
  'uniform float uCutA, uCutB, uSplit, uTwH, uNight, uHoverLo, uHoverHi, uLitP; uniform vec3 uSun, uSunCol, uAmb, uAmbGround, uSky, uView, cDen, cKhung, cRem;',
  'varying vec3 vC, vN, vP, vTin; varying vec2 vUV, vKich; varying float vZ, vPg;',
  BONG_GLSL, TONE_GLSL,
  'float h21(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.23); return fract(p.x * p.y); }',
  // vach rong w (met) tai toa do c tren truc x, khu rang cua theo do rong diem anh
  // loc hop theo o diem anh: phan net nam trong o diem anh / be rong o. O gan: mep sac, min. O xa (net mong hon diem anh): net nhat dan
  // thanh mau trung binh, khong nhap nhay, khong rang cua. Day la cach "tu lam min theo khoang cach" tinh hoan toan tren card do hoa.
  'float vach(float x, float c, float w){ float f = max(fwidth(x), 1e-5); float lo = max(x - 0.5 * f, c - 0.5 * w), hi = min(x + 0.5 * f, c + 0.5 * w); return clamp((hi - lo) / f, 0.0, 1.0); }',
  // vach rong w lap lai moi p met (tam vach tai k*p): tich phan day xung tren o diem anh
  'float tichLap(float y, float p, float w){ return floor(y / p) * w + min(mod(y, p), w); }',
  'float vachLap(float x, float p, float w){ float f = max(fwidth(x), 1e-5); float y = x + 0.5 * w; return clamp((tichLap(y + 0.5 * f, p, w) - tichLap(y - 0.5 * f, p, w)) / f, 0.0, 1.0); }',
  'float vien(vec2 uv, vec2 k, float w){ return max(max(vach(uv.x, 0.0, w * 2.0), vach(uv.x, k.x, w * 2.0)), max(vach(uv.y, 0.0, w * 2.0), vach(uv.y, k.y, w * 2.0))); }',
  'vec3 troi0(vec3 r){ vec3 chan = vec3(0.86, 0.90, 0.93), dinh = uSky; vec3 dat = vec3(0.50, 0.50, 0.47);',
  '  return r.z >= 0.0 ? mix(chan, dinh, smoothstep(0.0, 0.6, r.z)) : mix(chan * 0.9, dat, smoothstep(0.0, -0.5, r.z)); }',
  'vec3 troi(vec3 r){ vec3 a = troi0(r); return r.z > -0.05 ? mix(a, skyTex(r), uSkyOn * (1.0 - uNight) * 0.9) : a; }',
  'void main(){',
  '  float tw = vPg < uSplit ? 0.0 : 1.0;',
  '  if (vZ > (tw < 0.5 ? uCutA : uCutB)) discard;',
  // lam tron tang va so ngau nhien: gia tri noi suy giua cac dinh co sai so nho, de nguyen thi ham bam cho moi diem anh mot so khac (lom dom)
  '  vec3 n = normalize(vN); float chat = floor(vTin.y + 0.5), tang = floor(vTin.x + 0.5), rnd = floor(vTin.z * 997.0 + 0.5) / 997.0;',
  '  float ndl = max(dot(n, uSun), 0.0);',
  // cua kinh logia nam sau tran logia, gan nhu luon trong bong: khong lay mau shadow map (tranh lom dom)
  '  float sh = (chat > 1.5 && chat < 2.5) ? 0.25 : (ndl > 0.0 ? bong(vP, n) : 0.0);',
  '  vec3 amb = mix(uAmbGround, uAmb, n.z * 0.5 + 0.5), sang = amb + uSunCol * ndl * sh;',
  '  vec3 V = normalize(uView);',
  '  vec3 col;',
  '  if (chat > 3.5) {',                                                   // lam go dung khoi de tang 2-3
  // nen kinh toi phia sau; thanh go rong 36% nhip ~0,42 m, mat thanh cong nhe (sang o giua, toi o mep) nen trong co khoi ma khong can dung hop
  '    float nT = max(3.0, floor(vKich.x / 0.42 + 0.5)), p = vKich.x / nT, wT = 0.36 * p;',
  '    float thanh = vachLap(vUV.x - 0.5 * p, p, wT);',
  '    float xq = (mod(vUV.x, p) - 0.5 * p) / (0.5 * wT), fx = fwidth(vUV.x) / wT;',
  '    float tron = mix(0.80 + 0.30 * sqrt(max(0.0, 1.0 - min(1.0, xq * xq))), 0.98, clamp(fx * 2.0, 0.0, 1.0));',
  '    float h = h21(vec2(floor(vUV.x / p), tang + rnd * 13.0));',
  '    vec2 wuv = vec2(vUV.y * 0.5, vUV.x * 3.0); float wf = 1.0 - smoothstep(0.1, 0.6, max(fwidth(wuv.x), fwidth(wuv.y))); float wl = 1.0 + (dot(texture2D(uWood, wuv).rgb, vec3(0.333)) - 0.45) * 1.5 * wf * uTexOn; vec3 go = vC * sang * tron * (0.92 + 0.14 * h) * wl;',
  '    vec3 r = reflect(-V, n); vec3 nen = mix(vec3(0.15, 0.16, 0.18) * sang, troi(r), 0.10);',
  '    col = mix(nen, go, thanh);',
  '    col = mix(col, cKhung * sang * 0.96, max(vach(vUV.y, 0.0, 0.08), vach(vUV.y, vKich.y, 0.08)));',
  '  } else if (chat > 2.5) {',                                              // lan can kinh logia
  // lan can kinh: tam kinh xanh xam nhat, tay vin day 7 cm (tang 12A: nap go nau 10 cm), thanh de mong, khe noi tam kinh ~1,2 m
  '    bool nau = rnd > 0.5; float tw = nau ? 0.10 : 0.07;',
  '    float tay = vach(vUV.y, vKich.y - tw * 0.5, tw);',
  '    float de = vach(vUV.y, 0.03, 0.05);',
  '    float nK = max(1.0, floor(vKich.x / 1.2 + 0.5)), pk = vKich.x / nK;',
  '    float tru = max(max(vach(vUV.x, 0.03, 0.05), vach(vUV.x, vKich.x - 0.03, 0.05)), vachLap(vUV.x, pk, 0.025) * step(0.1, vUV.x) * step(vUV.x, vKich.x - 0.1) * 0.7);',
  '    vec3 r = reflect(-V, n); float fr = pow(1.0 - abs(dot(n, V)), 3.0);',
  '    vec3 kinh = mix(vec3(0.60, 0.66, 0.70) * sang, troi(r), 0.22 + 0.38 * fr);',
  '    vec3 capC = nau ? vec3(0.50, 0.36, 0.28) : cKhung;',
  '    col = mix(kinh, cKhung * sang, max(de * 0.8, tru * 0.8));',
  '    col = mix(col, capC * sang, tay);',
  '  } else {',                                                            // kinh cua so / cua logia
  '    float buoc = chat < 1.5 ? 1.05 : 1.5;',
  '    float nO = max(1.0, floor(vKich.x / buoc + 0.5)), o = vKich.x / nO;',
  '    float iO = floor(vUV.x / o);',
  '    float h = h21(vec2(iO + rnd * 17.0, rnd * 41.0 + tang * 1.37));',
  '    vec3 ng = normalize(n + vec3((h - 0.5) * 0.20, (h21(vec2(h, iO)) - 0.5) * 0.20, (h - 0.5) * 0.14));',
  '    vec3 r = reflect(-V, ng); float fr = pow(1.0 - max(dot(ng, V), 0.0), 3.0);',
  '    vec3 trong = vC * (chat < 1.5 ? 0.62 : 0.50);',
  '    float rem = 0.0, xr = fract(vUV.x / o);',
  '    vec3 remM = cRem * (0.7 + 0.25 * h);',
  '    if (rem > 0.5 && (h < 0.13 ? xr < 0.42 : xr > 0.55)) trong = remM;',      // rem keo mot ben o kinh
  '    float den = (h21(vec2(iO * 3.1 + rnd, tang)) < uLitP) ? 1.0 : 0.0;',
  '    float aoK = 1.0 - 0.45 * smoothstep(0.55, 0.0, vKich.y - vUV.y); float skL = dot(troi(r), vec3(0.333)); vec3 g = trong * (1.0 + (skL - 0.62) * (0.30 + 0.70 * fr)) * (0.88 + 0.16 * sh * ndl + 0.06 * sh) * aoK; g += uSunCol * pow(max(dot(r, normalize(uSun)), 0.0), 40.0) * sh * 0.45 * (1.0 - uNight);',
  '    g += cDen * den * uNight * (0.55 + 0.35 * h) * (rem > 0.5 ? 1.15 : 1.0);',
  '    float k = max(vien(vUV, vKich, 0.045), vachLap(vUV.x, o, 0.05) * step(0.1, vUV.x) * step(vUV.x, vKich.x - 0.1));',
  '    if (chat < 1.5 && vKich.y > 1.6) k = max(k, vach(vUV.y, 1.0, 0.05));',     // do ngang ngang tay vin
  '    col = mix(g, cKhung * sang, k);',
  '  }',
  '  if (vZ >= uHoverLo && vZ <= uHoverHi) col = mix(col, cHl, 0.32);',
  '  if (abs(tw - uTwH) < 0.5) col = mix(col, cHl, 0.12);',
    '  if (uHlOn > 0.5 && vZ >= uHlZ.x && vZ <= uHlZ.y) { vec2 dd = vP.xy - uHlBox.xy; if (abs(dot(dd, uHlU)) <= uHlBox.z && abs(dot(dd, vec2(-uHlU.y, uHlU.x))) <= uHlBox.w) col = mix(col, cHl, 0.62); }',
'  gl_FragColor = vec4(tone(col), 1.0);',
  '}'
].join('\n'); };

var VERT_GLASS = [
  'attribute vec3 color; attribute float aLit, aKind; uniform vec2 uCS;',
  'varying vec3 vC, vN, vP; varying float vZ, vL, vK, vPg;',
  'void main(){ vC = color; vN = normal; vP = position; vZ = position.z; vL = aLit; vK = aKind; vPg = dot(position.xy, uCS); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
].join('\n');
var FRAG_GLASS = [
  'precision highp float;',
  'uniform float uHlOn; uniform vec4 uHlBox; uniform vec2 uHlU, uHlZ; uniform vec3 cHl;',
  'uniform float uCutA, uCutB, uSplit, uTwH, uNight, uHoverLo, uHoverHi, uLitP, uT; uniform vec3 uSun, uSunCol, uAmb, uSky, uView, cDen, cSanh;',
  'varying vec3 vC, vN, vP; varying float vZ, vL, vK, vPg;',
  BONG_GLSL, TONE_GLSL,
  'void main(){',
  '  float tw = vPg < uSplit ? 0.0 : 1.0;',
  '  if (vZ > (tw < 0.5 ? uCutA : uCutB)) discard;',
  '  vec3 n = normalize(vN);',
  '  float dif = max(dot(n, uSun), 0.0) * bong(vP, n);',
  '  float fres = pow(1.0 - clamp(dot(n, uView), 0.0, 1.0), 2.2);',
  '  vec3 base = vC * (uAmb * 1.0 + uSunCol * dif * 0.22);',
  '  vec3 col = mix(base, uSky * (uAmb + 0.15), 0.04 + 0.16 * fres * (1.0 - step(1.5, vK)));',
  '  vec3 rf = reflect(-normalize(uView), n); col *= 1.0 + (dot(skyTex(rf), vec3(0.333)) - 0.6) * uSkyOn * (1.0 - uNight) * (0.20 + 0.45 * fres) * (1.0 - step(1.5, vK));',
  '  float lit = step(vL, uLitP);',
  '  if (vK < 0.5) col += cDen * lit * (0.40 + 0.35 * fract(vL * 7.3)) * uNight;',
  '  if (vK > 0.5 && vK < 1.5) col += cDen * 0.10 * lit * uNight;',
  '  if (vK > 1.5 && vK < 2.5) { float pn = vnoise(vec3(vP.xy * 0.8, vP.z * 0.7)); float mu = step(0.5, fract(dot(vP.xy, vec2(0.62, 0.78)) / 3.6)) * 0.12; col = mix(vec3(0.26, 0.21, 0.16) * (uAmb + 0.2), cSanh * mix(vec3(0.60), vec3(1.68, 1.39, 0.67), uNight), clamp(0.42 + 0.55 * pn - mu, 0.0, 1.0)); }',
  '  if (vZ >= uHoverLo && vZ <= uHoverHi) col = mix(col, cHl, 0.32);',
  '  if (abs(tw - uTwH) < 0.5) col = mix(col, cHl, 0.12);',
    '  if (uHlOn > 0.5 && vZ >= uHlZ.x && vZ <= uHlZ.y) { vec2 dd = vP.xy - uHlBox.xy; if (abs(dot(dd, uHlU)) <= uHlBox.z && abs(dot(dd, vec2(-uHlU.y, uHlU.x))) <= uHlBox.w) col = mix(col, cHl, 0.62); }',
'  gl_FragColor = vec4(tone(col), 1.0);',
  '}'
].join('\n');

function hash(a, b) { var x = Math.sin(a * 127.1 + b * 311.7 + 0.37) * 43758.5453; return x - Math.floor(x); }
function rgb(h) { var c = new THREE.Color(h); return [c.r, c.g, c.b]; }
function vary(c, k) { return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]; }
function hexV(h) { var c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); }

/* ---- gom hinh: moi dinh co vi tri, phap tuyen, mau, aLit, aKind, aGlow ---- */
function Builder() { this.P = []; this.N = []; this.C = []; this.L = []; this.K = []; this.G = []; this.I = []; this.W = []; this.curW = 0; }   /* W: be rong net manh (m), 0 = khong manh; xem VERT_SOLID */
Builder.prototype.quad = function (a, b, c, d, n, col, lit, kind, glow) {
  var o = this.P.length / 3, pts = [a, b, c, d];
  for (var i = 0; i < 4; i++) {
    var nn = Array.isArray(n[0]) ? n[i] : n;          // n: mot phap tuyen cho ca o, hoac 4 phap tuyen theo dinh (be mat cong min)
    this.P.push(pts[i][0], pts[i][1], pts[i][2]); this.N.push(nn[0], nn[1], nn[2]);
    this.C.push(col[0], col[1], col[2]); this.L.push(lit || 0); this.K.push(kind || 0); this.G.push(glow || 0); this.W.push(this.curW || 0);
  }
  this.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
};
Builder.prototype.geo = function (g, m, col, lit, kind, glow) {
  var pos = g.attributes.position, nor = g.attributes.normal, o = this.P.length / 3, v = new THREE.Vector3(), n = new THREE.Vector3();
  for (var i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(m); n.fromBufferAttribute(nor, i).transformDirection(m);
    this.P.push(v.x, v.y, v.z); this.N.push(n.x, n.y, n.z); this.C.push(col[0], col[1], col[2]);
    this.L.push(lit || 0); this.K.push(kind || 0); this.G.push(glow || 0); this.W.push(this.curW || 0);
  }
  if (g.index) { for (var j = 0; j < g.index.count; j++) this.I.push(o + g.index.getX(j)); }
  else { for (var k = 0; k < pos.count; k++) this.I.push(o + k); }
};
Builder.prototype.bufferGeometry = function (glass) {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(this.W, 1));
  if (glass) { g.setAttribute('aLit', new THREE.Float32BufferAttribute(this.L, 1)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.K, 1)); }
  else g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.G, 1));
  g.setIndex(this.I.length > 65000 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
  return g;
};

/* gom o mat ngoai cho shader VERT_FAC / FRAG_FAC */
function FacB() { this.P = []; this.N = []; this.C = []; this.UV = []; this.KI = []; this.TI = []; this.I = []; }
FacB.prototype.o = function (a, b, c, d, n, col, w, h, tang, chat, rnd) {
  var k = this.P.length / 3, pts = [a, b, c, d], uv = [[0, 0], [w, 0], [w, h], [0, h]];
  for (var i = 0; i < 4; i++) {
    this.P.push(pts[i][0], pts[i][1], pts[i][2]); this.N.push(n[0], n[1], n[2]); this.C.push(col[0], col[1], col[2]);
    this.UV.push(uv[i][0], uv[i][1]); this.KI.push(w, h); this.TI.push(tang, chat, rnd);
  }
  this.I.push(k, k + 1, k + 2, k, k + 2, k + 3);
};
FacB.prototype.bufferGeometry = function () {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
  g.setAttribute('aUV', new THREE.Float32BufferAttribute(this.UV, 2));
  g.setAttribute('aKich', new THREE.Float32BufferAttribute(this.KI, 2));
  g.setAttribute('aTin', new THREE.Float32BufferAttribute(this.TI, 3));
  g.setIndex(this.I.length > 65000 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
  return g;
};

function rrShape(w, h, r) {
  var s = new THREE.Shape(), x0 = -w / 2, y0 = -h / 2;
  s.moveTo(x0 + r, y0); s.lineTo(x0 + w - r, y0); s.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x0 + w, y0 + h - r); s.absarc(x0 + w - r, y0 + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y0 + h); s.absarc(x0 + r, y0 + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
function rrRing(w, h, r, t) {
  var s = rrShape(w, h, r), iw = Math.max(0.3, w - 2 * t), ih = Math.max(0.3, h - 2 * t), ir = Math.max(0.1, r - t);
  var p = rrShape(iw, ih, ir); s.holes.push(new THREE.Path(p.getPoints(4).reverse()));
  return s;
}

function ringArea(r) { var a = 0; for (var i = 0; i < r.length; i++) { var p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function ccw(r) { return ringArea(r) > 0 ? r : r.slice().reverse(); }

/* opts: { map, maplibregl, vien, floors:[{ten,base,top,nhom}], roofTop, cfg (mat-tien.json), khoi (khoi-toa.json), xoayBacDeg, beforeId, onFail, matDung,
           bongCo: kich thuoc shadow map (mac dinh 2048, 0 = tat bong do len toa nha),
           matNgoai: data/mat-ngoai.json, mat ngoai tang than dung theo tung can (khong co thi dung vong_dien_hinh + matDung) } */
export function createKhoi(opts) {
  var map = opts.map, K = Object.assign({}, opts.khoi, { vong_de: lamMuotVien(opts.khoi.vong_de, 1.5, 0.8), vong_canh: lamMuotVien(opts.khoi.vong_canh, 1.5, 0.8) }), pal = (opts.cfg.khoi_toa || {}).mau || {}, nhip = (opts.cfg.khoi_toa || {}).nhip || {};
  var C = {
    kemSang: rgb(pal.kem_sang || '#e4d6c2'), kem: rgb(pal.kem || '#d3bfa4'), be: rgb(pal.be || '#c9ab88'), beToi: rgb(pal.be_toi || '#a98d6c'),
    thap: rgb(pal.thap_tuong || '#c3a581'), thapToi: rgb(pal.thap_toi || '#8e7358'),
    nau: rgb(pal.nau_xam || '#6b605a'), nauDam: rgb(pal.nau_dam || '#4a3d34'), giua: rgb(pal.tuong_giua || '#6e665f'), giuaToi: rgb(pal.tuong_giua_toi || '#4b4440'),
    kinh: rgb(pal.kinh || '#7f8e9b'), kinhToi: rgb(pal.kinh_toi || '#4d5a66'), kinhThap: rgb(pal.kinh_thap || '#808486'), kinhTret: rgb(pal.kinh_tret || '#8a8580'), vuon: rgb(pal.vuon || '#6f8a45'), san: rgb(pal.san_go || '#9a7b5b'), san_the_thao: rgb(pal.san_the_thao || '#3f8a6a'), kinhWing: rgb(pal.kinh_giua || '#7e909f'), rail: rgb(pal.lan_can_12a || '#bd8d79'), lan: rgb(pal.lan_can_kinh || '#a9bec9'),
    de: rgb(pal.de || '#8b755d'), deBand: rgb(pal.de_band || '#cdbba0'), deKinh: rgb(pal.de_kinh || '#3c3a3b'), deDai: rgb(pal.de_dai || '#e4d6c2'), sanh: rgb('#c99f5c'),
    cay: rgb(pal.cay || '#4a5826'), cayToi: rgb(pal.cay_toi || '#36481f'), mai: rgb(pal.san_mai || '#a79c8e'), trang: rgb(pal.khung_trang || '#eee8dc'),
    kinhDam: rgb(pal.kinh_dam || '#566b7d')
  };
  var BAY = 3.1;
  var all = [];
  opts.vien.features.forEach(function (f) { f.geometry.coordinates[0].forEach(function (p) { all.push(p); }); });
  var lon0 = 0, lat0 = 0; all.forEach(function (p) { lon0 += p[0]; lat0 += p[1]; }); lon0 /= all.length; lat0 /= all.length;
  var kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 111320;
  var phi0 = K.xoay_bac_deg * Math.PI / 180, cP = Math.cos(phi0), sP = Math.sin(phi0);
  var rotDeg = (opts.xoayBacDeg === undefined || opts.xoayBacDeg === null) ? 0 : (opts.xoayBacDeg - K.xoay_bac_deg);

  function fl(ten) { for (var i = 0; i < opts.floors.length; i++) if (opts.floors[i].ten === ten) return opts.floors[i]; return null; }
  function floorsRange(a, b) {
    var ia = -1, ib = -1; opts.floors.forEach(function (f, i) { if (f.ten === a) ia = i; if (f.ten === b) ib = i; });
    return opts.floors.slice(ia, ib + 1);
  }
  var f25 = fl('25'), zTop = f25.top, f26 = fl('26'), zTow = f25.top;   // CDT: tang 26 la san mai tien ich ngoai troi tren tang 25, khong co tang kin
  var kh = K.khe_giua.tam, splitX = kh[0] * cP + kh[1] * sP;      // ranh giua thap A va thap B (toa do mat bang)

  var S = new Builder(), G = new Builder(), RT = new Builder(), F = new FacB(), DT = new Builder();   // DT: chi tiet nho (chau cay, bui ban cong), chi ve khi zoom gan

  function Edge(p, q, id) {
    var dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1e-6;
    var e = { px: p[0], py: p[1], tx: dx / L, ty: dy / L, L: L, id: id };
    e.nx = e.ty; e.ny = -e.tx;
    e.W = function (s, d, z) { return [e.px + e.tx * s + e.nx * d, e.py + e.ty * s + e.ny * d, z]; };
    e.n3 = [e.nx, e.ny, 0];
    var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    e.pageX = mx * cP + my * sP;
    e.npx = e.nx * cP + e.ny * sP; e.npy = e.nx * sP - e.ny * cP;
    return e;
  }
  function box(b, e, s0, s1, d0, d1, z0, z1, col, glow) {      /* net manh = hai kich thuoc nho deu < 0,8 m: danh dau be rong de mo dan khi nho */
    var dd = [Math.abs(s1 - s0), Math.abs(d1 - d0), Math.abs(z1 - z0)].sort(function (x, y) { return x - y; }); b.curW = dd[1] < 0.8 ? dd[1] : 0;
    box0(b, e, s0, s1, d0, d1, z0, z1, col, glow); b.curW = 0;
  }
  function box0(b, e, s0, s1, d0, d1, z0, z1, col, glow) {
    var W = e.W, n = e.n3;
    b.quad(W(s0, d1, z0), W(s1, d1, z0), W(s1, d1, z1), W(s0, d1, z1), n, col, 0, 0, glow);
    b.quad(W(s0, d0, z1), W(s0, d1, z1), W(s1, d1, z1), W(s1, d0, z1), [0, 0, 1], col, 0, 0, glow);
    b.quad(W(s0, d0, z0), W(s1, d0, z0), W(s1, d1, z0), W(s0, d1, z0), [0, 0, -1], vary(col, 0.7), 0, 0, glow);
    b.quad(W(s0, d0, z0), W(s0, d1, z0), W(s0, d1, z1), W(s0, d0, z1), [-e.tx, -e.ty, 0], vary(col, 0.85), 0, 0, glow);
    b.quad(W(s1, d1, z0), W(s1, d0, z0), W(s1, d0, z1), W(s1, d1, z1), [e.tx, e.ty, 0], vary(col, 0.9), 0, 0, glow);
  }
  function glassQuad(e, s0, s1, d, z0, z1, col, lit, kind) { G.quad(e.W(s0, d, z0), e.W(s1, d, z0), e.W(s1, d, z1), e.W(s0, d, z1), e.n3, col, lit, kind, 0); }
  /* khung bo goc (dac hoac rong): stroke = be day net khung (m) */
  function plate(e, s0, s1, z0, z1, dep, col, hollow, glow, stroke, b) {
    var w = s1 - s0, h = z1 - z0; if (w < 0.8 || h < 0.8) return;
    var r = Math.min(2.6, w / 2.1, h / 3), sh = hollow ? rrRing(w, h, r, stroke || 0.34) : rrShape(w, h, r);
    var g = new THREE.ExtrudeGeometry(sh, { depth: dep, bevelEnabled: false, curveSegments: 4 });
    var m = new THREE.Matrix4().makeBasis(new THREE.Vector3(e.tx, e.ty, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(e.nx, e.ny, 0));
    var c = e.W((s0 + s1) / 2, 0, (z0 + z1) / 2); m.setPosition(c[0], c[1], c[2]);
    (b || S).curW = hollow ? (stroke || 0.34) : 0; (b || S).geo(g, m, col, 0, 0, glow); (b || S).curW = 0; g.dispose();   /* khung rong: be rong net = stroke, mo dan khi nho */
  }

  function wallBase(e, fls, col) {
    fls.forEach(function (f, i) {
      var v = 0.97 + 0.06 * hash(e.id, f.i === undefined ? i : f.i);
      S.quad(e.W(0, 0, f.base), e.W(e.L, 0, f.base), e.W(e.L, 0, f.top), e.W(0, 0, f.top), e.n3, vary(col, v), 0, 0, 0);
    });
  }
  /* dai kem ngang moi tang: mep san + ban cong, net noi bat nhat cua hai thap */
  function bands(e, fls, col, dep, h) { fls.forEach(function (f) { box(S, e, 0, e.L, 0, dep, f.base - 0.04, f.base + h, col, 0.18); }); }   // dai san ban dem it sang, chi khung bo goc moi phat sang

  function facTower(e, fls) {          // mat phu cua thap: tuong be, dai kem, cua so doc dai
    wallBase(e, fls, C.thap); bands(e, fls, C.kemSang, 0.42, 0.44);
    var nb = Math.max(1, Math.round(e.L / 3.4)), bw = e.L / nb;
    fls.forEach(function (f, k) {
      for (var b = 0; b < nb; b++) glassQuad(e, b * bw + bw * 0.36, b * bw + bw * 0.64, 0.05, f.base + 0.7, f.top - 0.3, C.kinhThap, hash(e.id * 3 + b, k), 0);
    });
  }
  var NF = opts.floors.length;
  function pillRuns(seed, off) {
    var out = [], i = -off, n = 0;
    while (i < NF) { var len = 5 + Math.floor(hash(seed, n) * 4); if (hash(seed, n + 40) > 0.22) out.push([Math.max(0, i), Math.min(NF - 1, i + len - 1)]); n++; i += len; }
    return out;
  }
  function facTowerFront(e, fls) {
    wallBase(e, fls, C.thap); bands(e, fls, C.kemSang, 0.5, 0.5);
    var xP = e.px * cP + e.py * sP, xQ = (e.px + e.tx * e.L) * cP + (e.py + e.ty * e.L) * sP;
    var outerFirst = Math.abs(xP) > Math.abs(xQ), L = e.L;
    // cot ngoai (tuong dac, cua so khe), cot trong (kinh lien), dai nau giua. kieu: 0 = ngoai, 1 = trong
    var cols = outerFirst ? [[0.15, L * 0.43, 0, 0], [L * 0.57, L - 0.15, 1, 3]] : [[0.15, L * 0.43, 1, 3], [L * 0.57, L - 0.15, 0, 0]];
    var g0 = fls[0].i, g1 = fls[fls.length - 1].i;
    box(S, e, L * 0.43, L * 0.57, 0, 0.3, fls[0].base, fls[fls.length - 1].top, C.thapToi, 0);
    cols.forEach(function (c, ci) {
      var w = c[1] - c[0];
      fls.forEach(function (f, k) {
        if (c[2] === 0) { [0.3, 0.62].forEach(function (u) { glassQuad(e, c[0] + w * u, c[0] + w * u + 0.32, 0.06, f.base + 0.8, f.top - 0.4, C.kinhThap, hash(e.id + k, u * 9), 0); }); }
        else {
          glassQuad(e, c[0] + 0.3, c[1] - 0.3, 0.06, f.base + 0.5, f.top - 0.05, C.kinhThap, hash(e.id * 3 + ci, k), 0);
          var nm = Math.max(2, Math.round(w / 1.9));
          if (k === 0) for (var mi = 1; mi < nm; mi++) box(S, e, c[0] + 0.3 + (w - 0.6) * mi / nm - 0.04, c[0] + 0.3 + (w - 0.6) * mi / nm + 0.04, 0, 0.1, fls[0].base + 0.5, fls[fls.length - 1].top, C.kemSang, 0);
        }
      });
      pillRuns(e.id + ci * 17, c[3]).forEach(function (r) {
        var i0 = Math.max(r[0], g0), i1 = Math.min(r[1], g1); if (i1 - i0 < 2) return;
        plate(e, c[0] + 0.05, c[1] - 0.05, opts.floors[i0].base + 0.12, opts.floors[i1].top - 0.12, 0.62, C.kemSang, true, 1, 0.32);
      });
    });
  }
  function dayDen(e, fls, sc) {       // dai nau toi o giua khoi giua, gan khe
    var sc0 = ((kh[0] - e.px) * e.tx + (kh[1] - e.py) * e.ty), dd = (kh[0] - e.px) * e.nx + (kh[1] - e.py) * e.ny;
    if (Math.abs(dd) > 9) return null;
    return [Math.max(0, sc0 - 4.2), Math.min(e.L, sc0 + 4.2)];
  }
  function facWingFront(e, fls) {
    wallBase(e, fls, C.giua); bands(e, fls, C.be, 0.3, 0.36);
    var band = dayDen(e, fls);
    if (band && band[1] - band[0] > 1) fls.forEach(function (f) { glassQuad(e, band[0], band[1], 0.04, f.base, f.top, C.giuaToi, 0, 0); });
    var nb = Math.max(1, Math.round(e.L / BAY)), bw = e.L / nb;
    fls.forEach(function (f, k) {
      for (var bb = 0; bb < nb; bb++) {
        var s0 = bb * bw, mid = s0 + bw / 2;
        if (band && mid > band[0] - 0.2 && mid < band[1] + 0.2) continue;
        glassQuad(e, mid - bw * 0.40, mid + bw * 0.40, 0.05, f.base + 0.3, f.top - 0.1, C.trang, 0.5, 1);               // vien trang
        glassQuad(e, mid - bw * 0.355, mid + bw * 0.355, 0.07, f.base + 0.45, f.top - 0.25, C.kinhWing, hash(e.id * 3 + bb, k), 0);
        if (hash(bb + e.id, k + 4) < 0.45) { box(S, e, mid - bw * 0.3, mid + bw * 0.3, 0, 0.7, f.base - 0.02, f.base + 0.22, C.deDai, 1); glassQuad(e, mid - bw * 0.3, mid + bw * 0.3, 0.7, f.base + 0.22, f.base + 1.1, C.lan, 0.5, 1); }
      }
    });
  }
  function facWing(e, fls) {
    wallBase(e, fls, C.giua); bands(e, fls, C.be, 0.3, 0.34);
    var nb = Math.max(1, Math.round(e.L / BAY)), bw = e.L / nb;
    fls.forEach(function (f, k) { for (var bb = 0; bb < nb; bb++) { var mid = bb * bw + bw / 2; glassQuad(e, mid - bw * 0.40, mid + bw * 0.40, 0.04, f.base + 0.3, f.top - 0.1, C.trang, 0.5, 1); glassQuad(e, mid - bw * 0.355, mid + bw * 0.355, 0.06, f.base + 0.45, f.top - 0.25, C.kinhWing, hash(e.id * 3 + bb, k), 0); } });
  }
  function facKhe(e, fls) {
    wallBase(e, fls, C.nauDam); bands(e, fls, C.kem, 0.3, 0.34);
    var nb = Math.max(1, Math.round(e.L / 3.4)), bw = e.L / nb;
    fls.forEach(function (f, k) {
      for (var bb = 0; bb < nb; bb++) {
        var s = bb * bw;
        glassQuad(e, s + 0.5, s + bw - 0.5, 0.04, f.base + 0.6, f.base + 2.4, C.kinhToi, hash(e.id * 3 + bb, k), 0);
        if (hash(bb + e.id * 5, k + 1) < 0.28 && k % 3 === 0) {          // cay treo thua
          box(S, e, s + 0.3, s + bw - 0.3, 0, 1.0, f.base - 0.02, f.base + 0.45, C.cayToi, 0);
          box(S, e, s + 0.4, s + bw - 0.4, 0.1, 0.95, f.base + 0.45, f.base + 0.95, C.cay, 0);
        }
      }
    });
  }
  /* khoi de: tuong nau, dai kem ngang xen dai kinh toi; tang tret kinh toi co cot kem, sanh giua den vang am va mai vom cong */
  var archEdge = null;
  function facDe(e, fls) {
    var z1 = fls[fls.length - 1].top;
    var low = fls.filter(function (f) { return f.ten === '1'; }), up = fls.filter(function (f) { return f.ten !== '1'; });
    wallBase(e, up, C.de);
    var isArch = archEdge && archEdge.id === e.id;
    if (low.length) {
      var f1 = low[0], nb1 = Math.max(1, Math.round(e.L / 4.2)), bw1 = e.L / nb1;
      S.quad(e.W(0, 0, f1.base), e.W(e.L, 0, f1.base), e.W(e.L, 0, f1.top), e.W(0, 0, f1.top), e.n3, C.de, 0, 0, 0);
      for (var b = 0; b < nb1; b++) {
        var s = b * bw1, mid = s + bw1 / 2, warm = isArch ? Math.abs(mid - archEdge.sc) < archEdge.hw + 9 : (e.npy > 0.5 && e.L > 6);
        glassQuad(e, s + 0.2, s + bw1 - 0.2, 0.08, f1.base + 0.2, f1.top - 0.95, warm ? C.sanh : C.kinhTret, hash(e.id, b), warm ? 2 : 0);
        box(S, e, s - 0.14, s + 0.14, 0, 0.32, f1.base, f1.top - 0.8, C.kemSang, 1);
      }
      box(S, e, 0, e.L, 0, 0.55, f1.top - 0.9, f1.top - 0.3, C.kemSang, 1);
    }
    up.forEach(function (f, k) {
      var nb = Math.max(1, Math.round(e.L / 3.6)), bw = e.L / nb;
      glassQuad(e, 0.25, e.L - 0.25, 0.05, f.base + 0.95, f.top - 0.85, C.deKinh, hash(e.id, k), 0);
      for (var b = 1; b < nb; b++) box(S, e, b * bw - 0.07, b * bw + 0.07, 0, 0.14, f.base + 0.7, f.top - 0.65, C.nauDam, 0);
      box(S, e, 0, e.L, 0, 0.3, f.base - 0.02, f.base + 0.3, C.deBand, 1);
    });
    box(S, e, 0, e.L, -0.2, 0.35, z1 - 0.4, z1, C.deBand, 1);
    glassQuad(e, 0, e.L, 0.46, z1, z1 + 1.1, C.lan, 0.5, 1);
    if (isArch) {                                                           // mai vom cong o sanh giua
      var hw = archEdge.hw, sc = archEdge.sc, N = 16, zA = low[0].top - 1.3, rise = 1.6, dd = 2.0;
      for (var i = 0; i < N; i++) {
        var sa = sc - hw + 2 * hw * i / N, sb = sc - hw + 2 * hw * (i + 1) / N;
        var za = zA + rise * (1 - Math.pow((sa - sc) / hw, 2)), zb = zA + rise * (1 - Math.pow((sb - sc) / hw, 2));
        S.quad(e.W(sa, dd, za), e.W(sb, dd, zb), e.W(sb, dd, zb + 0.5), e.W(sa, dd, za + 0.5), e.n3, C.deBand, 0, 0, 1);
        S.quad(e.W(sa, 0.3, za + 0.5), e.W(sa, dd, za + 0.5), e.W(sb, dd, zb + 0.5), e.W(sb, 0.3, zb + 0.5), [0, 0, 1], C.kemSang, 0, 0, 1);
        S.quad(e.W(sa, dd, za), e.W(sa, 0.3, za), e.W(sb, 0.3, zb), e.W(sb, dd, zb), [0, 0, -1], vary(C.kemSang, 0.7), 0, 0, 1);
      }
    }
  }

  /* mat ngoai theo dung mat bang: runs = [[s0, s1, 'tuong' | 'kinh'], ...] doc canh e (met) */
  function facExact(e, fls, runs, zone) {
    var f0 = fls[0], fN = fls[fls.length - 1];
    wallBase(e, fls, zone === 'C' ? C.giua : C.thap);
    bands(e, fls, C.kemSang, 0.34, 0.26);                                   // vien san trang moi tang: net ngang sac
    runs.forEach(function (r, ri) {
      if (r[2] !== 'kinh') return;
      var s0 = Math.max(0, r[0]) + 0.1, s1 = Math.min(e.L, r[1]) - 0.1, w = s1 - s0; if (w < 0.35) return;
      fls.forEach(function (f, k) {
        glassQuad(e, s0, s1, 0.07, f.base + 0.26, f.top, C.kinhDam, hash(e.id * 5 + ri, k), 0);
        box(S, e, s0, s1, 0, 0.1, f.base + 1.0, f.base + 1.06, C.trang, 1);   // tay vin lan can
      });
      var nm = Math.max(1, Math.round(w / 1.3));                              // song dung trang chay suot cac tang
      for (var m = 0; m <= nm; m++) { var s = s0 + w * m / nm; box(S, e, s - 0.05, s + 0.05, 0, 0.16, f0.base + 0.26, fN.top, C.trang, 1); }
    });
    if (zone !== 'C' && e.npy > 0.5 && e.L > 6) {                            // khung bo trang mong o dau thap, theo anh phoi canh
      var g0 = f0.i, g1 = fN.i;
      pillRuns(e.id, 0).forEach(function (r) {
        var i0 = Math.max(r[0], g0), i1 = Math.min(r[1], g1); if (i1 - i0 < 2) return;
        plate(e, 0.2, e.L - 0.2, opts.floors[i0].base + 0.12, opts.floors[i1].top - 0.12, 0.42, C.kemSang, true, 1, 0.2);
      });
    }
    if (zone === 'C') { var band = dayDen(e, fls); if (band && band[1] - band[0] > 1) fls.forEach(function (f) { glassQuad(e, band[0], band[1], 0.2, f.base, f.top, C.giuaToi, 0, 0); }); }
  }

  /* ---- mat ngoai theo tung can (data/mat-ngoai.json, cong-cu/mat-ngoai/): vien chi gom canh thang truc tung khu,
          moi canh chia doan tuong / kinh / logia dung theo mat bang CDT, vach chia can o cho doi can ----
     Moi tang: tuong dac o doan tuong; kinh sat san toi tran co song dung o doan kinh; logia lui vao dung do sau tren ban ve
     (kinh cua phia sau, hai vach ben, san, tran, lan can kinh phia truoc). Dai san mong moi tang chay suot mat ngoai. */
  /* mau mat ngoai theo tung can: do lai tu anh phoi canh CDT (nguon/phoi-canh-ngay-2000.webp) o cung vung:
     tuong thap kem nhat, khoi giua nau xam, khung cua nhom sang, kinh xanh xam sang, logia toi, dai san va khung bo trang kem,
     vach chia can nau xam (cac soc doc toi tren anh). Neu mat-tien.json co khoi_toa.mau.mat_can thi lay mau o do. */
  var mcP = pal.mat_can || {};
  var MC = {
    tuong: rgb(mcP.tuong || '#f8dbb0'), giua: rgb(mcP.giua || '#6c635c'), kinh: rgb(mcP.kinh || '#a6adb2'), kinhC: rgb(mcP.kinh_giua || '#7b8186'), kinhLogia: rgb(mcP.kinh_logia || '#4f5c67'),
    khung: rgb(mcP.khung || '#eeebe4'), logia: rgb(mcP.logia || '#8c7b6b'), sanLogia: rgb(mcP.san_logia || '#c2b29d'), tran: rgb(mcP.tran || '#b8ab9b'),
    dai: rgb(mcP.dai || '#fff7e8').map(function (v) { return v * 1.16; }), sanTuong: rgb('#a38c76'), sanVuon: rgb('#9a958c'), vach: rgb(mcP.vach || '#c4a989'), khe: rgb(mcP.khe || '#6e625a')
  };
  /* chau cay tren ban cong: chau tron 0,5 m va bui la tron min, lo len khoi lan can (anh phoi canh CDT co cay o ban cong) */
  var CHAU = rgb('#8b7f74'), gChau = new THREE.CylinderGeometry(0.25, 0.2, 0.5, 7, 1); gChau.rotateX(Math.PI / 2);
  var gBui = new THREE.SphereGeometry(1, 6, 4);
  function bui(b, x, y, z, r, sz, col) { var m = new THREE.Matrix4().makeScale(r, r, r * sz); m.setPosition(x, y, z); b.geo(gBui, m, col, 0, 0, 0); }
  function chauCay(e, s, d, z, k) {
    var c = e.W(s, d, z), m = new THREE.Matrix4().makeTranslation(c[0], c[1], z + 0.25);
    DT.geo(gChau, m, CHAU, 0, 0, 0);
    var r = 0.36 + 0.1 * hash(k, 3);
    bui(DT, c[0], c[1], z + 0.5 + r * 0.85, r, 1.25, hash(k, 7) < 0.55 ? C.cay : C.cayToi);
    if (hash(k, 11) < 0.5) { var c2 = e.W(s + (hash(k, 5) < 0.5 ? -0.28 : 0.28), d + 0.05, z); bui(DT, c2[0], c2[1], z + 0.62, 0.22, 1.1, C.cay); }
  }
  /* hang bui la tron doc mot doan canh (bon cay dai, mieng khe): thay cho khoi hop xanh */
  function hangBui(e, s0, s1, d, z, r, col, seed, sz) {
    var n = Math.max(1, Math.round((s1 - s0) / (r * 1.5)));
    for (var i = 0; i < n; i++) {
      var s = s0 + (s1 - s0) * (i + 0.5) / n, h = hash(seed + i, i * 3 + 1), w = e.W(s, d + (h - 0.5) * r * 0.4, 0), rr = r * (0.85 + 0.3 * h);
      bui(DT, w[0], w[1], z + rr * 0.6, rr, sz || 1, h < 0.5 ? col : vary(col, 0.86));
    }
  }
  /* vach chia can: gom theo vi tri tren mat bang, noi lien cac nhom tang roi dung mot lan tu tang thap nhat len tang cao nhat */
  var VACH = [];
  function vachThem(e, sv, z0, z1) {
    var p = e.W(sv, 0, 0);
    for (var i = 0; i < VACH.length; i++) { var q = VACH[i]; if (Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 0.12 && q.e.nx * e.nx + q.e.ny * e.ny > 0.98) { q.z.push([z0, z1]); return; } }
    VACH.push({ p: p, e: e, s: sv, z: [[z0, z1]] });
  }
  function vachDung() {
    VACH.forEach(function (q) {
      var z = q.z.sort(function (a, b) { return a[0] - b[0]; }), cur = null;
      z.forEach(function (r) { if (cur && r[0] <= cur[1] + 0.2) cur[1] = Math.max(cur[1], r[1]); else { if (cur) box(S, q.e, q.s - 0.15, q.s + 0.15, 0, 0.45, cur[0], cur[1], MC.vach, 0); cur = r.slice(); } });
      if (cur) box(S, q.e, q.s - 0.15, q.s + 0.15, 0, 0.45, cur[0], cur[1], MC.vach, 0);
    });
    VACH = [];
  }
  function facCan(e, fls, runs, vach, zone, chau) {
    var col = zone === 'K' ? MC.khe : (zone === 'C' ? MC.giua : MC.tuong), f0 = fls[0], fN = fls[fls.length - 1];
    var lo = runs.length ? runs : [[0, e.L, 'tuong']];
    lo.forEach(function (r, ri) {
      var s0 = Math.max(0, r[0]), s1 = Math.min(e.L, r[1]), w = s1 - s0; if (w < 0.05) return;
      fls.forEach(function (f, k) {
        var z0 = f.base, z1 = f.top, v = 0.97 + 0.05 * hash(e.id + ri, f.i === undefined ? k : f.i);
        if (r[2] === 'tuong' || w < 0.5) { S.quad(e.W(s0, 0, z0), e.W(s1, 0, z0), e.W(s1, 0, z1), e.W(s0, 0, z1), e.n3, vary(col, v), 0, 0, 0); return; }
        if (r[2] === 'kinh') {
          var zk0 = z0 + 0.22, zk1 = z1 - 0.18;
          F.o(e.W(s0, -0.08, zk0), e.W(s1, -0.08, zk0), e.W(s1, -0.08, zk1), e.W(s0, -0.08, zk1), e.n3, (zone === 'C' ? MC.kinhC : MC.kinh), w, zk1 - zk0, f.i === undefined ? k : f.i, 1, hash(e.id * 5 + ri, k));
          S.quad(e.W(s0, 0, zk1), e.W(s1, 0, zk1), e.W(s1, 0, z1), e.W(s0, 0, z1), e.n3, vary(col, v), 0, 0, 0);   // dam dau cua
          return;
        }
        // logia
        var dp = Math.min(2.2, Math.max(0.8, r[3] || 1.4));
        F.o(e.W(s0 + 0.05, -dp, z0 + 0.1), e.W(s1 - 0.05, -dp, z0 + 0.1), e.W(s1 - 0.05, -dp, z1 - 0.15), e.W(s0 + 0.05, -dp, z1 - 0.15), e.n3, MC.kinhLogia, w - 0.1, z1 - 0.25 - z0, f.i === undefined ? k : f.i, 2, hash(e.id * 7 + ri, k));   // cua kinh phia sau
        S.quad(e.W(s0, -dp, z0), e.W(s0, 0, z0), e.W(s0, 0, z1), e.W(s0, -dp, z1), [e.tx, e.ty, 0], MC.logia, 0, 0, 0);   // vach ben trai
        S.quad(e.W(s1, 0, z0), e.W(s1, -dp, z0), e.W(s1, -dp, z1), e.W(s1, 0, z1), [-e.tx, -e.ty, 0], vary(MC.logia, 0.94), 0, 0, 0); // vach ben phai
        S.quad(e.W(s0, -dp, z0 + 0.03), e.W(s1, -dp, z0 + 0.03), e.W(s1, 0, z0 + 0.03), e.W(s0, 0, z0 + 0.03), [0, 0, 1], MC.sanLogia, 0, 0, 0);   // san logia
        S.quad(e.W(s0, 0, z1 - 0.02), e.W(s1, 0, z1 - 0.02), e.W(s1, -dp, z1 - 0.02), e.W(s0, -dp, z1 - 0.02), [0, 0, -1], MC.tran, 0, 0, 0);   // tran logia
        F.o(e.W(s0 + 0.04, -0.04, z0 + 0.12), e.W(s1 - 0.04, -0.04, z0 + 0.12), e.W(s1 - 0.04, -0.04, z0 + 1.11), e.W(s0 + 0.04, -0.04, z0 + 1.11), e.n3, C.lan, w - 0.08, 0.99, f.i === undefined ? k : f.i, 3, 0);   // lan can kinh, tay vin, song dung (ve trong shader)
        if (w >= 1.2) (chau || []).forEach(function (sc, ci) {                // chau cay theo mau can (mau-mat-can.json): dat tren mat san ban cong
          if (sc > s0 + 0.2 && sc < s1 - 0.2) chauCay(e, sc, -Math.min(0.55, dp * 0.4), z0 + 0.24, e.id * 31 + ci * 7 + (f.i === undefined ? k : f.i) * 13);
        });
      });
    });
    /* dai san moi tang dung lien thanh tam san nho ra (sanLien), khong ve theo tung canh nua de goc nha khong bi rang cua */
    /* khung trang bo goc: khong dat ngau nhien nua, dat theo anh phoi canh CDT trong khungCDT() */
    (vach || []).forEach(function (sv) {                                          // vach chia can: go dung nho ra 0,45 m, dung lien mot lan o vachDung()
      if (sv < 0.3 || sv > e.L - 0.3) return;
      vachThem(e, sv, f0.base - 0.05, fN.top);
    });
  }
  function buildCan(MN, fls) {
    MN.vong.forEach(function (v) {
      var n = v.p.length;
      for (var i = 0; i < n; i++) {
        var e = Edge(v.p[i], v.p[(i + 1) % n], 9000 + i * 7 + (v.khu === 'B' ? 3 : 0));
        if (v.noi && v.noi[i]) continue;
        if (e.L < 0.6) { wallBase(e, fls, C.thap); continue; }
        var zone = e.pageX < K.vung_x_m.A_toi ? 'A' : (e.pageX > K.vung_x_m.B_tu ? 'B' : 'C');
        facCan(e, fls, v.mat[i] || [], v.vach[i] || [], zone);
      }
    });
  }

  function buildRing(ring, fls, mode, cutOpen, runsAll) {
    ring = ccw(ring); var n = ring.length;
    if (runsAll && runsAll.length !== n) runsAll = null;
    for (var i = 0; i < n; i++) {
      var p = ring[i], q = ring[(i + 1) % n], e = Edge(p, q, i * 7 + (mode.length * 13));
      if (cutOpen && cutOpen(e)) continue;
      if (e.L < 0.8) { wallBase(e, fls, C.thap); continue; }
      if (mode === 'de') { facDe(e, fls); continue; }
      var zone = e.pageX < K.vung_x_m.A_toi ? 'A' : (e.pageX > K.vung_x_m.B_tu ? 'B' : 'C');
      var khe = (zone === 'A' && e.npx > 0.7) || (zone === 'B' && e.npx < -0.7) || (zone === 'C' && Math.abs(e.npx) > 0.75);
      if (khe) facKhe(e, fls); else if (runsAll && runsAll[i] && runsAll[i].length) facExact(e, fls, runsAll[i], zone); else if (zone === 'C') { if (e.npy > 0.5 && e.L > 4) facWingFront(e, fls); else facWing(e, fls); } else if (e.npy > 0.5 && e.L > 6) facTowerFront(e, fls); else facTower(e, fls);
    }
  }
  function capRing(ring, z, col, b) {
    var sh = new THREE.Shape(ccw(ring).map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    var g = new THREE.ShapeGeometry(sh); var m = new THREE.Matrix4().makeTranslation(0, 0, z);
    b.geo(g, m, col, 0, 0, 0); g.dispose();
  }
  function parapet(ring, z, h, skip) {
    ring = ccw(ring); var n = ring.length;
    for (var i = 0; i < n; i++) {
      var e = Edge(ring[i], ring[(i + 1) % n], i); if (e.L < 0.5 || (skip && skip(e))) continue;
      box(RT, e, 0, e.L, -0.45, 0.1, z, z + h, C.kemSang, 1);
    }
  }
  function nearestFront(ringIn, minL) {   // canh mat truoc gan khe nhat
    var ring = ccw(ringIn), best = null, n = ring.length;
    for (var i = 0; i < n; i++) {
      var e = Edge(ring[i], ring[(i + 1) % n], i); if (e.L < minL || e.npy < 0.5) continue;
      var dx = kh[0] - e.px, dy = kh[1] - e.py, sc = dx * e.tx + dy * e.ty, dd = dx * e.nx + dy * e.ny;
      var dist = Math.abs(dd) + Math.max(0, -sc, sc - e.L); if (!best || dist < best.dist) best = { e: e, sc: sc, dist: dist };
    }
    return best;
  }

  /* ---- cac khoi theo nhom tang ---- */
  /* ---- toa do mat bang (page): x sang phai, y xuong (huong Landmark 81 = y duong) ---- */
  function pgyOf(p) { return p[0] * sP - p[1] * cP; }
  function pgxOf(p) { return p[0] * cP + p[1] * sP; }
  function pg2w(px, py) { return [px * cP + py * sP, px * sP - py * cP]; }
  function clipH(poly, sd, c) {
    var out = [], n = poly.length;
    for (var i = 0; i < n; i++) {
      var a = poly[i], b = poly[(i + 1) % n], fa = sd * (pgyOf(a) - c), fb = sd * (pgyOf(b) - c);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { var t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  function clipY(poly, y0, y1) { var o = ccw(poly); if (y0 > -1e8) o = clipH(o, 1, y0); if (y1 < 1e8) o = clipH(o, -1, y1); return o; }
  function yRange(poly) { var a = 1e9, b = -1e9; poly.forEach(function (p) { var y = pgyOf(p); a = Math.min(a, y); b = Math.max(b, y); }); return [a, b]; }
  var yA = yRange(K.vong_A), yB = yRange(K.vong_B);
  /* cac bac lui o dinh thap (UOC TINH theo mat bang tang 23-25): A lui dau Bac tu tang 25, dau Nam o tang 26; B lui dau Nam tu tang 24 va 25, dau Bac o tang 26 */
  var cA25 = yA[0] + 14, cA26 = yA[1] - 8, cB24 = yB[1] - 7, cB25 = yB[1] - 13, cB26 = yB[0] + 8;
  var ringA25 = clipY(K.vong_A, cA25, 1e9), ringA26 = clipY(ringA25, -1e9, cA26);
  var ringB24 = clipY(K.vong_B, -1e9, cB24), ringB25 = clipY(K.vong_B, -1e9, cB25), ringB26 = clipY(ringB25, cB26, 1e9);
  var f24 = fl('24');

  /* ---- dung khoi theo mat ngoai tung can (data/mat-ngoai.json) cho MOI tang, tu tang 1 den mai ----
     Truoc day tang 1-5 dung vien de lam muot (+0,8 m), tang 12A va 24-26 dung vien tho vong_A / vong_B / vong_canh,
     nen tai cac tang do mat ngoai bi gay, lech, phinh ra so voi tang dien hinh. Nay tat ca dung chung mot vien:
       tang 1      : tang tret thuong mai, kinh cao, cot kem, sanh giua am vang co mai vom cong (theo anh phoi canh CDT)
       tang 2-5    : mat ngoai nhu tang dien hinh (UOC TINH: chua co mat bang tang 2-5), dai kem day o mep tren tang 5
       tang 12A    : vuon treo, kinh lui vao 1,6 m, lan can kinh va bon cay o mep
       tang 24-26  : cung vien do, cat bot theo cac bac lui UOC TINH (cA25, cA26, cB24, cB25, cB26) */
  var nhomDe = floorsRange('1', '5'), nhomThan1 = floorsRange('7', '12'), f12A = fl('12A'), nhomThan2 = floorsRange('14', '23');
  var nhomDe2 = floorsRange('2', '5'), f1 = fl('1'), f5 = fl('5');
  var XAC = -22.0;                                        // ranh thap A / canh noi tren vong AC (toa do mat bang x, met)
  var MN = opts.matNgoai, vAC = null, vB = null;
  MN.vong.forEach(function (v) { if (v.khu === 'B') vB = v; else vAC = v; });
  function clipHalf(poly, f) {
    var out = [], n = poly.length;
    for (var i = 0; i < n; i++) {
      var a = poly[i], b = poly[(i + 1) % n], fa = f(a), fb = f(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { var t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out.filter(function (p, i) { var q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01; });
  }
  function clipRect(ring, x0, x1, y0, y1) {
    var o = ccw(ring);
    if (x0 > -1e8 && o.length) o = clipHalf(o, function (p) { return pgxOf(p) - x0; });
    if (x1 < 1e8 && o.length) o = clipHalf(o, function (p) { return x1 - pgxOf(p); });
    if (y0 > -1e8 && o.length) o = clipHalf(o, function (p) { return pgyOf(p) - y0; });
    if (y1 < 1e8 && o.length) o = clipHalf(o, function (p) { return y1 - pgyOf(p); });
    return o;
  }
  function xRange(z) { return z === 'A' ? [-1e9, XAC] : (z === 'C' ? [XAC, 1e9] : [-1e9, 1e9]); }
  function zoneRing(z, y0, y1) { var xr = xRange(z); return clipRect((z === 'B' ? vB : vAC).p, xr[0], xr[1], y0 === undefined ? -1e9 : y0, y1 === undefined ? 1e9 : y1); }
  /* phan giu lai cua moi khu o tung tang (khoang toa do mat bang y), null = khu do khong co tang nay */
  function keepY(ten, z) {
    if (ten === '26') return null;                       // mat bang tien ich tang 26 CDT: san mai, ho boi, vuon (khong co tang kin)
    return [-1e9, 1e9];                                   // tang 23, 24, 25 CDT ve du can; tang 25 bo can A07 (xem bo25)
  }
  /* tang 25 (mat bang CDT): vi tri can A07 (dau Bac thap A) la vuon, khong co can */
  var kxL = 111320 * Math.cos(lat0 * Math.PI / 180);
  var A07 = null;
  ((opts.canDH && opts.canDH.features) || []).forEach(function (f) { if (f.properties.ma === 'A07') A07 = ccw(f.geometry.coordinates[0].map(function (p) { return [(p[0] - lon0) * kxL, (p[1] - lat0) * 111320]; })).slice(0, -1); });
  if (A07 && A07.length > 2) { var a0 = A07[0], aN = A07[A07.length - 1]; if (Math.hypot(a0[0] - aN[0], a0[1] - aN[1]) < 1e-6) A07.pop(); }
  function trongDa(p, poly) { var c = false, n = poly.length; for (var i = 0, j = n - 1; i < n; j = i++) { var a = poly[i], b = poly[j]; if (((a[1] > p[1]) !== (b[1] > p[1])) && (p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0])) c = !c; } return c; }
  function boVung(ten) { return ten === '25' && A07 ? A07 : null; }
  /* khe giua thap va khoi giua (4 khe, Nam va Bac o hai dau khoi giua), toa do mat bang (page x, y), lay tu cac dinh vien
     mat-ngoai.json quanh cho noi. Anh phoi canh CDT: khe toi, moi tang co bon cay rủ o mieng khe. mieng: canh y cua mieng khe */
  var KHE = [{ x: [-24.6, -18.6], y: [3.0, 11.6], mieng: 11.6 }, { x: [-25.2, -20.3], y: [-6.0, 1.8], mieng: -6.0 },
             { x: [20.4, 26.0], y: [-1.6, 5.6], mieng: 5.6 }, { x: [18.9, 25.0], y: [-11.0, -3.8], mieng: -11.0 }];
  function trongKhe(p) { var x = pgxOf(p), y = pgyOf(p); return KHE.some(function (k) { return x > k.x[0] && x < k.x[1] && y > k.y[0] && y < k.y[1]; }); }
  var A01 = null;
  ((opts.canDH && opts.canDH.features) || []).forEach(function (f) { if (f.properties.ma === 'A01') A01 = f.geometry.coordinates[0].map(function (p) { return [(p[0] - lon0) * kxL, (p[1] - lat0) * 111320]; }); });
  var uA = (function () { var t = -38.25 * Math.PI / 180; return [Math.sin(t), Math.cos(t)]; })();
  function laMatA01(e, mid) { return A01 && (-e.nx * uA[0] - e.ny * uA[1]) > 0.9 && trongDa([mid[0] - e.nx * 1.6, mid[1] - e.ny * 1.6], A01); }
  function subRuns(runs, s0, s1) {
    var o = []; (runs || []).forEach(function (r) { var a = Math.max(r[0], s0), b = Math.min(r[1], s1); if (b - a > 0.02) o.push([a - s0, b - s0, r[2], r[3]]); });
    return o;
  }
  function runsKin(L) { return L > 2.4 ? [[0, 0.6, 'tuong'], [0.6, L - 0.6, 'kinh'], [L - 0.6, L, 'tuong']] : [[0, L, 'tuong']]; }

  /* tang tret: kinh cao sat dat, cot kem, dai kem tren dau; sanh giua (khoi canh noi, mat Nam) den vang am va mai vom cong */
  var sanhE = null;
  (function () {
    var n = vAC.p.length, kx = kh[0], ky = kh[1];
    for (var i = 0; i < n; i++) {
      var e = Edge(vAC.p[i], vAC.p[(i + 1) % n], 9000 + i * 7); if (e.L < 14 || e.npy < 0.5 || e.pageX < XAC) continue;
      var dx = kx - e.px, dy = ky - e.py, sc = dx * e.tx + dy * e.ty, dd = Math.abs(dx * e.nx + dy * e.ny) + Math.max(0, -sc, sc - e.L);
      if (!sanhE || dd < sanhE.dd) { var scc = Math.max(9, Math.min(e.L - 9, sc)); sanhE = { id: e.id, dd: dd, P: e.W(scc, 0, 0), n: [e.nx, e.ny], hw: Math.min(9, e.L / 2 - 0.5) }; }
    }
  })();
  function facTret(e, f, zone, tang2) {
    var z0 = f.base, z1 = f.top, L = e.L, col = zone === 'C' ? MC.giua : MC.tuong;
    S.quad(e.W(0, 0, z0), e.W(L, 0, z0), e.W(L, 0, z1), e.W(0, 0, z1), e.n3, col, 0, 0, 0);
    if (L < 1.2) return;
    if (tang2) {                                                            // tang 2 thuong mai: kinh cao, cot kem, dai san kem
      var n2 = Math.max(1, Math.round(L / 4.2)), b2 = L / n2;
      for (var k = 0; k < n2; k++) {
        F.o(e.W(k * b2 + 0.25, -0.06, z0 + 0.35), e.W(k * b2 + b2 - 0.25, -0.06, z0 + 0.35), e.W(k * b2 + b2 - 0.25, -0.06, z1 - 0.35), e.W(k * b2 + 0.25, -0.06, z0 + 0.35 + (z1 - z0 - 0.7)), e.n3, MC.kinh, b2 - 0.5, z1 - z0 - 0.7, f.i, 1, hash(e.id, k));
        box(S, e, k * b2 - 0.16, k * b2 + 0.16, 0, 0.3, z0, z1, MC.dai, 1);
      }
      box(S, e, 0, L, 0, 0.2, z0 - 0.05, z0 + 0.35, MC.dai, 1);
      return;
    }
    var sanh = false;
    if (sanhE && e.nx * sanhE.n[0] + e.ny * sanhE.n[1] > 0.99) {          // canh trung canh sanh (theo vi tri, khong theo so hieu canh)
      var qx = sanhE.P[0] - e.px, qy = sanhE.P[1] - e.py, dn = Math.abs(qx * e.nx + qy * e.ny), sl = qx * e.tx + qy * e.ty;
      if (dn < 0.6 && sl > 2 && sl < L - 2) { sanh = true; sanhE.sc = Math.max(sanhE.hw, Math.min(L - sanhE.hw, sl)); }
    }
    var nb = Math.max(1, Math.round(L / 4.2)), bw = L / nb;
    for (var b = 0; b < nb; b++) {
      var s = b * bw, mid = s + bw / 2, warm = sanh ? Math.abs(mid - sanhE.sc) < sanhE.hw + 6 : (e.npy > 0.5 && L > 3);   // anh ngay CDT: tang tret mat Nam den vang am
      glassQuad(e, s + 0.2, s + bw - 0.2, 0.06, z0 + 0.15, z1 - 1.0, warm ? C.sanh : C.kinhTret, hash(e.id, b), warm ? 2 : 0);
      box(S, e, s - 0.16, s + 0.16, 0, 0.3, z0, z1 - 0.9, MC.dai, 1);
    }
    box(S, e, 0, L, 0, 0.45, z1 - 0.95, z1 - 0.2, MC.dai, 1);
    if (sanh) {                                                             // mai vom cong o sanh giua
      var hw = sanhE.hw, sc = sanhE.sc, N = 16, zA = z1 - 1.5, rise = 1.4, dd = 2.2;
      for (var i = 0; i < N; i++) {
        var sa = sc - hw + 2 * hw * i / N, sb = sc - hw + 2 * hw * (i + 1) / N;
        var za = zA + rise * (1 - Math.pow((sa - sc) / hw, 2)), zb = zA + rise * (1 - Math.pow((sb - sc) / hw, 2));
        S.quad(e.W(sa, dd, za), e.W(sb, dd, zb), e.W(sb, dd, zb + 0.45), e.W(sa, dd, za + 0.45), e.n3, MC.dai, 0, 0, 1);
        S.quad(e.W(sa, 0.3, za + 0.45), e.W(sa, dd, za + 0.45), e.W(sb, dd, zb + 0.45), e.W(sb, 0.3, zb + 0.45), [0, 0, 1], MC.dai, 0, 0, 1);
        S.quad(e.W(sa, dd, za), e.W(sa, 0.3, za), e.W(sb, 0.3, zb), e.W(sb, dd, zb), [0, 0, -1], vary(MC.dai, 0.8), 0, 0, 1);
      }
    }
  }
  /* ---- mat khoi de tung tang 2-6 theo anh phoi canh ngay CDT (dau Nam thap A, thap B va khoi giua):
       thap: tuong be, cua so theo nhip ~3 m; tang 2 va 3 co tam lam go nau dung xen giua cac o cua; dai san trang moi tang
       khoi giua: tuong nau xam, o kinh lon theo nhip ~3 m
     Chi tiet tung tang dung tren tung canh, khong phu ca khoi. */
  var GO = rgb('#cc8a4c'), KINH_DE = rgb('#3a3f43');
  function facDe2(e, f, zone) {
    var z0 = f.base, z1 = f.top, L = e.L, giua = zone === 'C' || zone === 'K', col = zone === 'K' ? MC.khe : (giua ? MC.giua : rgb('#7b6b5a'));
    S.quad(e.W(0, 0, z0), e.W(L, 0, z0), e.W(L, 0, z1), e.W(0, 0, z1), e.n3, col, 0, 0, 0);
    /* dai san: sanLien */
    if (L < 1.6) return;
    var nb = Math.max(1, Math.round(L / 3.0)), bw = L / nb, lam = !giua;
    for (var b = 0; b < nb; b++) {
      var s0 = b * bw, s1 = s0 + bw;
      if (giua) { F.o(e.W(s0 + 0.2, 0.04, z0 + 0.45), e.W(s1 - 0.2, 0.04, z0 + 0.45), e.W(s1 - 0.2, 0.04, z1 - 0.3), e.W(s0 + 0.2, 0.04, z0 + 0.45 + (z1 - 0.75 - z0)), e.n3, KINH_DE, bw - 0.4, z1 - z0 - 0.75, f.i, 1, hash(e.id, b)); continue; }
      if (lam && b % 2 === 1) {                                                    // tam lam go: kinh toi phia sau, thanh go dung ve tren card do hoa (chat 4)
        box(S, e, s0 + 0.15, s1 - 0.15, 0, 0.16, z0 + 0.22, z0 + 0.3, MC.dai, 1);   // bau khung lam (day that, dong mep duoi)
        S.quad(e.W(s0 + 0.15, 0, z0 + 0.3), e.W(s0 + 0.15, 0.06, z0 + 0.3), e.W(s0 + 0.15, 0.06, z1 - 0.1), e.W(s0 + 0.15, 0, z1 - 0.1), [-e.tx, -e.ty, 0], vary(GO, 0.8), 0, 0, 0);   // dong hai mep ben
        S.quad(e.W(s1 - 0.15, 0.06, z0 + 0.3), e.W(s1 - 0.15, 0, z0 + 0.3), e.W(s1 - 0.15, 0, z1 - 0.1), e.W(s1 - 0.15, 0.06, z1 - 0.1), [e.tx, e.ty, 0], vary(GO, 0.8), 0, 0, 0);
        F.o(e.W(s0 + 0.15, 0.06, z0 + 0.3), e.W(s1 - 0.15, 0.06, z0 + 0.3), e.W(s1 - 0.15, 0.06, z1 - 0.1), e.W(s0 + 0.15, 0.06, z1 - 0.1), e.n3, GO, bw - 0.3, z1 - 0.4 - z0, f.i, 4, hash(e.id, b));
        continue;
      }
      var w = Math.min(2.4, bw - 0.5), c = s0 + bw / 2;                            // o cua so
      F.o(e.W(c - w / 2, 0.04, z0 + 0.75), e.W(c + w / 2, 0.04, z0 + 0.75), e.W(c + w / 2, 0.04, z1 - 0.45), e.W(c - w / 2, 0.04, z1 - 0.45), e.n3, KINH_DE, w, z1 - z0 - 1.2, f.i, 1, hash(e.id * 3, b));
    }
  }
  /* tang 12A vuon treo: kinh lui vao, san, tran, dam tran kem, cot o goc va o vach chia can, lan can kinh va bon cay o mep ngoai */
  function fac12A(e, f, vach, zone) {
    var z0 = f.base, z1 = f.top, L = e.L, col = zone === 'C' ? MC.giua : MC.tuong;
    if (L < 1.4) { S.quad(e.W(0, 0, z0), e.W(L, 0, z0), e.W(L, 0, z1), e.W(0, 0, z1), e.n3, col, 0, 0, 0); return; }
    var dp = 0.6, zt = z1 - 0.2;                                            // anh phoi canh CDT: tang 12A khoi giua chi la mot vach lan can mong, kinh phia sau nhu cac tang khac
    F.o(e.W(0, -dp, z0 + 0.1), e.W(L, -dp, z0 + 0.1), e.W(L, -dp, zt), e.W(0, -dp, zt), e.n3, MC.kinh, L, zt - z0 - 0.1, f.i, 1, hash(e.id, 12));
    S.quad(e.W(0, -dp, z0 + 0.03), e.W(L, -dp, z0 + 0.03), e.W(L, 0, z0 + 0.03), e.W(0, 0, z0 + 0.03), [0, 0, 1], MC.sanLogia, 0, 0, 0);
    S.quad(e.W(0, 0, zt), e.W(L, 0, zt), e.W(L, -dp, zt), e.W(0, -dp, zt), [0, 0, -1], MC.tran, 0, 0, 0);
    S.quad(e.W(0, 0, zt), e.W(L, 0, zt), e.W(L, 0, z1), e.W(0, 0, z1), e.n3, MC.dai, 0, 0, 1);
    S.quad(e.W(0, -dp, z0), e.W(0, 0, z0), e.W(0, 0, z1), e.W(0, -dp, z1), [e.tx, e.ty, 0], col, 0, 0, 0);
    S.quad(e.W(L, 0, z0), e.W(L, -dp, z0), e.W(L, -dp, z1), e.W(L, 0, z1), [-e.tx, -e.ty, 0], col, 0, 0, 0);
    box(S, e, 0, 0.35, -dp, 0, z0, zt, MC.dai, 1); box(S, e, L - 0.35, L, -dp, 0, z0, zt, MC.dai, 1);
    (vach || []).forEach(function (sv) {                                    // vach chia can chay lien qua tang 12A (cung mau, cung co voi cac tang khac)
      if (sv > 0.6 && sv < L - 0.6) { box(S, e, sv - 0.15, sv + 0.15, -dp, 0, z0, zt, MC.vach, 0); vachThem(e, sv, z0 - 0.05, z1); }
    });
    F.o(e.W(0.04, -0.04, z0 + 0.12), e.W(L - 0.04, -0.04, z0 + 0.12), e.W(L - 0.04, -0.04, z0 + 1.25), e.W(0.04, -0.04, z0 + 1.25), e.n3, C.lan, L - 0.08, 1.13, f.i, 3, 0.9);   // nap go nau (anh phoi canh ngay) ve trong shader
    var nb = Math.max(1, Math.round(L / 2.4)), bw = L / nb;
    for (var b = 0; b < nb; b++) {                                           // bon cay deu theo nhip, nhu anh phoi canh CDT
      box(S, e, b * bw + 0.25, b * bw + bw - 0.25, -1.0, -0.15, z0, z0 + 0.55, MC.dai, 1);
      hangBui(e, b * bw + 0.4, b * bw + bw - 0.4, -0.58, z0 + 0.5, 0.36, C.cay, e.id * 7 + b * 5 + f.i, 1.15);
    }
  }
  /* dung mot nhom tang co cung khoang giu lai; kieu: 'can' (mat ngoai tung can), 'tret', '12A' */

  /* ---- san vuon tang 23-25 (data/san-vuon.json: mat bang 23, 24, 25 da dang ky vao mat bang dien hinh, sai so moc 0,4-0,5 m; da giac doc bang mat nen la UOC TINH ~1 m).
     Moi san vuon thanh mot hinh chu nhat theo truc thap, keo dai ra ngoai dau thap: tu tang co san vuon tro len, phan thap trong hinh nay bi cat (lui vao). ---- */
  var SVD = [{ ma: 'A01', t: 'A', tang: '23', p: [[-25.41, -42.21], [-16.93, -37.47], [-15.31, -40.38], [-21.76, -43.99], [-24.32, -44.14]], jac: 1 },
    { ma: 'A02', t: 'A', tang: '23', p: [[-16.93, -37.47], [-7.08, -31.97], [-6.0, -33.9], [-7.23, -35.87], [-15.31, -40.38]], jac: 1 },
    { ma: 'B07', t: 'B', tang: '23', p: [[53.52, 0.42], [62.71, 7.68], [64.87, 5.71], [64.25, 3.03], [55.78, -1.71]], jac: 1 },
    { ma: 'A06', t: 'A', tang: '24', p: [[-57.2, 1.97], [-52.32, 5.97], [-51.26, 4.45], [-49.65, 5.56], [-46.43, 1.31], [-47.59, 0.34], [-47.05, -0.63], [-50.05, -2.84], [-52.39, -4.35]], jac: 1 },
    { ma: 'B08', t: 'B', tang: '24', p: [[44.51, -4.62], [47.27, -3.29], [48.91, -1.1], [50.32, 0.75], [52.79, 1.07], [54.53, -1.67], [52.27, -5.59], [48.81, -6.99], [47.37, -7.27]], jac: 1 },
    { ma: 'B06', t: 'B', tang: '25', p: [[50.34, 8.54], [57.39, 12.48], [62.04, 8.29], [57.77, 2.82], [56.14, 3.68], [55.11, 3.03], [50.24, 5.94]], jac: 1 }];
  var SVAX = { A: [-0.6196, 0.7849], B: [0.7837, -0.6212] }, SVU0 = { A: 9.7, B: 16.6 };
  var SVR = SVD.map(function (g, gi) {
    var ax = SVAX[g.t], wx = [-ax[1], ax[0]], u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9, cu = 0, cw = 0;
    g.p.forEach(function (q) { var u = q[0] * ax[0] + q[1] * ax[1], w = q[0] * wx[0] + q[1] * wx[1]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); cu += u; cw += w; });
    cu /= g.p.length; cw /= g.p.length; var plus = cu > SVU0[g.t], f = fl(g.tang);
    return { ma: g.ma, t: g.t, ax: ax, wx: wx, f: f, fi: f.i, plus: plus, u0: plus ? u0 : u0 - 10, u1: plus ? u1 + 10 : u1, w0: w0 - 0.3, w1: w1 + 0.3, cu: cu, cw: cw, uIn: plus ? u0 : u1, uOut: plus ? u1 : u0, seed: 600 + gi * 17 };
  });
  function rU(r, p) { return p[0] * r.ax[0] + p[1] * r.ax[1]; }
  function rW(r, p) { return p[0] * r.wx[0] + p[1] * r.wx[1]; }
  function rXY(r, u, w) { return [u * r.ax[0] + w * r.wx[0], u * r.ax[1] + w * r.wx[1]]; }
  function inR(r, p) { var u = rU(r, p), w = rW(r, p); return u >= r.u0 && u <= r.u1 && w >= r.w0 && w <= r.w1; }
  function inAny(rs, p) { for (var k = 0; k < rs.length; k++) if (inR(rs[k], p)) return true; return false; }
  function svAt(fi, strict, t) { return SVR.filter(function (r) { return (strict ? r.fi < fi : r.fi <= fi) && (!t || r.t === t); }); }
  function tru(ring, rs) {                      /* ring tru cac hinh chu nhat: 4 manh khong chong len nhau */
    var pcs = [ccw(ring)];
    rs.forEach(function (r) {
      var nx = [];
      pcs.forEach(function (q) {
        var a = clipHalf(q, function (p) { return r.w0 - rW(r, p); }), b = clipHalf(q, function (p) { return rW(r, p) - r.w1; });
        var m = clipHalf(clipHalf(q, function (p) { return rW(r, p) - r.w0; }), function (p) { return r.w1 - rW(r, p); });
        nx.push(a, b, clipHalf(m, function (p) { return r.u0 - rU(r, p); }), clipHalf(m, function (p) { return rU(r, p) - r.u1; }));
      });
      pcs = nx.filter(function (q) { return q.length > 2; });
    });
    return pcs;
  }
  function trongR(ring, r) {                    /* phan ring nam trong hinh chu nhat */
    var m = clipHalf(clipHalf(ccw(ring), function (p) { return rW(r, p) - r.w0; }), function (p) { return r.w1 - rW(r, p); });
    return m.length ? clipHalf(clipHalf(m, function (p) { return rU(r, p) - r.u0; }), function (p) { return r.u1 - rU(r, p); }) : [];
  }
  function keptIv(e0, a, b, rs) {                /* cac doan canh con lai sau khi bo phan nam trong hinh chu nhat (lay mau 0,2 m) */
    var out = [], cur = null, st = 0.2;
    for (var s = a; s < b - 1e-6; s += st) {
      var s2 = Math.min(b, s + st), sm = (s + s2) / 2, pt = [e0.px + e0.tx * sm - e0.nx * 1.6, e0.py + e0.ty * sm - e0.ny * 1.6];
      if (inAny(rs, pt)) continue;
      if (cur && Math.abs(cur[1] - s) < 1e-6) cur[1] = s2; else { cur = [s, s2]; out.push(cur); }
    }
    return out;
  }
  function svTang(fls) {                         /* nhom tang theo tap hop hinh chu nhat dang hoat dong (tang >= tang san vuon) */
    var gr = [];
    fls.forEach(function (f) {
      var rs = svAt(f.i, false), key = rs.map(function (r) { return r.ma; }).join();
      if (gr.length && gr[gr.length - 1].key === key) gr[gr.length - 1].fls.push(f); else gr.push({ key: key, rs: rs, fls: [f] });
    });
    return gr;
  }
  function svTuong(f, rs, all) {                 /* tuong ngan o ranh hinh chu nhat, quay mat ra san vuon */
    rs.forEach(function (r, ri) {
      var ringW = r.t === 'B' ? vB.p : vAC.p, uI = r.plus ? r.u0 : r.u1, C4 = [[r.u0, r.w0], [r.u0, r.w1], [r.u1, r.w1], [r.u1, r.w0]];
      var order = [[0, 1], [1, 2], [2, 3], [3, 0]];
      order.forEach(function (o, oi) {
        var a = rXY(r, C4[o[0]][0], C4[o[0]][1]), b = rXY(r, C4[o[1]][0], C4[o[1]][1]), e = Edge(a, b, 8700 + ri * 9 + oi), st = 0.3, cur = null, iv = [];
        for (var s = 0; s < e.L - 1e-6; s += st) {
          var s2 = Math.min(e.L, s + st), sm = (s + s2) / 2, pt = [e.px + e.tx * sm - e.nx * 0.6, e.py + e.ty * sm - e.ny * 0.6];
          var ok = trongDa(pt, ringW) && !inAny(all, pt);
          if (!ok) continue;
          if (cur && Math.abs(cur[1] - s) < 1e-6) cur[1] = s2; else { cur = [s, s2]; iv.push(cur); }
        }
        iv.forEach(function (q) { if (q[1] - q[0] < 0.8) return; var e2 = Edge(e.W(q[0], 0, 0), e.W(q[1], 0, 0), e.id + 1); facCan(e2, [f], runsKin(e2.L), [], r.t); });
      });
    });
  }
  function svCay(x, y, z, k, a) { cayTo(DT, x, y, z, k, a, 0.8); }
  function sanVuon(r) {                          /* san, bon cay mep, cay, ho jacuzzi */
    var ringW = r.t === 'B' ? vB.p : vAC.p, z = r.f.base + 0.27, i;
    trongR(ringW, r).forEach(function (q) { capRing(q, z, MC.sanVuon, S); });
    var n = ringW.length, rg = ccw(ringW);
    for (i = 0; i < n; i++) {
      var e = Edge(rg[i], rg[(i + 1) % n], 9300 + i); if (e.L < 0.8) continue;
      var iv = [], cur = null;
      for (var s = 0; s < e.L - 1e-6; s += 0.25) {
        var s2 = Math.min(e.L, s + 0.25), sm = (s + s2) / 2, pt = [e.px + e.tx * sm - e.nx * 0.5, e.py + e.ty * sm - e.ny * 0.5];
        if (!inR(r, pt) || !inR(r, [e.px + e.tx * sm, e.py + e.ty * sm])) continue;
        if (cur && Math.abs(cur[1] - s) < 1e-6) cur[1] = s2; else { cur = [s, s2]; iv.push(cur); }
      }
      iv.forEach(function (q, qi) {
        if (q[1] - q[0] < 1.0) return;
        box(DT, e, q[0] + 0.1, q[1] - 0.1, -1.05, -0.12, z, z + 0.55, MC.dai, 1);
        box(DT, e, q[0] + 0.2, q[1] - 0.2, -0.95, -0.22, z + 0.55, z + 0.72, C.vuon, 0);
        for (var t = q[0] + 1.0; t < q[1] - 0.8; t += 3.3) { var w = e.W(t, -0.58, z); svCay(w[0], w[1], z + 0.7, r.seed + i, t + qi); }
      });
    }
    var uJ = r.uOut + (r.plus ? -2.7 : 2.7), jx = Edge(rXY(r, uJ, r.cw - 1.9), rXY(r, uJ, r.cw + 1.9), 9400 + r.seed);   /* ho jacuzzi: vi tri/kich thuoc UOC TINH theo ban ve CDT (hinh chu nhat bo goc ~3,2 x 2,4 m) */
    box(DT, jx, 0, 3.8, -1.5, 1.5, z, z + 0.5, MC.dai, 1);
    box(DT, jx, 0.3, 3.5, -1.2, 1.2, z + 0.5, z + 0.58, rgb('#56b7dc'), 0.5);
  }
  function buildTang(fls0, kieu) {
    svTang(fls0).forEach(function (gp) { buildTangG(gp.fls, kieu, gp.rs); });
  }
  function buildTangG(fls, kieu, rects) {
    var ten = fls[0].ten;
    MN.vong.forEach(function (v) {
      var n = v.p.length;
      for (var i = 0; i < n; i++) {
        var p = v.p[i], q = v.p[(i + 1) % n], e0 = Edge(p, q, 9000 + i * 7 + (v.khu === 'B' ? 3 : 0));
        var z = v.khu === 'B' ? 'B' : (e0.pageX < XAC ? 'A' : 'C');
        if (v.noi && v.noi[i]) {                                           // canh tiep giap thap B / canh noi: chi lo ra khi canh noi khong co tang nay
          if (v.khu === 'B' && !keepY(ten, 'C') && keepY(ten, 'B')) facCan(e0, fls, runsKin(e0.L), [], 'B');
          continue;
        }
        var ky = keepY(ten, z); if (!ky) continue;
        var bv = boVung(ten); if (bv && trongDa([(p[0] + q[0]) / 2 - e0.nx * 1.6, (p[1] + q[1]) / 2 - e0.ny * 1.6], bv)) continue;   // vien can lui vao ~1 m so voi mat ngoai
        var ya = pgyOf(p), yb = pgyOf(q), s0 = 0, s1 = e0.L;
        if (Math.abs(yb - ya) < 1e-6) { if (ya < ky[0] || ya > ky[1]) continue; }
        else {
          var ta = (ky[0] - ya) / (yb - ya) * e0.L, tb = (ky[1] - ya) / (yb - ya) * e0.L;
          s0 = Math.max(0, Math.min(ta, tb)); s1 = Math.min(e0.L, Math.max(ta, tb));
        }
        var emit = function (s0, s1) {
        var z = zOuter;
        if (s1 - s0 < 0.05) return;
        var full = s0 < 1e-4 && s1 > e0.L - 1e-4;
        var e = full ? e0 : Edge(e0.W(s0, 0, 0), e0.W(s1, 0, 0), e0.id);
        var runs = full ? (v.mat[i] || []) : subRuns(v.mat[i], s0, s1);
        var vach = (v.vach[i] || []).map(function (sv) { return sv - s0; }).filter(function (sv) { return sv > 0 && sv < e.L; });
        var chau = ((v.chau && v.chau[i]) || []).map(function (sv) { return sv - s0; }).filter(function (sv) { return sv > 0 && sv < e.L; });
        if (!runs.length) runs = [[0, e.L, 'tuong']];
        var mid = [(e.px + e.W(e.L, 0, 0)[0]) / 2, (e.py + e.W(e.L, 0, 0)[1]) / 2];
        if (trongKhe(mid)) { if (kieu === 'vp' || kieu === 'tret') return; z = 'K'; }   // khoi de: khe bi lap kin (anh CDT), ve mat chan khe rieng                                                    // khe noi thap va khoi giua: mau toi nhu anh CDT
        else if (kieu === 'can' && laMatA01(e, mid)) runs = [[0, e.L, 'kinh']];     // anh CDT: mat Nam can A01 la vach kinh suot
        if (kieu === 'vp') runs = runs.map(function (r) { return r[2] === 'logia' ? [r[0], r[1], 'kinh'] : r; });   // tang van phong: khong co logia, mat kinh phang
        if (kieu === 'tret') facTret(e, fls[0], z);
        else if (kieu === 'vp') fls.forEach(function (ff) { facDe2(e, ff, z); });
        else if (kieu === '12A' && z === 'C') fac12A(e, fls[0], vach, z);    // CDT tang 12A: khoi giua la vuon canh quan
        else facCan(e, fls, runs, vach, z, chau);                            // thap A, B tang 12A van la can ho
        };
        var zOuter = z;
        if (!rects.length) emit(s0, s1); else keptIv(e0, s0, s1, rects).forEach(function (q) { emit(Math.max(s0, q[0]), Math.min(s1, q[1])); });
      }
    });
    if (kieu !== 'can' && kieu !== 'vp') return;
    if (rects.length) fls.forEach(function (f) { svTuong(f, rects.filter(function (r) { return r.fi <= f.i; }), rects); });
    var bv = boVung(ten);
    if (bv) for (var bi = 0; bi < bv.length; bi++) {                     // tuong ngan giua vuon A07 va phan con lai cua tang
      var pa = bv[bi], pb = bv[(bi + 1) % bv.length], e1 = Edge(pb, pa, 8600 + bi), mx = (pa[0] + pb[0]) / 2, my = (pa[1] + pb[1]) / 2;
      if (e1.L < 0.3 || !trongDa([mx - e1.nx * 0.4, my - e1.ny * 0.4], vAC.p)) continue;
      facCan(e1, fls, runsKin(e1.L), [], 'A');
    }
    /* mat cat o cac bac lui: tuong kinh doc duong cat (y) va doc ranh thap A / canh noi (x) khi canh noi khong co tang nay */
    ['A', 'B'].forEach(function (z) {
      var ky = keepY(ten, z); if (!ky) return;
      var ring = (z === 'B' ? vB : vAC).p.map(function (p) { return [pgxOf(p), pgyOf(p)]; }), xr = xRange(z), id = 8000 + (z === 'B' ? 500 : 0);
      function lineIn(axis, c, r0, r1) {
        var xs = [], m = ring.length;
        for (var i = 0; i < m; i++) {
          var a = ring[i], b = ring[(i + 1) % m], ka = axis === 'y' ? a[1] : a[0], kb = axis === 'y' ? b[1] : b[0];
          if ((ka - c) * (kb - c) < 0) { var t = (c - ka) / (kb - ka); xs.push(axis === 'y' ? a[0] + (b[0] - a[0]) * t : a[1] + (b[1] - a[1]) * t); }
        }
        xs.sort(function (a, b) { return a - b; }); var out = [];
        for (var j = 0; j + 1 < xs.length; j += 2) { var u0 = Math.max(xs[j], r0), u1 = Math.min(xs[j + 1], r1); if (u1 - u0 > 0.3) out.push([u0, u1]); }
        return out;
      }
      if (ky[0] > -1e8) lineIn('y', ky[0], xr[0], xr[1]).forEach(function (u, k) { var e = Edge(pg2w(u[1], ky[0]), pg2w(u[0], ky[0]), id + k); facCan(e, fls, runsKin(e.L), [], z); });
      if (ky[1] < 1e8) lineIn('y', ky[1], xr[0], xr[1]).forEach(function (u, k) { var e = Edge(pg2w(u[0], ky[1]), pg2w(u[1], ky[1]), id + 50 + k); facCan(e, fls, runsKin(e.L), [], z); });
      if (z === 'A' && !keepY(ten, 'C')) lineIn('x', XAC, ky[0], ky[1]).forEach(function (u, k) { var e = Edge(pg2w(XAC, u[1]), pg2w(XAC, u[0]), id + 100 + k); facCan(e, fls, runsKin(e.L), [], z); });
    });
  }
  /* tang 1, 2 theo mat bang CDT (data/tang-de.json, cong-cu/tang-de/tang-de.py): thap A, B lay vien rieng cua tang do
     (dat vao khung tang dien hinh), khoi giua dung khoi giua tang dien hinh. Canh nao nam trong khoi khac thi khong ve. */
  var TD = opts.tangDe || null;
  function vongDe(ten) {
    var out = [];
    if (TD && TD[ten]) TD[ten].forEach(function (z) { out.push({ khu: z.khu, p: ccw(z.p) }); });
    else { out.push({ khu: 'A', p: zoneRing('A') }); out.push({ khu: 'B', p: zoneRing('B') }); }
    out.push({ khu: 'C', p: zoneRing('C') });
    return out;
  }
  function buildDe(f, kieu) {
    var V = vongDe(f.ten);
    V.forEach(function (v, vi) {
      var n = v.p.length;
      for (var i = 0; i < n; i++) {
        var e = Edge(v.p[i], v.p[(i + 1) % n], 7000 + vi * 300 + i * 3); if (e.L < 0.3) continue;
        var mx = (v.p[i][0] + v.p[(i + 1) % n][0]) / 2, my = (v.p[i][1] + v.p[(i + 1) % n][1]) / 2, ngoai = [mx + e.nx * 0.4, my + e.ny * 0.4];
        var an = V.some(function (w, wi) { return wi !== vi && trongDa(ngoai, w.p); }); if (an) continue;
        if (trongKhe([mx, my])) continue;                   // tang 1, 2: khe bi lap kin, mat chan khe ve rieng (matChanKhe)
        var zk = v.khu === 'C' ? 'C' : v.khu;
        if (kieu === 'tang2') facDe2(e, f, zk); else facTret(e, f, zk, false);
      }
    });
    if (kieu === 'tang2') {                                                  // mai tang 2 phan nho ra ngoai thap (mam non thap B), day san tang 3 nhin tu duoi
      V.forEach(function (v) { if (v.khu !== 'C') capRing(v.p, f.top + 0.02, C.mai, S); });
      /* day san tang 3 da co tam san lien (sanLien) nen khong ve them mat duoi rieng */
    }
  }
  /* ---- khung trang bo goc va khung mai chu U theo anh phoi canh CDT (phoi-canh-ngay-2000, phoi-canh-tren-cao-cdt)
     va duong khung tren mat bang tien ich tang 26 CDT. Moi dau thap gom hai cot (hai can dau thap):
       mat dau phia Nam (thay ro tren anh ngay): moi cot co hai khung, cot ngoai ngat o tang 12A (7-12 va 14-25),
         cot trong (phia khoi giua) ngat cao hon (7-14 va 15-25)
       khung mai chu U: moi can dau thap mot khung, om mep mai can do (ca 4 dau thap, theo anh tren cao),
         cao 6 m tren mai; cot trong dau Nam thap B cao 8,5 m (anh ngay)
       mat dau phia Bac: CDT khong co anh mat nay, chi dat khung mai
     Khoi giua mat Nam: moi nua (hai ben khe toi o giua) mot khung tang 14-25 va mot khung tang 7-12. */
  function khungCDT() {
    var U = {};
    ((opts.canDH && opts.canDH.features) || []).forEach(function (f) { U[f.properties.ma] = f.geometry.coordinates[0].map(function (p) { return [(p[0] - lon0) * kxL, (p[1] - lat0) * 111320]; }); });
    function truc(z) {                                      // truc dai thap (huong dau Bac) theo hop nho nhat cua vien
      var pts = zoneRing(z), best = null;
      for (var a = 0; a < 180; a += 0.5) { var t = a * Math.PI / 180, u = [Math.sin(t), Math.cos(t)], w = [Math.cos(t), -Math.sin(t)];
        var l0 = 1e9, l1 = -1e9, w0 = 1e9, w1 = -1e9; pts.forEach(function (p) { var l = p[0] * u[0] + p[1] * u[1], ww = p[0] * w[0] + p[1] * w[1]; l0 = Math.min(l0, l); l1 = Math.max(l1, l); w0 = Math.min(w0, ww); w1 = Math.max(w1, ww); });
        var ar = (l1 - l0) * (w1 - w0); if (!best || ar < best.ar) best = { ar: ar, u: (l1 - l0 > w1 - w0) ? u : w }; }
      var u = best.u; if (u[1] < 0) u = [-u[0], -u[1]]; return u;
    }
    var TR = { A: truc('A'), B: truc('B') };
    var fi = function (t) { return fl(t); }, WHITE = MC.dai;
    function matDau(ma, th, nam) {                          // mat dau thap cua can: Edge nam trong mat ngoai cung, phap tuyen huong ra ngoai
      var P = U[ma]; if (!P) return null; var u = TR[th], n = nam ? [-u[0], -u[1]] : u, w = [n[1], -n[0]];
      var dmax = -1e9, dmin = 1e9, w0 = 1e9, w1 = -1e9;
      P.forEach(function (p) { var d = p[0] * n[0] + p[1] * n[1], ww = p[0] * w[0] + p[1] * w[1]; dmax = Math.max(dmax, d); dmin = Math.min(dmin, d); w0 = Math.min(w0, ww); w1 = Math.max(w1, ww); });
      // Edge(p,q) co phap tuyen (ty, -tx): chon huong t = (-n.y, n.x)
      var vr = (th === 'B' ? vB : vAC).p;                    // mat ngoai cung that: diem vien mat ngoai nam trong be rong can, gan mat dau
      vr.forEach(function (p) { var ww = p[0] * w[0] + p[1] * w[1], d = p[0] * n[0] + p[1] * n[1]; if (ww > w0 - 0.5 && ww < w1 + 0.5 && d > dmax - 3 && d < dmax + 3) dmax = Math.max(dmax, d); });
      var t = [-n[1], n[0]];
      var s0 = 1e9, s1 = -1e9; P.forEach(function (p) { var s = p[0] * t[0] + p[1] * t[1]; s0 = Math.min(s0, s); s1 = Math.max(s1, s); });
      var pa = [n[0] * dmax + t[0] * s0, n[1] * dmax + t[1] * s0], pb = [n[0] * dmax + t[0] * s1, n[1] * dmax + t[1] * s1];
      return { e: Edge(pa, pb, 8800 + ma.charCodeAt(0) * 3 + parseInt(ma.slice(1), 10)), sau: dmax - dmin, n: n };
    }
    function khung(e, t0, t1, rong) {                       // khung rong bo goc tu day tang t0 den tran tang t1, tren mat e
      var a = fi(t0), b = fi(t1); if (!a || !b) return;
      plate(e.e, 0.15, e.e.L - 0.15, a.base + 0.1, b.top - 0.1, 0.4, WHITE, true, 1, rong || 0.2);   // net day nhat tren mat dung
    }
    /* khung mai theo anh tren cao CDT (nhin can): moi can dau thap mot vom hinh chu "n" nam trong mat dau thap,
       hai chan la hai dai trang dung o hai mep can chay lien xuong mat dung, dinh vom cao H tren san mai, bo goc tron;
       ban vom rong ~1,8 m theo truc thap (thay ro mat tren cua dai trang), day ~0,9 m. Khong co cot chong phia sau. */
    function vuongU(m, zSan, H) {
      /* chan vom trung dung vi tri va be rong canh dung cua khung bo goc tren mat dung (s 0,15 den 0,75, mat truoc nho ra 0,6 m)
         nen dai trang chay lien tu mat dung len vom; goc vom 16 doan, phap tuyen theo dinh nen be mat cong min, khong lo tung khuc */
      var e = m.e, t = 0.8, d0 = 0.6, d1 = -1.2, R = 1.8, zTop = zSan + H, zDuoi = zSan - 0.15;
      var a = 0.15 + t / 2, L = e.L, pts = [[a, zDuoi], [a, zTop - R]], NS = 16;
      for (var k = 1; k <= NS; k++) { var g = Math.PI - k / NS * Math.PI / 2; pts.push([a + R + R * Math.cos(g), zTop - R + R * Math.sin(g)]); }
      for (var k2 = 0; k2 <= NS; k2++) { var g2 = Math.PI / 2 - k2 / NS * Math.PI / 2; pts.push([L - a - R + R * Math.cos(g2), zTop - R + R * Math.sin(g2)]); }
      pts.push([L - a, zDuoi]);
      var nv = pts.map(function (p, i) {                      // phap tuyen trong mat phang tai moi dinh (trung binh hai doan ke)
        var pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(pts.length - 1, i + 1)], ds = pb[0] - pa[0], dz = pb[1] - pa[1], l = Math.hypot(ds, dz) || 1;
        return [-dz / l, ds / l];
      });
      function Pw(sv, zv, d) { return e.W(sv, d, zv); }
      function W3(v) { return [e.tx * v[0], e.ty * v[0], v[1]]; }
      for (var i = 0; i + 1 < pts.length; i++) {
        var p = pts[i], q = pts[i + 1], np = nv[i], nq = nv[i + 1];
        var po = [p[0] + np[0] * t / 2, p[1] + np[1] * t / 2], pi = [p[0] - np[0] * t / 2, p[1] - np[1] * t / 2];
        var qo = [q[0] + nq[0] * t / 2, q[1] + nq[1] * t / 2], qi = [q[0] - nq[0] * t / 2, q[1] - nq[1] * t / 2];
        var wo = W3(np), wq = W3(nq), io = [-wo[0], -wo[1], -wo[2]], iq = [-wq[0], -wq[1], -wq[2]];
        RT.quad(Pw(po[0], po[1], d1), Pw(qo[0], qo[1], d1), Pw(qo[0], qo[1], d0), Pw(po[0], po[1], d0), [wo, wq, wq, wo], WHITE, 0, 0, 1);       // mat ngoai vom
        RT.quad(Pw(pi[0], pi[1], d0), Pw(qi[0], qi[1], d0), Pw(qi[0], qi[1], d1), Pw(pi[0], pi[1], d1), [io, iq, iq, io], vary(WHITE, 0.95), 0, 0, 1);   // mat trong
        RT.quad(Pw(pi[0], pi[1], d0), Pw(po[0], po[1], d0), Pw(qo[0], qo[1], d0), Pw(qi[0], qi[1], d0), e.n3, WHITE, 0, 0, 1);   // mat truoc
        RT.quad(Pw(po[0], po[1], d1), Pw(pi[0], pi[1], d1), Pw(qi[0], qi[1], d1), Pw(qo[0], qo[1], d1), [-e.nx, -e.ny, 0], vary(WHITE, 0.92), 0, 0, 1);
      }
      // vuon trong vom (anh tren cao CDT): bon co doc mep mat dau, cay tan lon phia sau
      box(RT, e, t + 0.2, L - t - 0.2, -1.4, -0.2, zSan, zSan + 0.7, MC.dai, 1);
      box(RT, e, t + 0.3, L - t - 0.3, -1.3, -0.3, zSan + 0.7, zSan + 1.25, C.cay, 0);
      var sau = Math.min(m.sau, 9), cx = [], k3;
      for (k3 = 0; k3 < 3; k3++) { var w = e.W(t + 1.2 + (L - 2 * t - 2.4) * (k3 + 0.5) / 3, -2.6 - (k3 % 2) * 2.2, zSan); cx.push(w); }
      cx.forEach(function (w, j) { tree(w[0], w[1], zSan, 77 + j, ma2n(m) + j); });
      if (sau > 6) { var w2 = e.W(L / 2, -sau + 1.8, zSan); tree(w2[0], w2[1], zSan, 91, ma2n(m)); }
    }
    function ma2n(m) { return Math.round(m.e.px * 7 + m.e.py * 3); }
    var zMai = f25.top;
    [['A', 'A02', 'A01'], ['B', 'B07', 'B08']].forEach(function (q) {      // dau Nam: [thap, cot ngoai, cot trong]
      var ngoai = matDau(q[1], q[0], true), trong = matDau(q[2], q[0], true);
      if (ngoai) { khung(ngoai, '7', '12'); khung(ngoai, '14', '25'); vuongU(ngoai, zMai, q[0] === 'B' ? 8.5 : 8.0); }
      if (trong) { khung(trong, '7', '14'); khung(trong, '15', '25'); vuongU(trong, zMai, q[0] === 'B' ? 11.5 : 8.0); }
      // tuong cay xanh dung o tang tret dau Nam thap (anh phoi canh ngay CDT): thap A o hai goc ngoai, thap B o hai mep giua hai cot
      [[ngoai, q[0] === 'A' ? 'tay' : 'tay'], [trong, q[0] === 'A' ? 'dong' : 'dong']].forEach(function (c, ci) {
        var m = c[0]; if (!m) return; var e = m.e, f1 = fl('1');
        var x0 = pgxOf(e.W(0, 0, 0)), x1 = pgxOf(e.W(e.L, 0, 0)), tayO0 = x0 < x1;
        var phia = q[0] === 'A' ? (ci === 0 ? 'tay' : 'dong') : (ci === 0 ? 'tay' : 'dong');   // A: goc ngoai cua tung cot; B: mep giua hai cot
        if (q[0] === 'B') phia = ci === 0 ? 'tay' : 'dong';
        var oDau0 = (phia === 'tay') === tayO0;
        if (q[0] === 'B') oDau0 = !oDau0;                    // thap B: tuong cay nam o mep trong cua moi cot (phia giua)
        var sA = oDau0 ? 0.3 : e.L - 2.1;
        box(S, e, sA, sA + 1.8, 0.05, 0.4, f1.base + 0.2, f1.top - 0.9, C.cay, 0);
        box(S, e, sA + 0.15, sA + 1.65, 0.4, 0.5, f1.base + 0.4, f1.top - 1.1, C.cayToi, 0);
      });
    });
    [['A', 'A07'], ['A', 'A08'], ['B', 'B01'], ['B', 'B02']].forEach(function (q) {   // dau Bac: chi khung mai
      var m = matDau(q[1], q[0], false); if (!m) return;
      vuongU(m, q[1] === 'A07' ? f24.top : zMai, 6.0);
    });
    // khoi giua mat Nam: hai nua quanh khe giua
    var rC = zoneRing('C');
    var segs = [], dMax = -1e9;
    for (var j = 0; j < rC.length; j++) { var e2 = Edge(rC[j], rC[(j + 1) % rC.length], 8960 + j); if (e2.npy > 0.9 && e2.L > 6) { e2.dd = e2.px * e2.nx + e2.py * e2.ny; dMax = Math.max(dMax, e2.dd); segs.push(e2); } }
    segs = segs.filter(function (e2) { return e2.dd > dMax - 1.2; });     // chi mat ngoai cung, khong ve trong khe giua
    // khung bo hai nua khoi giua: anh CDT khong co, bo (Nhung duyet 04/12)
    /* he khung trang khoi giua theo anh phoi canh CDT (Nhung chi 04/12): cot song toi o giua (khe), hai ben chia o lon vien trang manh bo goc:
       tren cung 2 o (mai xuong tang 19-20), giua 1 o vat qua cot song + 2 o chu L, duoi dai 12A 2 o trai phai. Dung bang khoi 3D mong, ban dem phat sang. */
    if (segs.length >= 2) (function () {
      var sg = segs.slice().sort(function (p, q) { return (p.px * p.tx + p.py * p.ty) - (q.px * q.tx + q.py * q.ty); }), g0 = sg[0], g1 = sg[1];
      var sB = (g1.px - g0.px) * g0.tx + (g1.py - g0.py) * g0.ty, Lt = sB + g1.L, dB = g1.dd - g0.dd;   // dB < 0: nua phai thut vao
      var e0 = Edge([g0.px, g0.py], [g0.px + g0.tx * Lt, g0.py + g0.ty * Lt], 9100), ST = 0.32, DEP = 0.36, RR = 1.5;
      var f7 = fl('7'), f12A = fl('12A'), f20 = fl('20'), f25 = fl('25'); if (!f7 || !f12A || !f20 || !f25) return;
      var zTop = f25.top - 0.25, zMid = f20.base - 0.1, zA = f12A.base - 1.0, zB = f12A.base + 0.8, zD = f7.base + 0.4;
      var sc = (Lt - 2) / 40.54, c0 = 0.4;                      // ty le theo be rong that (do tren mau 40,5 m)
      function X(v) { return c0 + (v - 0.4) * sc; }
      function v2(p) { return new THREE.Vector2(p[0], p[1]); }
      function fillet(pts, r) {
        var out = [], n = pts.length;
        for (var i = 0; i < n; i++) {
          var a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
          var d1 = [a[0] - b[0], a[1] - b[1]], d2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(d1[0], d1[1]), l2 = Math.hypot(d2[0], d2[1]), rr = Math.min(r, l1 / 2.2, l2 / 2.2);
          var p1 = [b[0] + d1[0] / l1 * rr, b[1] + d1[1] / l1 * rr], p2 = [b[0] + d2[0] / l2 * rr, b[1] + d2[1] / l2 * rr];
          for (var k = 0; k <= 6; k++) { var t = k / 6, u = 1 - t; out.push([u * u * p1[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * b[1] + t * t * p2[1]]); }
        }
        return out;
      }
      function inset(pts, st) {
        var n = pts.length;
        return pts.map(function (b, i) {
          var a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], t1 = [b[0] - a[0], b[1] - a[1]], t2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(t1[0], t1[1]), l2 = Math.hypot(t2[0], t2[1]);
          var n1 = [-t1[1] / l1, t1[0] / l1], n2 = [-t2[1] / l2, t2[0] / l2], k = st / (1 + n1[0] * n2[0] + n1[1] * n2[1]);
          return [b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k];
        });
      }
      function vien(pts, d, b) {                                // vien trang manh bo goc theo da giac truc giao nguoc chieu kim dong ho (s, z)
        var sh = new THREE.Shape(fillet(pts, RR).map(v2)); sh.holes.push(new THREE.Path(fillet(inset(pts, ST), Math.max(0.2, RR - ST)).reverse().map(v2)));
        var g = new THREE.ExtrudeGeometry(sh, { depth: DEP, bevelEnabled: false, curveSegments: 1 });
        var m = new THREE.Matrix4().makeBasis(new THREE.Vector3(e0.tx, e0.ty, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(e0.nx, e0.ny, 0));
        var c = e0.W(0, d, 0); m.setPosition(c[0], c[1], 0); (b || S).curW = ST; (b || S).geo(g, m, WHITE, 0, 0, 1.6); (b || S).curW = 0; g.dispose();
      }
      function rect(a, b, z0, z1) { return [[a, z0], [b, z0], [b, z1], [a, z1]]; }
      var dL = 0.04, dR = dB + 0.04, sL0 = X(0.4), sL1 = Math.min(g0.L - 0.5, X(13.5)), sR0 = sB + 0.4, sR1 = Lt - 0.4, sMc0 = X(10.3), sMc1 = X(25.4), sLr = X(7.3), sRl = X(28.2), sSp0 = g0.L, sSp1 = sB;
      vien(rect(sL0, sL1, zMid, zTop), dL); vien(rect(sR0, sR1, zMid, zTop), dR);                         // 2 o tren cung
      var zC0 = zB + 0.2, zC1 = zMid - 3.0;
      vien(rect(sMc0, sMc1, zC0, zC1), dL);                                                              // o giua vat qua cot song
      vien([[sL0, zC0], [sLr, zC0], [sLr, zC1], [sSp0, zC1], [sSp0, zMid], [sL0, zMid]], dL);   // chu L trai
      vien([[sRl, zC0], [sR1, zC0], [sR1, zMid], [sSp1, zMid], [sSp1, zC1], [sRl, zC1]], dR);   // chu L phai
      vien(rect(sL0, sL1, zD, zA), dL); vien(rect(sR0, sR1, zD, zA), dR);                                // 2 o duoi dai 12A
      [[sL0, sL1, dL], [sR0, sR1, dR]].forEach(function (q, qi) {                                          // pergola bo goc tren mai: khung rong co cay ben trong
        var zp0 = f25.top - 0.1, zp1 = f25.top + 5.6, pe = [[q[0], zp0], [q[1], zp0], [q[1], zp1], [q[0], zp1]];
        vien(pe, q[2] - 0.9, RT);
        for (var k = 0; k < 4; k++) { var w = e0.W(q[0] + (q[1] - q[0]) * (k + 0.5) / 4, q[2] - 3.0, zp0 + 1.6); box(RT, e0, q[0] + (q[1] - q[0]) * (k + 0.5) / 4 - 0.7, q[0] + (q[1] - q[0]) * (k + 0.5) / 4 + 0.7, q[2] - 3.7, q[2] - 2.3, zp0, zp0 + 1.6, MC.dai, 0); tree(w[0], w[1], zp0 + 1.6, 301 + qi * 7 + k, 11 + k); }   // cay cao vuot khoi khung
        for (var vs = q[0] + 0.6; vs < q[1] - 0.5; vs += 0.55) box(DT, e0, vs, vs + 0.12, q[2] - 0.8, q[2] - 0.5, zp0 + 0.3, zp1 - 0.3, MC.dai, 0.5);   /* thanh lam dung trong khung pergola (anh chinh dien) */
        for (var j = 0; j < 5; j++) box(RT, e0, q[0] + 0.5, q[1] - 0.5, q[2] - 3.9 + j * 0.62, q[2] - 3.9 + j * 0.62 + 0.14, zp1 - 0.6, zp1 - 0.4, MC.dai, 0.6);   // thanh lam ngang tren dinh
      });
      /* dai 12A: bon cay xanh chay het be rong khoi giua + den hat vang ban dem; hai vet den hat doc cot song duoi 12A */
      var zH0 = f12A.base - 1.35;
      box(RT, e0, 0.2, Lt - 0.2, Math.min(0, dB) + 0.05, 1.3, zH0, zH0 + 0.55, MC.dai, 0.5);
      box(RT, e0, 0.5, Lt - 0.5, Math.min(0, dB) + 0.3, 1.1, zH0 + 0.55, zH0 + 1.25, C.cay, 0.4);   /* den chieu nguoc len tan la: xanh doc ra ban dem */
      box(RT, e0, 0.8, Lt - 0.8, Math.min(0, dB) + 0.4, 0.9, zH0 + 1.25, zH0 + 1.7, C.cayToi, 0.3);
      box(RT, e0, 0.2, Lt - 0.2, 0.9, 1.25, zH0 + 0.05, zH0 + 0.45, rgb('#ffb347'), 2.4);               // den hat vang duoi bon cay (chi sang ban dem)
      [sSp0 + 0.7, sSp1 - 1.1].forEach(function (sv) { box(S, e0, sv, sv + 0.5, dB - 0.1, dB + 0.14, fl('1').base + 0.3, zH0 - 0.5, rgb('#8a6a40'), 3.4); });   /* den song cot: keo xuong tan sanh qua khoi de (anh chinh dien) */
    })();
  }
  function capDown(ring, z, col) {
    var sh = new THREE.Shape(ccw(ring).map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    var g = new THREE.ShapeGeometry(sh); var m = new THREE.Matrix4().makeTranslation(0, 0, z).multiply(new THREE.Matrix4().makeScale(1, 1, -1));
    S.geo(g, m, col, 0, 0, 0); g.dispose();
  }
  /* ---- tam san lien moi tang: vien mat ngoai no ra 0,3 m, day 0,32 m (net vua), lien qua cac goc nen canh nha thang, chac ----
     ring: vien CCW (met); z: cao do mat san */
  function noRa(ring, d) {
    var r = ccw(ring), n = r.length, out = [];
    for (var i = 0; i < n; i++) {
      var a = r[(i - 1 + n) % n], b = r[i], c = r[(i + 1) % n];
      var t1 = [b[0] - a[0], b[1] - a[1]], l1 = Math.hypot(t1[0], t1[1]) || 1, t2 = [c[0] - b[0], c[1] - b[1]], l2 = Math.hypot(t2[0], t2[1]) || 1;
      t1 = [t1[0] / l1, t1[1] / l1]; t2 = [t2[0] / l2, t2[1] / l2];
      var n1 = [t1[1], -t1[0]], n2 = [t2[1], -t2[0]], bis = [n1[0] + n2[0], n1[1] + n2[1]], bl = Math.hypot(bis[0], bis[1]);
      if (bl < 0.2) { out.push([b[0] + n2[0] * d, b[1] + n2[1] * d]); continue; }
      bis = [bis[0] / bl, bis[1] / bl]; var k = d / Math.max(0.35, bis[0] * n1[0] + bis[1] * n1[1]);
      out.push([b[0] + bis[0] * k, b[1] + bis[1] * k]);
    }
    return out;
  }
  function sanLien(ring, z, d, col) {
    var sh = new THREE.Shape(noRa(ring, d).map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    var g = new THREE.ExtrudeGeometry(sh, { depth: 0.32, bevelEnabled: false, curveSegments: 1 });
    S.curW = 0.32; S.geo(g, new THREE.Matrix4().makeTranslation(0, 0, z - 0.08), col || MC.sanTuong, 0, 0, 0.12); S.curW = 0; g.dispose();
  }
  floorsRange('3', '25').forEach(function (f) {
    /* 12A cung co san lien: thap van la can ho, khoi giua la vuon treo dat tren san day that */
    var rsA = svAt(f.i, true, 'A'), rsB = svAt(f.i, true, 'B');
    function sl(ring, rs) { tru(ring, rs).forEach(function (q) { sanLien(q, f.base, 0.3); }); }
    if (f.ten === '25' && A07) { var tA = -38.25 * Math.PI / 180, uu = [Math.sin(tA), Math.cos(tA)], ww = [Math.cos(tA), -Math.sin(tA)], w1 = -1e9, l0 = 1e9;
      A07.forEach(function (p) { w1 = Math.max(w1, p[0] * ww[0] + p[1] * ww[1]); l0 = Math.min(l0, p[0] * uu[0] + p[1] * uu[1]); });
      sl(clipHalf(ccw(vAC.p), function (p) { return (p[0] * ww[0] + p[1] * ww[1]) - w1; }), rsA);
      sl(clipHalf(clipHalf(ccw(vAC.p), function (p) { return w1 - (p[0] * ww[0] + p[1] * ww[1]); }), function (p) { return l0 - (p[0] * uu[0] + p[1] * uu[1]); }), rsA);
    } else sl(vAC.p, rsA);
    sl(vB.p, rsB);
  });
  tru(vAC.p, svAt(99, false, 'A')).forEach(function (q) { sanLien(q, fl('25').top, 0.3); }); tru(vB.p, svAt(99, false, 'B')).forEach(function (q) { sanLien(q, fl('25').top, 0.3); });      // mep mai
  vongDe('2').forEach(function (v) { sanLien(v.p, fl('2').base, 0.3); });

  /* anh phoi canh CDT: khe giua thap va khoi giua chi ho tu tang 7 tro len; khoi de tang 1-6 lien mat, nen dung mat chan ngang mieng khe */
  function matChanKhe(f, kieu) {
    KHE.forEach(function (k, ki) {
      var nam = k.mieng === k.y[1], a = pg2w(nam ? k.x[0] : k.x[1], k.mieng), b = pg2w(nam ? k.x[1] : k.x[0], k.mieng), e = Edge(a, b, 8500 + ki * 10);
      if (kieu === 'tret') facTret(e, f, 'C', false); else facDe2(e, f, 'C');
      if (f.ten !== '1') { var t0 = pg2w(k.x[0], k.y[0]), t1 = pg2w(k.x[1], k.y[0]), t2 = pg2w(k.x[1], k.y[1]), t3 = pg2w(k.x[0], k.y[1]); }
    });
    var r = [];                                           // nap khe o dinh tang 6 (san mai khoi de trong khe)
  }
  matChanKhe(f1, 'tret'); matChanKhe(fl('2'), 'tang2'); floorsRange('3', '6').forEach(function (f) { matChanKhe(f, 'vp'); });
  KHE.forEach(function (k) {                               // nap khe tai dinh tang 6 de khong nhin xuyen xuong khoi de
    var q = [[k.x[0], k.y[0]], [k.x[1], k.y[0]], [k.x[1], k.y[1]], [k.x[0], k.y[1]]].map(function (p) { return pg2w(p[0], p[1]); });
    capRing(q, fl('6').top + 0.02, MC.khe, S);
  });
  buildDe(f1, 'tret'); buildDe(fl('2'), 'tang2');
  buildTang(floorsRange('3', '6'), 'vp');               // anh phoi canh CDT: khoi de tang 2-6 la mat van phong, dai kem ngang moi tang
  buildTang(nhomThan1, 'can');
  buildTang([f12A], '12A');
  buildTang(nhomThan2, 'can');
  buildTang([f24], 'can'); buildTang([f25], 'can');
  vachDung();                                            // vach chia can lien tu tang 7 len tang 25
  SVR.forEach(sanVuon);
  if (A07) vuonA07(A07, f25.base);
  khungCDT();
  (function () {                                                          // bon cay rủ o mieng 4 khe, moi tang tu 7 den 25 (anh phoi canh CDT)
    var tg = floorsRange('7', '25');
    KHE.forEach(function (k, ki) {
      var y = k.mieng + (k.mieng === k.y[1] ? -0.6 : 0.6), a = pg2w(k.x[0] + 0.2, y), b = pg2w(k.x[1] - 0.2, y), e = Edge(a, b, 8400 + ki);
      tg.forEach(function (f) {
        box(S, e, 0, e.L, -0.45, 0.45, f.base, f.base + 0.5, MC.dai, 1);
        hangBui(e, 0.2, e.L - 0.2, 0, f.base + 0.45, 0.4, C.cay, ki * 97 + f.i * 11, 1.1);
        hangBui(e, 0.4, e.L - 0.4, 0.48, f.base - 0.75, 0.3, C.cayToi, ki * 53 + f.i * 7, 2.4);   // la rủ xuong mep ngoai
      });
    });
  })();
  var f6 = fl('6');
  (function () {                                                          // dai kem day o mep tren khoi de (tang 6), nhu anh phoi canh
    MN.vong.forEach(function (v) {
      var n = v.p.length;
      for (var i = 0; i < n; i++) {
        if (v.noi && v.noi[i]) continue; var e = Edge(v.p[i], v.p[(i + 1) % n], 7700 + i); if (e.L < 0.3) continue;
        box(S, e, 0, e.L, 0, 0.36, f6.top - 0.35, f6.top + 0.4, MC.dai, 1);
        if (e.npy > 0.8 && e.L > 2) {                                       // mat Nam: bon cay xanh tren dai, nhu anh phoi canh ngay CDT
          box(S, e, 0.2, e.L - 0.2, 0.05, 0.9, f6.top + 0.4, f6.top + 0.85, MC.dai, 1);
          hangBui(e, 0.35, e.L - 0.35, 0.47, f6.top + 0.82, 0.36, C.cay, i * 41 + 3, 1.1);
        }
      }
    });
  })();
  var xA = XAC, xB = K.vung_x_m.B_tu;
  function onCut(e) { return Math.abs(e.pageX - XAC) < 0.6 && Math.abs(e.npx) > 0.9; }
  ringA25 = zoneRing('A'); ringA26 = ringA25;          // mai thap = toan bo vien tang 25 (CDT)
  ringB24 = zoneRing('B'); ringB25 = ringB24; ringB26 = ringB24;
  var ringC = zoneRing('C');

  /* ---- mai ---- */
  /* mai thap A tru cho can A07 (tang 25 CDT la vuon, mai A07 nam thap hon mot tang): chia vien A thanh hai manh loi theo truc thap */
  var maiA = [ringA26];
  if (A07) {
    var tA = -38.25 * Math.PI / 180, uu = [Math.sin(tA), Math.cos(tA)], ww = [Math.cos(tA), -Math.sin(tA)];
    var a7w1 = -1e9, a7l0 = 1e9; A07.forEach(function (p) { a7w1 = Math.max(a7w1, p[0] * ww[0] + p[1] * ww[1]); a7l0 = Math.min(a7l0, p[0] * uu[0] + p[1] * uu[1]); });
    var ringAf = ccw(ringA26);
    var m1 = clipHalf(ringAf, function (p) { return (p[0] * ww[0] + p[1] * ww[1]) - a7w1; });
    var m2 = clipHalf(clipHalf(ringAf, function (p) { return a7w1 - (p[0] * ww[0] + p[1] * ww[1]); }), function (p) { return a7l0 - (p[0] * uu[0] + p[1] * uu[1]); });
    maiA = [m1, m2].filter(function (q) { return q.length > 2; });
  }
  var rsRA = svAt(99, false, 'A'), rsRB = svAt(99, false, 'B');
  maiA = maiA.reduce(function (o, q) { return o.concat(tru(q, rsRA)); }, []); var maiB = tru(ringB26, rsRB);
  maiA.forEach(function (q) { capRing(q, zTow + 0.02, C.mai, RT); }); maiB.forEach(function (q) { capRing(q, zTow + 0.02, C.mai, RT); }); capRing(ringC, zTop + 0.02, C.mai, RT);
  parapet(ringA26, zTow, 0.9, function (e) { if (Math.abs(e.pageX - xA) < 0.6 && Math.abs(e.npx) > 0.9) return true; var m = e.W(e.L / 2, -1.6, 0); return (A07 && trongDa([m[0], m[1]], A07)) || inAny(rsRA, [m[0], m[1]]); });
  parapet(ringB26, zTow, 0.9, function (e) { var m = e.W(e.L / 2, -1.6, 0); return (Math.abs(e.pageX - xB) < 0.6 && Math.abs(e.npx) > 0.9) || inAny(rsRB, [m[0], m[1]]); });
  parapet(ringC, zTop, 1.1, function (e) { return onCut(e); });
  /* vuon mai hai thap theo anh tren cao CDT: mai phu cay xanh day, bon cay doc mep, mot khoi ky thuat nau dam o giua moi mai (anh CDT co khoi nay).
     Cay va khoi la UOC TINH vi tri, chi lay phong cach tu anh. */
  (function () {
    var pieces = maiA.concat(maiB), seed0 = 410;
    pieces.forEach(function (q, qi) {
      var r = ccw(q), cx = 0, cy = 0; r.forEach(function (p) { cx += p[0]; cy += p[1]; }); cx /= r.length; cy /= r.length;
      var z = zTow + 0.02, bb = polyBox(r), inner = r.map(function (p) { return [cx + (p[0] - cx) * 0.78, cy + (p[1] - cy) * 0.78]; });
      roofPlanters(r, z, seed0 + qi * 40);
      /* khoi ky thuat nau dam theo anh tren cao CDT: nam ve dau Bac moi thap (gan hai vom), dai doc truc thap, mai sang mau */
      var th = qi < maiA.length ? 'A' : 'B', ax = SVAX[th], nor = th === 'A' ? 1 : -1, big = true;
      pieces.forEach(function (o, oi) { if (((oi < maiA.length) === (th === 'A')) && ringArea(o) > ringArea(q) + 1e-6) big = false; });
      if (big) {
        var uu0 = 1e9, uu1 = -1e9, wsum = 0; r.forEach(function (p) { var uu = p[0] * ax[0] + p[1] * ax[1]; uu0 = Math.min(uu0, uu); uu1 = Math.max(uu1, uu); wsum += -p[0] * ax[1] + p[1] * ax[0]; });
        var uc = nor > 0 ? uu1 - 12 : uu0 + 12, wc = wsum / r.length, bx = uc * ax[0] - wc * ax[1], by = uc * ax[1] + wc * ax[0], ang = Math.atan2(ax[1], ax[0]);
        var g = new THREE.BoxGeometry(13, 7.6, 3.4), m = new THREE.Matrix4().makeRotationZ(ang); m.setPosition(bx, by, z + 1.7); RT.geo(g, m, C.giuaToi, 0, 0, 0); g.dispose();
        var g2 = new THREE.BoxGeometry(13.4, 8.0, 0.3), m2 = new THREE.Matrix4().makeRotationZ(ang); m2.setPosition(bx, by, z + 3.55); RT.geo(g2, m2, C.kemSang, 0, 0, 0); g2.dispose();
      }
    });
  })();
  /* ---- san vuon bac thang o dinh thap, om boi khung trang bo hinh chu U; cay low-poly ---- */
  function inPoly(p, poly) { var c = false, n = poly.length; for (var i = 0, j = n - 1; i < n; j = i++) { var a = poly[i], b = poly[j]; if (((a[1] > p[1]) !== (b[1] > p[1])) && (p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0])) c = !c; } return c; }
  function polyBox(poly) { var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; poly.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); return [x0, x1, y0, y1]; }
  var CAYSANG = null, CAYGEO = null;
  function cayGeo() {                                      /* tan cay tron mem: hinh cau 80 tam giac, phap tuyen mem */
    if (CAYGEO) return CAYGEO;
    var g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, nr = new Float32Array(p.count * 3);
    for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), zz = p.getZ(i), l = Math.hypot(x, y, zz) || 1; nr[i * 3] = x / l; nr[i * 3 + 1] = y / l; nr[i * 3 + 2] = zz / l; }
    g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); CAYGEO = g; return g;
  }
  function cayTo(B, x, y, z, k, a, sc) {                   /* sc: ty le; mau xanh pha 3 sac, cao hon rong mot chut, hai tan chong len nhau */
    CAYSANG = CAYSANG || rgb('#6a8a38');
    var r = (0.95 + 0.7 * hash(k, a)) * (sc || 1), hz = r * (0.85 + 0.25 * hash(a, k + 3)), h = hash(a, k);
    var col = h < 0.34 ? C.cay : (h < 0.68 ? C.cayToi : CAYSANG), g = cayGeo();
    var m = new THREE.Matrix4().makeScale(r, r, hz); m.setPosition(x, y, z + hz * 0.95 + 0.2); B.geo(g, m, col, 0, 0, 0);
    if (B === RT) return;                                  /* o xa chi 1 tan: nhe tam giac */
    var m2 = new THREE.Matrix4().makeScale(r * 0.62, r * 0.62, hz * 0.62); m2.setPosition(x + r * 0.45 * Math.cos(k + a), y + r * 0.45 * Math.sin(k + a), z + hz * 1.45 + 0.2); B.geo(g, m2, CAYSANG, 0, 0, 0);
  }
  function tree(x, y, z, k, a) { cayTo(RT, x, y, z, k, a, 1); }
  function trees(poly, z, n, seed) {
    var bb = polyBox(poly), got = 0, tries = 0;
    while (got < n && tries < n * 12) { tries++; var p = [bb[0] + (bb[1] - bb[0]) * hash(seed, tries), bb[2] + (bb[3] - bb[2]) * hash(tries, seed + 5)]; if (inPoly(p, poly)) { tree(p[0], p[1], z, seed + got, tries); got++; } }
  }

  /* quet tiet dien chu nhat (rong w, day h) doc duong gap khuc 3D: dung cho khung trang bo cong */
  function sweepRect(pts, w, h, col) {
    var n = pts.length, fr = [], prevS = [1, 0, 0];
    for (var i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      var t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], tl = Math.hypot(t[0], t[1], t[2]) || 1; t = [t[0] / tl, t[1] / tl, t[2] / tl];
      var th = Math.hypot(t[0], t[1]), sv = th > 0.25 ? [-t[1] / th, t[0] / th, 0] : prevS; prevS = sv;
      var nv = [sv[1] * t[2] - sv[2] * t[1], sv[2] * t[0] - sv[0] * t[2], sv[0] * t[1] - sv[1] * t[0]], nl = Math.hypot(nv[0], nv[1], nv[2]) || 1; nv = [nv[0] / nl, nv[1] / nl, nv[2] / nl];
      var p = pts[i], hw = w / 2, ht = h / 2;
      function cr(a1, a2) { return [p[0] + sv[0] * hw * a1 + nv[0] * ht * a2, p[1] + sv[1] * hw * a1 + nv[1] * ht * a2, p[2] + sv[2] * hw * a1 + nv[2] * ht * a2]; }
      fr.push({ c: [cr(1, 1), cr(-1, 1), cr(-1, -1), cr(1, -1)], s: sv, n: nv });
    }
    for (var j = 0; j < n - 1; j++) {
      var A = fr[j], B = fr[j + 1];
      RT.quad(A.c[0], A.c[1], B.c[1], B.c[0], B.n, col, 0, 0, 1);
      RT.quad(A.c[1], A.c[2], B.c[2], B.c[1], [-B.s[0], -B.s[1], -B.s[2]], col, 0, 0, 1);
      RT.quad(A.c[2], A.c[3], B.c[3], B.c[2], [-B.n[0], -B.n[1], -B.n[2]], col, 0, 0, 1);
      RT.quad(A.c[3], A.c[0], B.c[0], B.c[3], B.s, col, 0, 0, 1);
    }
    [fr[0], fr[n - 1]].forEach(function (F) { RT.quad(F.c[0], F.c[1], F.c[2], F.c[3], F.n, col, 0, 0, 1); });
  }
  function archPath(chain, zt, zb) {
    var Rb = 3.4, Rc = 3.2, m = chain.length, plan = [chain[0]];
    for (var i = 1; i < m - 1; i++) {   // bo tron goc tren mat bang bang duong cong bac 2
      var p0 = chain[i - 1], p1 = chain[i], p2 = chain[i + 1];
      var l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), d = Math.min(Rc, l1 * 0.45, l2 * 0.45);
      var a = [p1[0] + (p0[0] - p1[0]) / l1 * d, p1[1] + (p0[1] - p1[1]) / l1 * d], b = [p1[0] + (p2[0] - p1[0]) / l2 * d, p1[1] + (p2[1] - p1[1]) / l2 * d];
      for (var k = 0; k <= 6; k++) { var u = k / 6; plan.push([(1 - u) * (1 - u) * a[0] + 2 * u * (1 - u) * p1[0] + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * u * (1 - u) * p1[1] + u * u * b[1]]); }
    }
    plan.push(chain[m - 1]);
    var cum = [0]; for (var j = 1; j < plan.length; j++) cum.push(cum[j - 1] + Math.hypot(plan[j][0] - plan[j - 1][0], plan[j][1] - plan[j - 1][1]));
    var tot = cum[cum.length - 1];
    function at(d) { d = Math.max(0, Math.min(tot, d)); for (var q = 1; q < cum.length; q++) if (cum[q] >= d) { var u = (d - cum[q - 1]) / ((cum[q] - cum[q - 1]) || 1); return [plan[q - 1][0] + (plan[q][0] - plan[q - 1][0]) * u, plan[q - 1][1] + (plan[q][1] - plan[q - 1][1]) * u]; } return plan[plan.length - 1]; }
    var d0 = (function () { var q = at(0.5), p = at(0); var l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; })();
    var d1 = (function () { var q = at(tot), p = at(tot - 0.5); var l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; })();
    var path = [], P0 = plan[0], PE = plan[plan.length - 1], zc = zt - Rb;
    for (var z = zb; z < zc; z += 2.5) path.push([P0[0], P0[1], z]);
    for (var th = 0; th <= 6; th++) { var an = th / 6 * Math.PI / 2; path.push([P0[0] + d0[0] * Rb * (1 - Math.cos(an)), P0[1] + d0[1] * Rb * (1 - Math.cos(an)), zc + Rb * Math.sin(an)]); }
    for (var dd = Rb + 0.8; dd < tot - Rb; dd += 0.8) { var pt = at(dd); path.push([pt[0], pt[1], zt]); }
    var H = at(tot - Rb);
    for (var ph = 0; ph <= 6; ph++) { var an2 = ph / 6 * Math.PI / 2; path.push([H[0] + d1[0] * Rb * Math.sin(an2), H[1] + d1[1] * Rb * Math.sin(an2), zc + Rb * Math.cos(an2)]); }
    for (var z2 = zc - 2.5; z2 > zb; z2 -= 2.5) path.push([PE[0], PE[1], z2]);
    path.push([PE[0], PE[1], zb]);
    return path;
  }
  function terrace(strip, z, adjC, seed, hF) {
    if (strip.length < 3) return;
    strip = ccw(strip); var n = strip.length; hF = hF || 5.2;
    capRing(strip, z + 0.03, C.vuon, RT);
    var cx = 0, cy = 0; strip.forEach(function (p) { cx += p[0]; cy += p[1]; }); cx /= n; cy /= n;
    var adjI = -1;
    for (var i = 0; i < n; i++) {
      var a = strip[i], b = strip[(i + 1) % n];
      if (Math.abs(pgyOf(a) - adjC) < 0.03 && Math.abs(pgyOf(b) - adjC) < 0.03) { adjI = i; continue; }
      var e = Edge(a, b, 950 + i + seed); if (e.L < 0.6) continue;
      box(RT, e, 0, e.L, -0.8, 0.05, z, z + 1.3, C.trang, 1);                                 // lan can thap
    }
    if (adjI >= 0) {                                                                         // khung trang chu C/U: chan dung doc goc thap, uon cong, chay ngang qua san
      var chain = [], inw = 1.9;
      for (var k = 0; k < n; k++) { var q = strip[(adjI + 1 + k) % n]; var dx = cx - q[0], dy = cy - q[1], dl = Math.hypot(dx, dy) || 1; chain.push([q[0] + dx / dl * inw, q[1] + dy / dl * inw]); }
      sweepRect(archPath(chain, z + hF, z - 15), 3.4, 1.9, C.trang);
    }
    var bb = polyBox(strip); trees(strip.map(function (p) { return [p[0] + (cx - p[0]) * 0.12, p[1] + (cy - p[1]) * 0.12]; }), z + 0.03, Math.max(4, Math.round((bb[1] - bb[0]) * (bb[3] - bb[2]) / 14)), seed);
  }
  /* bac lui tu suy ra truoc day (cA25, cA26, cB24, cB25, cB26) da bo: mat bang CDT tang 23, 24, 25 du can, chi tang 25 bo A07 */
  function vuonA07(poly, z) {                         // san vuon tren mai tang 24 o cho can A07: co, lan can o mep ngoai, cay
    capRing(poly, z + 0.03, C.vuon, RT);
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length], e = Edge(a, b, 960 + i); if (e.L < 0.6) continue;
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (trongDa([mx + e.nx * 0.4, my + e.ny * 0.4], vAC.p)) continue;          // canh giap phan nha con lai: da co tuong
      box(RT, e, 0, e.L, -0.25, 0.05, z, z + 1.1, C.kemSang, 1);
    }
    trees(poly.map(function (p) { var cx = 0, cy = 0; poly.forEach(function (q) { cx += q[0]; cy += q[1]; }); cx /= poly.length; cy /= poly.length; return [p[0] + (cx - p[0]) * 0.2, p[1] + (cy - p[1]) * 0.2]; }), z + 0.03, 6, 21);
  }
  function roofPlanters(ring, z, seed) {   // bon cay doc mep mai thap, tao thanh vuon ôm quanh
    var r = ccw(ring), n = r.length;
    for (var i = 0; i < n; i++) {
      var e = Edge(r[i], r[(i + 1) % n], 970 + i + seed); if (e.L < 3 || onCut(e)) continue;
      box(RT, e, 0.5, e.L - 0.5, -1.7, -0.7, z, z + 0.4, C.vuon, 0);
      for (var s = 2.0; s < e.L - 1.5; s += 4.6) if (hash(i + seed, s) < 0.7) { var w = e.W(s, -1.2, z); cayTo(RT, w[0], w[1], z + 0.35, i + seed, s, 0.85); }
    }
  }
  /* bon cay, hop ky thuat, san the thao tu dat truoc day da bo: mai hai thap lay theo mat bang tien ich tang 26 CDT (data/tang-26-3d.json, hien thuong truc) */
  // khung bo lon o giua khoi giua, om qua dai toi (tang 14-19)
  (function () {
    var best = nearestFront(K.vong_canh, 6);
    // khung bo lon giua khoi giua: anh CDT khong co, bo
  })();

  var dummyT = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); dummyT.needsUpdate = true;
  var U = {
    uTex: { value: dummyT }, uNor: { value: dummyT }, uSkyT: { value: dummyT }, uTexOn: { value: 0 }, uSkyOn: { value: 0 }, uTile: { value: dummyT }, uTileN: { value: dummyT }, uConc: { value: dummyT }, uConcN: { value: dummyT }, uWood: { value: dummyT }, uWoodN: { value: dummyT }, uDeCol: { value: hexV('#7b6b5a') }, uConCol: { value: hexV('#c2b29d') },
    uVH: { value: 800 }, uCutA: { value: 1e5 }, uCutB: { value: 1e5 }, uSplit: { value: splitX }, uTwH: { value: -1 }, uCS: { value: new THREE.Vector2(cP, sP) },
    uNight: { value: 0 }, uHoverLo: { value: -1 }, uHoverHi: { value: -1 }, uLitP: { value: Math.min(0.2, nhip.xac_suat_den_dem || 0.38) }   /* anh dem CDT chi khoang 1/6 o sang den */, uT: { value: 0 },
    uSun: { value: new THREE.Vector3(0.3, 0.3, 0.9) }, uSunCol: { value: new THREE.Vector3(0.7, 0.65, 0.55) },
    uAmb: { value: new THREE.Vector3(0.5, 0.54, 0.62) }, uAmbGround: { value: new THREE.Vector3(0.36, 0.34, 0.31) },
    uSky: { value: hexV('#9cc4ef') }, uView: { value: new THREE.Vector3(0, -0.5, 0.85) },
    uHlOn: { value: 0 }, uHlBox: { value: new THREE.Vector4() }, uHlU: { value: new THREE.Vector2(1, 0) }, uHlZ: { value: new THREE.Vector2() }, cHl: { value: hexV('#1e7be0') },
    uBong: { value: null }, uMaBong: { value: new THREE.Matrix4() }, uCoBong: { value: 0 }, uBongPx: { value: new THREE.Vector2(1 / 2048, 1 / 2048) },
    cVien: { value: hexV(pal.vien_dem || '#ffc65c') }, cKhung: { value: hexV((pal.mat_can || {}).khung || '#eeebe4') }, cRem: { value: hexV((pal.mat_can || {}).rem || '#efe4d2') }, cDen: { value: hexV(pal.den || '#ff9a2e') }, cSanh: { value: hexV(pal.sanh || '#d9a850') }
  };

  /* ---- ho boi tang 26 (mat bang tien ich tang 26): ho 22 chu nhat dai co luoi nho ra mat tien, ho thuy luc 31 va ho tre em 32 o dau phai,
          day phong thu gian 34, sauna 33, khu 21 phia sau. Toan bo ty le la UOC TINH tu mat bang. ---- */
  var hb = null, poolM = new THREE.Matrix4();
  (function () {
    var best = nearestFront(K.vong_canh, 6); if (!best) return;
    var e = best.e, lo = 1e9, hi = -1e9;
    ccw(K.vong_canh).forEach(function (v) { var dd = (v[0] - e.px) * e.nx + (v[1] - e.py) * e.ny; if (Math.abs(dd) < 1.4) { var s = (v[0] - e.px) * e.tx + (v[1] - e.py) * e.ty; lo = Math.min(lo, s); hi = Math.max(hi, s); } });
    var Lw = hi - lo - 1.0, L22 = 0.72 * Lw, s0 = lo + 0.5 + L22 / 2, Dp = 7.4, DS = 2.5, zz = zTop + 0.03;
    var origin = e.W(s0, 0.25, zz), ang = Math.atan2(e.ty, e.tx);
    poolM.makeRotationZ(ang); poolM.setPosition(origin[0], origin[1], origin[2]);
    var xe = hi - 0.5 - s0, xr0 = L22 / 2 + 0.5;
    function ell(cx, cy, rx, ry, sup) { var o = []; for (var i = 0; i < 40; i++) { var a = i / 40 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); o.push([cx + rx * Math.sign(c) * Math.pow(Math.abs(c), sup || 1), cy + ry * Math.sign(sn) * Math.pow(Math.abs(sn), sup || 1)]); } return { poly: o }; }
    // ho phu dung theo mat bang tien ich tang 26 cua CDT (anh 1483x1536), doi sang met dong/bac bang thap_EN('A') (cong-cu/tien-ich/khop26.py):
    // 32 ho tre em: ho tron lon phia sau (anh 898,945 r 30 px); 31 ho thuy luc: hai ho tron nho (913,1010 r 17) va (882,1028 r 15)
    var HO_TRON = [[11.53, 19.64, 2.48], [15.87, 16.22, 1.38], [14.79, 13.42, 1.24]];   // [dong, bac, ban kinh] met, khop theo truc thap A (cong-cu/tien-ich/khop26.py)
    function hoTron() {
      var o = e.W(s0, 0.25, zz), ca = Math.cos(ang), sa = Math.sin(ang);
      return HO_TRON.map(function (h) {
        // ban ve tang 26 la so do: neu ho tron nho ra ngoai mep mai khoi giua thi dich dan ve phia ho chinh cho nam gon trong mai
        var hx = h[0], hy = h[1], ok = function (x, y) { return [[0, 0], [h[2] + 0.4, 0], [-h[2] - 0.4, 0], [0, h[2] + 0.4], [0, -h[2] - 0.4]].every(function (q) { return trongDa([x + q[0], y + q[1]], ringC); }); };
        for (var it = 0; it < 120 && !ok(hx, hy); it++) { var vx = o[0] - hx, vy = o[1] - hy, vl = Math.hypot(vx, vy) || 1; hx += vx / vl * 0.25; hy += vy / vl * 0.25; }
        var dx = hx - o[0], dy = hy - o[1];
        return ell(dx * ca + dy * sa, -dx * sa + dy * ca, h[2], h[2], 1);
      });
    }
    function rc(x0, x1, y0, y1) { return { rects: [[x0, y0, x1, y1]], outline: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }; }
    hb = taoHoBoi({ shared: U, dai: L22, sau: Dp, tabRong: 0.42 * L22, tabNhoRa: 3.0, tabTam: 0.24 * L22, deckSau: DS, mauNuoc: pal.nuoc, mauNuocSang: pal.nuoc_sang, seed: 3,
      phu: hoTron() });
    hb.group.applyMatrix4(poolM);
    function loc(lx, ly, lz) { return new THREE.Vector3(lx, ly, lz).applyMatrix4(poolM); }
    var gM = function (lx, ly, lz, rz) { var m = new THREE.Matrix4().makeRotationZ(ang + (rz || 0)); var v = loc(lx, ly, lz); m.setPosition(v.x, v.y, v.z); return m; };
    var yR = Dp + DS, rd = 4.6, fw = L22 - 1.0;
    // khung mai trang bo cong tren san go va phong sau, co 2 o kinh lay sang tren mai khung
    var gF = new THREE.ExtrudeGeometry(rrRing(fw, rd + 3.2, 2.4, 0.95), { depth: 0.6, bevelEnabled: false, curveSegments: 4 });
    RT.geo(gF, gM(0, yR + rd / 2 + 0.4, 4.7), C.trang, 0, 0, 1); gF.dispose();
    var gS = new THREE.BoxGeometry(fw - 1.9, rd + 1.3, 0.3); RT.geo(gS, gM(0, yR + rd / 2 + 0.4, 4.85), rgb('#d9d2c6'), 0, 0, 0);   // mai sang nhu anh tren cao CDT gS.dispose();
    [[-fw * 0.3, 0.5], [fw * 0.3, 0.5]].forEach(function (q, i) {          // hai o kinh lay sang
      var pts = [[-3.6, -1.6], [3.6, -1.6], [3.6, 1.6], [-3.6, 1.6]].map(function (c) { var v = loc(q[0] + c[0], yR + rd / 2 + 0.4 + c[1], 5.07); return [v.x, v.y, v.z]; });
      G.quad(pts[0], pts[1], pts[2], pts[3], [0, 0, 1], i ? C.kinhWing : rgb('#4f7ea6'), 0, 0, 0);
    });
    [[-fw / 2 + 0.5, yR - 0.2], [fw / 2 - 0.5, yR - 0.2], [-fw / 2 + 0.5, yR + rd + 1.6], [fw / 2 - 0.5, yR + rd + 1.6]].forEach(function (p) {
      var gp = new THREE.BoxGeometry(0.3, 0.3, 4.7); RT.geo(gp, gM(p[0], p[1], 2.35), C.trang, 0, 0, 0); gp.dispose();
    });
    // phong (34 thu gian, 33 sauna, 21): khoi thap, mat truoc kinh am vang
    var gR = new THREE.BoxGeometry(fw - 1.2, rd + 0.6, 3.6); RT.geo(gR, gM(0, yR + (rd + 0.6) / 2 + 0.6, 1.8), C.giuaToi, 0, 0, 0); gR.dispose();
    var n3 = new THREE.Vector3(0, -1, 0).transformDirection(poolM), pp = [[-fw / 2 + 0.7, 0.4], [fw / 2 - 0.7, 0.4], [fw / 2 - 0.7, 2.9], [-fw / 2 + 0.7, 2.9]].map(function (c) { var v = loc(c[0], yR + 0.58, c[1]); return [v.x, v.y, v.z]; });
    G.quad(pp[0], pp[1], pp[2], pp[3], [n3.x, n3.y, n3.z], C.sanh, 0, 2, 0);
    var gM1 = new THREE.BoxGeometry(6.4, 0.16, 2.6); RT.geo(gM1, gM(fw * 0.3, yR + 0.5, 2.2), rgb('#e8b923'), 0, 0, 0); gM1.dispose();
    var gM2 = new THREE.BoxGeometry(3.2, 0.2, 1.4); RT.geo(gM2, gM(fw * 0.3 - 1.2, yR + 0.5, 2.0), rgb('#2a76c9'), 0, 0, 0); gM2.dispose();
  })();

  /* ---- dung mesh ---- */
  var scene = new THREE.Scene(), root = new THREE.Group(); root.rotation.z = rotDeg * Math.PI / 180; scene.add(root);
  var solidMat = new THREE.ShaderMaterial({ vertexShader: VERT_SOLID, fragmentShader: FRAG_SOLID, uniforms: U, side: THREE.DoubleSide });
  var glassMat = new THREE.ShaderMaterial({ vertexShader: VERT_GLASS, fragmentShader: FRAG_GLASS, uniforms: U, side: THREE.DoubleSide });
  var meshes = [];
  var meshChiTiet = null;
  [[S, solidMat, false], [RT, solidMat, false], [G, glassMat, true], [DT, solidMat, false]].forEach(function (a, ai) {
    if (!a[0].I.length) return;
    var m = new THREE.Mesh(a[0].bufferGeometry(a[2]), a[1]); m.frustumCulled = false; root.add(m); meshes.push(m);
    if (ai === 3) { meshChiTiet = m; m.visible = false; window.__meshCT = m; }
  });
  if (F.I.length) {
    var facMat = new THREE.ShaderMaterial({ vertexShader: VERT_FAC, fragmentShader: FRAG_FAC_SRC(), uniforms: U, side: THREE.DoubleSide, extensions: { derivatives: true } });
    var mF = new THREE.Mesh(F.bufferGeometry(), facMat); mF.frustumCulled = false; root.add(mF); meshes.push(mF);
  }
  if (hb) root.add(hb.group);
  var stats = { tamGiac: (S.I.length + RT.I.length + G.I.length) / 3, chiTiet: DT.I.length / 3 };
  [[S, 'solid'], [RT, 'mai'], [G, 'kinh']].forEach(function (a) { stats[a[1]] = a[0].I.length / 3; });
  S = null; RT = null; G = null; F = null; DT = null;

  /* ---- bong do len toa nha: shadow map ve lai moi khi mat troi doi huong hoac khi cat tang ---- */
  var bongCo = opts.bongCo === undefined ? 2048 : opts.bongCo, bongRT = null, bongCam = null, bongMat = null, bongKey = '';
  var bongCau = (function () { var b = new THREE.Box3(); meshes.forEach(function (m) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox); }); return b.getBoundingSphere(new THREE.Sphere()); })();
  function veBong(gl) {
    var s = U.uSun.value;
    if (!bongCo || s.z < 0.05 || U.uSunCol.value.x < 0.02) { U.uCoBong.value = 0; bongKey = ''; return; }
    var key = [s.x.toFixed(4), s.y.toFixed(4), s.z.toFixed(4), U.uCutA.value, U.uCutB.value, hb ? hb.group.visible : 0].join(',');
    if (key === bongKey) return;
    bongKey = key;
    if (!bongRT) {
      bongRT = new THREE.WebGLRenderTarget(bongCo, bongCo, { depthBuffer: true });
      bongRT.depthTexture = new THREE.DepthTexture(bongCo, bongCo); bongRT.depthTexture.type = THREE.UnsignedIntType;
      bongCam = new THREE.OrthographicCamera(); root.add(bongCam);
      bongMat = new THREE.ShaderMaterial({ vertexShader: VERT_BONG, fragmentShader: FRAG_BONG, uniforms: U, side: THREE.DoubleSide });
      U.uBong.value = bongRT.depthTexture; U.uBongPx.value.set(1 / bongCo, 1 / bongCo);
    }
    var R = bongCau.radius, c = bongCau.center;
    bongCam.left = -R; bongCam.right = R; bongCam.top = R; bongCam.bottom = -R; bongCam.near = 1; bongCam.far = 2 * R + 40;
    bongCam.position.set(c.x + s.x * (R + 20), c.y + s.y * (R + 20), c.z + s.z * (R + 20));
    if (Math.abs(s.z) > 0.98) bongCam.up.set(0, 1, 0); else bongCam.up.set(0, 0, 1);
    root.updateMatrixWorld(true);
    bongCam.lookAt(root.localToWorld(c.clone()));
    bongCam.updateProjectionMatrix(); bongCam.updateMatrixWorld(true);
    var prev = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    try {
      renderer.resetState();
      scene.overrideMaterial = bongMat;
      renderer.setRenderTarget(bongRT); renderer.clear(false, true, false);
      renderer.render(scene, bongCam);
      U.uMaBong.value.multiplyMatrices(bongCam.projectionMatrix, bongCam.matrixWorldInverse).multiply(root.matrixWorld);
      U.uCoBong.value = 1;
    } catch (e) { console.error('Bong toa nha loi', e); U.uCoBong.value = 0; bongCo = 0; }
    scene.overrideMaterial = null; renderer.setRenderTarget(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prev);
  }

  var poolLL = { lon: lon0, lat: lat0 };
  if (hb) {
    var pc = new THREE.Vector3(0, hb.kichThuoc.sau / 2, 0).applyMatrix4(poolM), rr0 = rotDeg * Math.PI / 180;
    poolLL = { lon: lon0 + (pc.x * Math.cos(rr0) - pc.y * Math.sin(rr0)) / kx, lat: lat0 + (pc.x * Math.sin(rr0) + pc.y * Math.cos(rr0)) / ky };
  }

  /* ---- custom layer ---- */
  var renderer = null, camera = null, mc = null, scale = 1, anim = true, lastAnim = 0, timer = 0;
  function poolOn() { return hb && hb.group.visible && !document.hidden && map.getZoom() >= 17.8 && !(window.__yeu && window.__yeu.dung_hoat_canh); }
  var layer = {
    id: 'khoi-toa', type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false; renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      camera = new THREE.Camera();
      mc = opts.maplibregl.MercatorCoordinate.fromLngLat([lon0, lat0], 0);
      scale = mc.meterInMercatorCoordinateUnits();
    },
    render: function (gl, matrix) {
      var mm = matrix && matrix.length === 16 ? matrix : (matrix && (matrix.defaultProjectionData ? matrix.defaultProjectionData.mainMatrix : matrix.modelViewProjectionMatrix));
      var l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(scale, -scale, scale));
      camera.projectionMatrix.fromArray(mm).multiply(l);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      var b = map.getBearing() * Math.PI / 180, p = map.getPitch() * Math.PI / 180;
      U.uView.value.set(-Math.sin(b) * Math.sin(p), -Math.cos(b) * Math.sin(p), Math.cos(p)).normalize();
      var nowS = performance.now() / 1000;
      if (hb && poolOn() && nowS - lastAnim > 0.03) { hb.update(nowS); lastAnim = nowS; }
      if (meshChiTiet) { var Yv = window.__yeu || {}; meshChiTiet.visible = !!((map.getZoom() >= 17.8 || Yv.luon_chi_tiet) && !Yv.bo_chi_tiet); }
      U.uVH.value = map.getCanvas().clientWidth || gl.drawingBufferWidth;
      veBong(gl);
      try {
        renderer.resetState();
        renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        renderer.render(scene, camera); window.__triKhoi = renderer.info.render.triangles;
      } catch (e) { console.error('Khoi toa 3D loi khi ve', e); if (opts.onFail) opts.onFail(); }
      if (anim && poolOn()) xinNhip(map);   // nhip chung 30 hinh/giay (may yeu 20), dung khi an tab
    }
  };

  /* ---- bong do theo nang: chieu khoi de, hai thap va canh noi xuong mat dat theo huong mat troi (lop rieng, ve sau cung) ---- */
  var f5 = fl('5');
  var casters = [{ ring: ccw(K.vong_de), h: f5 ? f5.top : 20 }, { ring: ccw(K.vong_A), h: zTow }, { ring: ccw(K.vong_B), h: zTow }, { ring: ccw(K.vong_canh), h: zTop }];
  casters.forEach(function (c) { c.tris = THREE.ShapeUtils.triangulateShape(c.ring.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), []); });
  var shScene = new THREE.Scene(), shRoot = new THREE.Group(); shRoot.rotation.z = rotDeg * Math.PI / 180; shScene.add(shRoot);
  // cac manh bong chong len nhau: dung bo dem stencil de moi diem chi to mot lan (khong dam them o cho chong)
  var shMat = new THREE.MeshBasicMaterial({ color: 0x1f2a3a, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  var shMesh = new THREE.Mesh(new THREE.BufferGeometry(), shMat); shMesh.frustumCulled = false; shRoot.add(shMesh);
  var shOn = false, shRenderer = null;
  function buildShadow() {
    var sv = U.uSun.value; if (sv.z <= 0.02) { shMesh.visible = false; return; }
    var ox = -sv.x / sv.z, oy = -sv.y / sv.z, P = [], Z = 0.12;
    var lim = 6; var k = Math.hypot(ox, oy); if (k > lim) { ox *= lim / k; oy *= lim / k; }   // nang rat thap: gioi han bong dai 6 lan chieu cao
    casters.forEach(function (c) {
      var r = c.ring, n = r.length, dx = ox * c.h, dy = oy * c.h;
      c.tris.forEach(function (t) { [0, 1, 2].forEach(function (j) { var q = r[t[j]]; P.push(q[0] + dx, q[1] + dy, Z); }); });   // dinh khoi chieu xuong
      for (var i = 0; i < n; i++) {                                    // mat ben cua khoi chieu xuong dat
        var a = r[i], b = r[(i + 1) % n];
        P.push(a[0], a[1], Z, b[0], b[1], Z, b[0] + dx, b[1] + dy, Z, a[0], a[1], Z, b[0] + dx, b[1] + dy, Z, a[0] + dx, a[1] + dy, Z);
      }
    });
    shMesh.geometry.dispose(); var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); shMesh.geometry = g; shMesh.visible = true;
  }
  var shLayer = {
    id: 'bong-nang', type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) { shRenderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); shRenderer.autoClear = false; shRenderer.setPixelRatio(1); },
    render: function (gl, matrix) {
      if (!shOn || !shMesh.visible || !camera) return;
      try { shRenderer.resetState(); shRenderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearStencil(0); gl.clear(gl.STENCIL_BUFFER_BIT); shRenderer.render(shScene, camera); } catch (e) { console.error('Bong nang loi', e); shOn = false; }
    }
  };

  function applyPool() { if (hb) { var vis = U.uCutA.value >= zTop && U.uCutB.value >= zTop; hb.group.visible = vis; hb.setCut(Math.min(U.uCutA.value, U.uCutB.value)); } }
  var api = {
    layer: layer,
    add: function () {
      map.addLayer(layer, opts.beforeId);
      // anh van va bau troi nap SAU khi toa da hien (map idle + tre), toa hien truoc bang mau phang
      map.once('idle', function () { setTimeout(function () {
        var ld = new THREE.TextureLoader(), n = 0, done = function () { if (++n === 9) { U.uTexOn.value = 1; U.uSkyOn.value = 1; map.triggerRepaint(); } };
        function tx(u, setter, rep, mip) { ld.load(u, function (t) { if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = !!mip; t.anisotropy = 4; t.needsUpdate = true; setter(t); done(); }, undefined, function () { done(); }); }
        tx('img/vat-lieu/plaster_grey_04_diff.jpg', function (t) { U.uTex.value = t; }, true, true);
        tx('img/vat-lieu/plaster_grey_04_nor_gl.jpg', function (t) { U.uNor.value = t; }, true, true);
        [['rectangular_facade_tiles_02', 'uTile', 'uTileN'], ['concrete_floor_01', 'uConc', 'uConcN'], ['oak_wood_planks', 'uWood', 'uWoodN']].forEach(function (q) {
          tx('img/vat-lieu/' + q[0] + '_diff.jpg', function (t) { U[q[1]].value = t; }, true, true);
          tx('img/vat-lieu/' + q[0] + '_nor_gl.jpg', function (t) { U[q[2]].value = t; }, true, true);
        });
        tx('img/vat-lieu/bau-troi.jpg', function (t) { U.uSkyT.value = t; }, false, false);
      }, 800); });
    },
    /* cat bo phan cao hon h (met). th = 'A' | 'B' chi cat mot toa, bo trong thi cat ca hai. null = hien du ca hai. */
    setCut: function (h, th) {
      var v = (h === null || h === undefined) ? 1e5 : h;
      if (th === 'A') U.uCutA.value = v; else if (th === 'B') U.uCutB.value = v; else { U.uCutA.value = v; U.uCutB.value = v; }
      applyPool(); map.triggerRepaint();
    },
    setHover: function (lo, hi) { U.uHoverLo.value = lo === null ? -1 : lo; U.uHoverHi.value = lo === null ? -1 : hi; map.triggerRepaint(); },
    /* tia nhin tu diem man hinh (px, py tinh tu goc tren trai canvas) trong he cuc bo (met): tra ve diem gan va diem xa */
    tia: function (px, py) {
      if (!camera) return null;
      var cv = map.getCanvas(), W = cv.clientWidth, Hh = cv.clientHeight;
      var nx = px / W * 2 - 1, ny = 1 - py / Hh * 2;
      var a = new THREE.Vector4(nx, ny, -1, 1).applyMatrix4(camera.projectionMatrixInverse), b = new THREE.Vector4(nx, ny, 1, 1).applyMatrix4(camera.projectionMatrixInverse);
      a.divideScalar(a.w); b.divideScalar(b.w);
      var rr = rotDeg * Math.PI / 180, c = Math.cos(-rr), sn = Math.sin(-rr);   // bo xoay cua root de ve he Dong / Bac
      function q(v) { return [v.x * c - v.y * sn, v.x * sn + v.y * c, v.z]; }
      return { a: q(a), b: q(b) };
    },
    /* to mot can tren mat ngoai khi re chuot: vong (lon, lat) cua can, truc can (do, he Dong / Bac), cao do day / nap tang. null = tat */
    setUnitHover: function (ringLL, trucDeg, lo, hi) {
      if (!ringLL) { U.uHlOn.value = 0; map.triggerRepaint(); return; }
      var rr = -rotDeg * Math.PI / 180, a = (trucDeg || 0) * Math.PI / 180 + rr, ux = Math.cos(a), uy = Math.sin(a);
      var pts = ringLL.map(function (p) { var x = (p[0] - lon0) * kx, y = (p[1] - lat0) * ky; return [x * Math.cos(rr) - y * Math.sin(rr), x * Math.sin(rr) + y * Math.cos(rr)]; });
      var a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      pts.forEach(function (p) { var s1 = p[0] * ux + p[1] * uy, s2 = -p[0] * uy + p[1] * ux; a0 = Math.min(a0, s1); a1 = Math.max(a1, s1); b0 = Math.min(b0, s2); b1 = Math.max(b1, s2); });
      var ca = (a0 + a1) / 2, cb = (b0 + b1) / 2;
      U.uHlBox.value.set(ux * ca - uy * cb, uy * ca + ux * cb, (a1 - a0) / 2 + 0.7, (b1 - b0) / 2 + 0.7);
      U.uHlU.value.set(ux, uy); U.uHlZ.value.set(lo, hi); U.uHlOn.value = 1; map.triggerRepaint();
    },
    /* lam sang nhe mot thap khi re chuot: 'A' (thap trai), 'B' (thap phai), null = tat */
    setTowerHover: function (th) { U.uTwH.value = th === 'A' ? 0 : (th === 'B' ? 1 : -1); map.triggerRepaint(); },
    /* bat/tat hoat anh nuoc va nguoi boi */
    setAnim: function (on) { anim = !!on; map.triggerRepaint(); },
    // az: do tu Bac theo chieu kim dong ho; alt: do cao mat troi (do). Tra ve muc ban dem 0..1.
    setSun: function (az, alt) {
      var a = az * Math.PI / 180, h = alt * Math.PI / 180;
      var rr = -rotDeg * Math.PI / 180, sx = Math.sin(a) * Math.cos(h), sy = Math.cos(a) * Math.cos(h);
      U.uSun.value.set(sx * Math.cos(rr) - sy * Math.sin(rr), sx * Math.sin(rr) + sy * Math.cos(rr), Math.sin(h)).normalize();
      var day = Math.max(0, Math.min(1, (alt + 2) / 10)), night = 1 - Math.max(0, Math.min(1, (alt + 6) / 8)), low = 1 - Math.max(0, Math.min(1, alt / 40));
      var inten = day * (0.28 + 0.18 * Math.min(1, Math.sin(Math.max(h, 0)) * 1.4));
      U.uSunCol.value.set(inten, inten * (0.97 - 0.18 * low), inten * (0.92 - 0.34 * low));
      var amb = [0.88, 0.88, 0.91], nb = [0.40, 0.42, 0.56], ga = [0.68, 0.65, 0.60], gn = [0.20, 0.20, 0.28];
      U.uAmb.value.set(amb[0] + (nb[0] - amb[0]) * night, amb[1] + (nb[1] - amb[1]) * night, amb[2] + (nb[2] - amb[2]) * night);
      U.uAmbGround.value.set(ga[0] + (gn[0] - ga[0]) * night, ga[1] + (gn[1] - ga[1]) * night, ga[2] + (gn[2] - ga[2]) * night);
      var sd = new THREE.Color('#9cc4ef'), sn = new THREE.Color('#0b1a3a');
      U.uSky.value.set(sd.r + (sn.r - sd.r) * night, sd.g + (sn.g - sd.g) * night, sd.b + (sn.b - sd.b) * night);
      U.uNight.value = night;
      if (shOn) buildShadow();
      map.triggerRepaint(); return night;
    },
    /* bat / tat bong do theo nang (tab Nang) */
    setShadow: function (on) {
      shOn = !!on;
      if (shOn) { if (!map.getLayer('bong-nang')) map.addLayer(shLayer); else map.moveLayer('bong-nang'); buildShadow(); }
      map.triggerRepaint();
    },
    info: { lon0: lon0, lat0: lat0, ho_boi: { lon: poolLL.lon, lat: poolLL.lat, huong_deg: Math.round(K.canh_noi.goc_truc_deg), nguoi: hb ? hb.soNguoi : 0, ghe: hb ? hb.soGhe : 0, du: hb ? hb.soDu : 0 }, tam_giac: stats, tach_thap_x_m: splitX }
  };
  return api;
}

/* nhip ve chung cho moi hoat canh: mot bo hen gio duy nhat (30 lan/giay, may yeu 20) thay cho moi module tu dat setTimeout rieng */
function xinNhip(map) { var N = window.__nhip || (window.__nhip = { t: 0, last: 0 }); if (N.t) return; var Y = window.__yeu || {}, gap = (!map.isMoving() && map.getPixelRatio() > 1.2) ? 100 : (Y.yeu ? 50 : 33); /* dung yen ve net gap doi: hoat canh cham lai 10 lan/giay */ N.t = setTimeout(function () { N.t = 0; N.last = performance.now(); map.triggerRepaint(); }, Math.max(0, gap - (performance.now() - N.last))); }
