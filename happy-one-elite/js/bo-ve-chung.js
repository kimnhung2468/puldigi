/* Bo ve (THREE.WebGLRenderer) dung chung cho cac lop 3D tren canvas MapLibre.
   Truoc 05/12 moi lop tu tao mot WebGLRenderer rieng (8 lop): moi cai khoi tao ~100 ms that, ~300-470 ms khi CPU cham 4 lan, va giu them bo nho card do hoa.
   Gio mot canvas / mot ngu canh GL chi co MOT renderer; moi lop goi veChung() thay cho resetState + setViewport + render, tu dat lai khong gian mau va khung nhin.
   Dung trong lop:   onAdd: renderer = layBoVe(map, gl);      render: veChung(renderer, gl, scene, camera, THREE.LinearSRGBColorSpace)
   khoi-toa.js: noi vao bang dong  renderer = new THREE.WebGLRenderer({...});  ->  renderer = layBoVe(m, gl);  roi bo dong autoClear/setPixelRatio/outputColorSpace;  trong render thay 3 dong resetState/setViewport/render bang veChung(renderer, gl, scene, camera, THREE.LinearSRGBColorSpace) (xem TIEP-TUC-O-NHA.md, muc "Bo ve chung"). */
import * as THREE from '../vendor/three.module.min.js';
var kho = new WeakMap();
export function layBoVe(map, gl) {
  var r = kho.get(gl);
  if (!r) {
    r = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
    r.autoClear = false; r.setPixelRatio(1); r.outputColorSpace = THREE.LinearSRGBColorSpace;
    kho.set(gl, r);
  }
  return r;
}
export function veChung(r, gl, scene, camera, khongGianMau) {
  r.outputColorSpace = khongGianMau || THREE.LinearSRGBColorSpace;
  r.resetState();
  r.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  r.render(scene, camera);
}
