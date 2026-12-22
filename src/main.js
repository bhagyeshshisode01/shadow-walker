import * as THREE from 'three';

// Placeholder scene: proves the toolchain works. Replaced by Level 1.
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('scene'), antialias: true });
const scene = new THREE.Scene();
scene.background = new THREE.Color('#120e19');
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}
addEventListener('resize', resize);
resize();
