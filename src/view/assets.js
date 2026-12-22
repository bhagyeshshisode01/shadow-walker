// Loads the Poly Haven models and surfaces, and stands models exactly where their shadows are computed.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import shapes from '../game/shapes.js';

const BASE = import.meta.env.BASE_URL;

export async function loadAssets(models, onProgress = () => {}) {
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), img = new THREE.TextureLoader();
  const out = { models: {}, tex: {} };
  const tex = async (name, srgb) => {
    const t = await img.loadAsync(`${BASE}textures/${name}.webp`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    out.tex[name] = t;
  };
  const jobs = [
    ...models.map(async (m) => { out.models[m] = (await gltf.loadAsync(`${BASE}models/${m}.glb`)).scene; }),
    tex('wall_n'), tex('floor', true), tex('floor_n'), tex('floor_arm'),
  ];
  let done = 0;
  await Promise.all(jobs.map((j) => j.then(() => onProgress(++done / jobs.length))));
  return out;
}

/** A model stretched to size [w, h, d], its base centred on [x, y, z]. adapt(material) returns the material to use. */
export function stand(assets, { model, size, at }, adapt) {
  const { size: s, offset } = shapes[model], g = new THREE.Group(), inner = assets.models[model].clone();
  g.position.set(...at); g.scale.set(size[0] / s[0], size[1] / s[1], size[2] / s[2]);
  inner.position.set(-offset[0], -offset[1], -offset[2]); // the loaded scene root sits at the origin
  g.add(inner);
  const made = new Map();
  inner.traverse((o) => {
    if (!o.isMesh) return;
    if (!made.has(o.material)) made.set(o.material, adapt(o.material.clone()));
    o.material = made.get(o.material);
    o.castShadow = !o.material.transparent; o.receiveShadow = true;
  });
  return g;
}
