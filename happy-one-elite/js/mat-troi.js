/* Vi tri mat troi, cong thuc SunCalc (public domain, Vladimir Agafonkin) viet lai gon, khong dung thu vien.
   Tra ve do cao (alt) va huong (az) theo do, az tinh tu Bac theo chieu kim dong ho. */
var rad = Math.PI / 180, dayMs = 86400000, J1970 = 2440588, J2000 = 2451545, E = rad * 23.4397;
function toDays(date) { return date.valueOf() / dayMs - 0.5 + J1970 - J2000; }
export function viTri(date, lat, lng) {
  var lw = rad * -lng, phi = rad * lat, d = toDays(date);
  var M = rad * (357.5291 + 0.98560028 * d);
  var C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  var L = M + C + rad * 102.9372 + Math.PI;
  var dec = Math.asin(Math.sin(L) * Math.sin(E));
  var ra = Math.atan2(Math.sin(L) * Math.cos(E), Math.cos(L));
  var H = rad * (280.16 + 360.9856235 * d) - lw - ra;
  var az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  var alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  return { az: (az / rad + 180 + 360) % 360, alt: alt / rad };
}
/* gio dia phuong Viet Nam (UTC+7) -> Date */
export function ngayGio(y, m, d, gio) { return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) + (gio - 7) * 3600000); }
