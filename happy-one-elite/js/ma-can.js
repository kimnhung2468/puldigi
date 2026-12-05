/* Ma can day du, dang A-19.14 (thap, tang, so can tren mat bang CDT).
   Nhung yeu cau 04/12/2026, thay quy tac cu "khong tu ghep ma".
   Mat bang CDT chi ghi thap + so can (A 14, B 12A) va noi ro "ma can ... chi nham muc dich minh hoa", khong co quy uoc ma day du.
   Vi vay moi cho can hien hoac doc ma day du deu di qua DUY NHAT file nay: muon doi quy uoc thi doi o day.
   ma ngan trong du lieu (A14, B12A) = thap + so can. */
export var GHI_CHU_MA = 'Mã căn ghép từ tháp, tầng và số căn trên mặt bằng CĐT.';

/* maNgan 'A14', tenTang '19' -> 'A-19.14' */
export function maCan(maNgan, tenTang) {
  return maNgan.charAt(0) + '-' + tenTang + '.' + maNgan.slice(1);
}

/* chuoi nguoi dung go hoac nam trong link -> { th, tang, ma } hoac null.
   Nhan: A-19.14, a19.14, a 19 14, A-19.12A. Khong nhan dang cu "A14 19" o day (o tim can van co cach rieng). */
export function phanTichMa(q) {
  var t = String(q || '').trim().toLowerCase().replace(/\s+/g, ' ');
  var m = t.match(/^([ab])\s*[-_ ]?\s*(\d{1,2}a?)\s*[.\- ]\s*(\d{1,2}a?)$/);
  if (!m) return null;
  var so = m[3]; if (/^\d$/.test(so)) so = '0' + so; else if (/^\d[a]$/.test(so)) so = '0' + so;
  return { th: m[1].toUpperCase(), tang: m[2].toUpperCase(), ma: m[1].toUpperCase() + so.toUpperCase() };
}

/* ma day du -> chuoi dung trong duong link (#can=A-19.14) */
export function duoiLink(maNgan, tenTang) { return 'can=' + encodeURIComponent(maCan(maNgan, tenTang)); }
