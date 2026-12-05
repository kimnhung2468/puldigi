/* La ban tu ve (chu Bac, Dong, Nam, Tay xoay theo bearing), nut 3D va nut Tu xoay.
   Thay cho NavigationControl cua MapLibre. */
export function initDieuHuong(o) {
  var map = o.map, GHIM = o.GHIM;
  var box = document.createElement('div'); box.className = 'dh'; box.id = 'dh';
  box.innerHTML =
    '<div class="dh-compass">' +
      '<svg class="dh-ring" viewBox="-30 -30 60 60" aria-hidden="true"><g id="dh-rot">' +
        '<circle r="28" fill="rgba(255,255,255,.96)" stroke="#dde3ee" stroke-width="1"/>' +
        '<path d="M0-27l3.2 7h-6.4z" fill="#8e1b2e"/>' +
        '<text x="0" y="-12" class="dh-n">B</text><text x="19.5" y="3.6" class="dh-l">Đ</text><text x="0" y="22" class="dh-l">N</text><text x="-19.5" y="3.6" class="dh-l">T</text>' +
      '</g></svg>' +
      '<button type="button" class="dh-ring-btn" aria-label="Quay về hướng Bắc" title="Quay về hướng Bắc"></button>' +
      '<button type="button" class="dh-3d" aria-label="Chuyển giữa nhìn nghiêng và nhìn thẳng" title="Nhìn nghiêng hoặc nhìn thẳng từ trên xuống">3D</button>' +
    '</div>' +
    '<button type="button" class="dh-auto" aria-pressed="false">Tự xoay</button>';
  document.body.appendChild(box);
  var rot = box.querySelector('#dh-rot'), b3 = box.querySelector('.dh-3d'), ba = box.querySelector('.dh-auto');
  var running = false, last = 0, self = false, raf = 0;

  function sync() {
    rot.setAttribute('transform', 'rotate(' + (-map.getBearing()).toFixed(1) + ')');
    b3.classList.toggle('on', map.getPitch() >= 30);
  }
  map.on('rotate', sync); map.on('pitch', sync); map.on('move', sync); sync();

  box.querySelector('.dh-ring-btn').addEventListener('click', function () { stop(); map.easeTo({ bearing: 0, duration: 800, essential: true }); });
  b3.addEventListener('click', function () { stop(); map.easeTo({ pitch: map.getPitch() >= 30 ? 0 : 60, duration: 800, essential: true }); });

  function tick(t) {
    if (!running) return;
    var dt = Math.min(0.1, (t - last) / 1000); last = t;
    self = true; map.jumpTo({ bearing: map.getBearing() + 5 * dt }); self = false;
    raf = requestAnimationFrame(tick);
  }
  function start() {
    if (running) return;
    running = true; ba.classList.add('on'); ba.setAttribute('aria-pressed', 'true'); ba.textContent = 'Dừng xoay';
    map.stop();
    var c = map.getCenter(), dx = (c.lng - GHIM[0]) * 111320 * Math.cos(GHIM[1] * Math.PI / 180), dy = (c.lat - GHIM[1]) * 111320;
    var go = function () { if (!running) return; last = performance.now(); raf = requestAnimationFrame(tick); };
    if (Math.hypot(dx, dy) > 150) {
      self = true; map.easeTo({ center: GHIM, duration: 900, essential: true }); self = false;
      map.once('moveend', go);
    } else go();
  }
  function stop() {
    if (!running) return;
    running = false; cancelAnimationFrame(raf); ba.classList.remove('on'); ba.setAttribute('aria-pressed', 'false'); ba.textContent = 'Tự xoay';
  }
  ba.addEventListener('click', function () { running ? stop() : start(); });
  // nguoi dung cham hoac keo ban do thi dung ngay
  ['mousedown', 'touchstart', 'wheel'].forEach(function (ev) { map.on(ev, stop); });
  map.on('dragstart', stop);
  // doi tab thi dung xoay
  new MutationObserver(function () { if (document.body.dataset.tab !== 'toa-nha' && document.body.dataset.tab !== 'tien-ich') stop(); }).observe(document.body, { attributes: true, attributeFilter: ['data-tab'] });
  var origFly = map.flyTo.bind(map);
  map.flyTo = function () { stop(); return origFly.apply(map, arguments); };
  return { stop: stop, start: start };
}
