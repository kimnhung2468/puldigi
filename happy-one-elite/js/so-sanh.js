/* So sanh 2 den 4 can va sao chep link toi can (04/12/2026).
   Khong luu gi len may chu: danh sach so sanh nam trong bo nho trang, mat khi tai lai. Link dang #can=A-19.14.
   o = { mo(item), mota(item) -> { ma, th, tang, loai, dt, huong, nang: { he: txt, dong: txt } } } */
var TOI_DA = 4;

export function toast(text) {
  var t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = text; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 2200);
}

export function saoChepLink(maDayDu) {
  var url = location.origin + location.pathname + location.search + '#can=' + encodeURIComponent(maDayDu);
  function xong() { toast('Đã sao chép link căn ' + maDayDu); }
  function du() {
    var a = document.createElement('textarea'); a.value = url; a.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.appendChild(a); a.select();
    try { document.execCommand('copy'); xong(); } catch (e) { toast('Không sao chép được, hãy copy link trên thanh địa chỉ'); }
    a.remove();
  }
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(xong, du); else du();
}

export function initSoSanh(o) {
  var items = [];
  var bar = document.createElement('div'); bar.className = 'cmp-bar'; bar.hidden = true; document.body.appendChild(bar);
  var modal = document.createElement('div'); modal.className = 'cmp-modal'; modal.hidden = true; document.body.appendChild(modal);
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function key(it) { return it.th + '|' + it.tang + '|' + it.ma; }
  function ve() {
    bar.hidden = !items.length;
    if (!items.length) { modal.hidden = true; return; }
    var h = '<span class="cmp-t">So sánh</span>';
    items.forEach(function (it, i) { var d = o.mota(it); h += '<span class="cmp-chip">' + esc(d.maDayDu) + '<button type="button" data-i="' + i + '" aria-label="Bỏ căn ' + esc(d.maDayDu) + '">×</button></span>'; });
    h += '<button type="button" class="cmp-go"' + (items.length < 2 ? ' disabled' : '') + '>' + (items.length < 2 ? 'Chọn thêm 1 căn' : 'Xem bảng (' + items.length + ')') + '</button>';
    bar.innerHTML = h;
    bar.querySelectorAll('.cmp-chip button').forEach(function (b) { b.addEventListener('click', function () { items.splice(parseInt(b.dataset.i, 10), 1); ve(); if (!modal.hidden) bang(); }); });
    bar.querySelector('.cmp-go').addEventListener('click', bang);
  }
  function bang() {
    if (items.length < 2) { modal.hidden = true; return; }
    var rows = [['Mã căn', 'maDayDu'], ['Tháp', 'thapTen'], ['Tầng', 'tang'], ['Loại căn', 'loai'], ['Diện tích', 'dt'], ['Hướng ban công', 'huong'], ['Nắng ban công 21/6', 'nangHe'], ['Nắng ban công 21/12', 'nangDong']];
    var ds = items.map(o.mota), h = '<div class="cmp-card"><div class="cmp-head"><h3>So sánh căn</h3><button type="button" class="cmp-x" aria-label="Đóng">×</button></div><div class="cmp-scroll"><table class="cmp-t2"><tbody>';
    rows.forEach(function (r) {
      h += '<tr><th>' + r[0] + '</th>' + ds.map(function (d) { return '<td>' + (d[r[1]] === undefined || d[r[1]] === null || d[r[1]] === '' ? '<span class="mute">Chưa có</span>' : d[r[1]]) + '</td>'; }).join('') + '</tr>';
    });
    h += '<tr class="cmp-act"><th></th>' + ds.map(function (d, i) { return '<td><button type="button" class="btn" data-i="' + i + '">Xem trên mô hình</button></td>'; }).join('') + '</tr></tbody></table></div>';
    h += '<p class="cmp-foot">Diện tích theo mặt bằng chủ đầu tư. Nắng tính theo vị trí mặt trời và khối hai tháp, chưa tính nhà xung quanh, mây và mái che ban công. Mã căn ghép từ tháp, tầng và số căn trên mặt bằng CĐT.</p></div>';
    modal.innerHTML = h; modal.hidden = false;
    modal.querySelector('.cmp-x').addEventListener('click', function () { modal.hidden = true; });
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.hidden = true; });
    modal.querySelectorAll('.cmp-act .btn').forEach(function (b) { b.addEventListener('click', function () { modal.hidden = true; o.mo(items[parseInt(b.dataset.i, 10)]); }); });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) modal.hidden = true; });
  return {
    co: function (it) { return items.some(function (x) { return key(x) === key(it); }); },
    them: function (it) {
      if (items.some(function (x) { return key(x) === key(it); })) { items = items.filter(function (x) { return key(x) !== key(it); }); ve(); return false; }
      if (items.length >= TOI_DA) { toast('Chỉ so sánh tối đa ' + TOI_DA + ' căn, hãy bỏ bớt một căn'); return null; }
      items.push(it); ve(); return true;
    },
    dong: function () { modal.hidden = true; }
  };
}
