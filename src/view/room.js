// The attic: wall, furniture, movable props and the lamp.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { dims, TOP } from '../game/level1.js';
import { wood, planks, plaster, cover, rng } from './textures.js';

const VERMILION = '#e8553a', GOLD = '#f3c35c';
export const WALL_TOP = 13, EAVES = 7.6;

export function buildRoom({ small }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#120e19');
  scene.fog = new THREE.Fog('#120e19', 26, 52);

  // Everything registered here dissolves away in 2D.
  const faders = [];
  const mat = (o) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.75, alphaHash: true, ...o });
    faders.push(m);
    return m;
  };
  const props = new THREE.Group();
  scene.add(props);
  const mesh = (geo, material, x, y, z, parent = props, cast = true) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = cast; m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const rbox = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

  const oak = wood('#7b5138', '#2e1710', 1), walnut = wood('#5d3b2c', '#1e0f0c', 2), pale = wood('#a87a52', '#54301d', 4);
  const turned = walnut.clone(); turned.rotation = Math.PI / 2; turned.repeat.set(1, 1); turned.needsUpdate = true;
  const oakM = mat({ map: oak }), walnutM = mat({ map: walnut }), paleM = mat({ map: pale }), doorM = mat({ map: turned, roughness: 0.6 });
  const brassM = mat({ color: '#d9a441', metalness: 0.55, roughness: 0.32, emissive: '#5a3a08', emissiveIntensity: 0.35 });
  const darkM = mat({ color: '#231a2b', roughness: 0.9 });

  /* ---- wall: a gable end framed in timber ---- */
  const wallTex = plaster();
  wallTex.repeat.set(1 / 22, 1 / WALL_TOP); wallTex.offset.x = 0.5; // one tile covers the whole gable
  const gable = new THREE.Shape([[-11, 0], [11, 0], [11, EAVES], [0, WALL_TOP], [-11, EAVES]].map((p) => new THREE.Vector2(...p)));
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(gable), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 1, emissive: '#ffe9c4', emissiveMap: wallTex, emissiveIntensity: 0 }));
  wall.receiveShadow = true;
  scene.add(wall);

  const frameM = new THREE.MeshStandardMaterial({ map: walnut, roughness: 0.85 });
  const beam = (x, y, len, rot, w = 0.7, z = 0.12) => {
    const m = new THREE.Mesh(rbox(len, w, 0.4, 0.06), frameM);
    m.position.set(x, y, z); m.rotation.z = rot; m.receiveShadow = true;
    scene.add(m);
  };
  const slope = Math.atan2(WALL_TOP - EAVES, 11), slopeLen = Math.hypot(11, WALL_TOP - EAVES) + 1;
  beam(-5.6, (WALL_TOP + EAVES) / 2 + 0.15, slopeLen, slope);
  beam(5.6, (WALL_TOP + EAVES) / 2 + 0.15, slopeLen, -slope);
  beam(-11.15, EAVES / 2, EAVES + 0.4, Math.PI / 2, 0.7);
  beam(11.15, EAVES / 2, EAVES + 0.4, Math.PI / 2, 0.7);

  // Round attic window with a cold night sky behind it
  const win = new THREE.Group();
  win.position.set(0, 9.7, 0.05);
  scene.add(win);
  win.add(new THREE.Mesh(new THREE.CircleGeometry(1.15, 48), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p;
      float h(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7)))*43758.5); }
      void main(){
        vec3 c = mix(vec3(.035,.035,.10), vec3(.10,.09,.22), smoothstep(1.,-1.,p.y));
        vec2 g = p*9., id = floor(g); float s = h(id);
        c += step(.86,s)*smoothstep(.16,.0,length(fract(g)-.5-(vec2(h(id+3.),h(id+7.))-.5)*.5))*vec3(.8,.85,1.);
        float m = smoothstep(.27,.255,length(p-vec2(.42,.4))) * smoothstep(.24,.26,length(p-vec2(.54,.47)));
        gl_FragColor = vec4(c + m*vec3(.95,.93,.85), 1.);
      }`,
  })));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.14, 12, 56), frameM);
  const barH = new THREE.Mesh(rbox(2.3, 0.09, 0.1, 0.03), frameM), barV = barH.clone();
  barV.rotation.z = Math.PI / 2;
  win.add(ring, barH, barV);

  /* ---- floor and side wall ---- */
  const floorTex = planks();
  floorTex.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7, alphaHash: true }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 15); floor.receiveShadow = true;
  scene.add(floor);
  // Seen only in 2D: the cut edge of the floor
  const cut = new THREE.Mesh(new THREE.PlaneGeometry(60, 12), new THREE.MeshBasicMaterial({ color: '#1a1322' }));
  cut.position.set(0, -6, 0);
  scene.add(cut);
  const skirt = new THREE.Mesh(rbox(22, 0.55, 0.12, 0.03), frameM);
  skirt.position.set(0, 0.27, 0.0); skirt.receiveShadow = true;
  scene.add(skirt);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), mat({ map: walnut, color: '#c0aed6', roughness: 0.95 }));
  side.rotation.y = Math.PI / 2; side.position.set(-11.4, 3.4, 13); side.receiveShadow = true;
  scene.add(side);

  /* ---- cabinets ---- */
  const cabinet = (d, seed) => {
    const w = d.x1 - d.x0, h = d.y1 - d.y0, depth = d.z1 - d.z0, cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2;
    const g = new THREE.Group(); g.position.set(cx, 0, cz); props.add(g);
    mesh(rbox(w, 0.2, depth, 0.04), paleM, 0, h - 0.1, 0, g);                 // top, flush with the analytic outline
    mesh(rbox(w - 0.14, h - 0.45, depth - 0.1), oakM, 0, h / 2 + 0.02, -0.05, g);
    mesh(rbox(w, 0.24, depth, 0.04), walnutM, 0, 0.24, 0, g);
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.16, 12), brassM, s * (w / 2 - 0.35), 0.08, 0, g);
    const f = depth / 2 - 0.09;
    const r = rng(seed), n = 3, pw = (w - 0.5) / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.25 + pw * (i + 0.5);
      if (i === seed % n) {
        for (let k = 0; k < 4; k++) {
          const dh = 0.75, y = 0.86 + k * (dh + 0.05);
          mesh(rbox(pw - 0.12, dh, 0.12, 0.05), doorM, x, y, f, g);
          mesh(new THREE.SphereGeometry(0.07, 14, 10), brassM, x, y, f + 0.1, g);
        }
      } else {
        mesh(rbox(pw - 0.12, 3.15, 0.1, 0.05), doorM, x, 2.0, f, g);
        mesh(rbox(pw - 0.52, 2.65, 0.07, 0.03), oakM, x, 2.0, f + 0.05, g);
        mesh(new THREE.SphereGeometry(0.075, 14, 10), brassM, x + (r() > 0.5 ? 1 : -1) * (pw / 2 - 0.17), 2.05, f + 0.09, g);
      }
    }
  };
  cabinet(dims.cabL, 2); cabinet(dims.cabR, 3);

  /* ---- clutter: kept inside the cabinets' shadows so it never adds ground ---- */
  const trunk = new THREE.Group(); trunk.position.set(-6.9, 0, 2.1); trunk.rotation.y = 0.12; props.add(trunk);
  mesh(rbox(2.3, 0.95, 1.2, 0.07), walnutM, 0, 0.5, 0, trunk);
  mesh(rbox(2.36, 0.36, 1.26, 0.14), oakM, 0, 1.12, 0, trunk);
  for (const x of [-0.75, 0.75]) mesh(rbox(0.13, 1.3, 1.3, 0.03), brassM, x, 0.67, 0, trunk);
  mesh(rbox(0.26, 0.3, 0.08, 0.03), brassM, 0, 0.95, 0.63, trunk);
  const muted = ['#58507a', '#7d6a8c', '#44617a', '#8c7752'];
  const stack = (x, z, n, y0, seed) => {
    const r = rng(seed); let y = y0;
    for (let i = 0; i < n; i++) {
      const h = 0.13 + r() * 0.1, w = 0.85 + r() * 0.3;
      const b = new THREE.Group(); b.position.set(x + r() * 0.1, y + h / 2, z); b.rotation.y = (r() - 0.5) * 0.7; props.add(b);
      const c = mat({ color: muted[(i + seed) % 4] });
      mesh(rbox(w, h, 0.62, 0.025), c, 0, 0, 0, b);
      mesh(rbox(w - 0.06, h - 0.05, 0.6, 0.01), mat({ color: '#d8cbb0' }), 0.05, 0, 0.03, b);
      y += h;
    }
  };
  stack(-7.2, 2.1, 3, 1.3, 1); stack(7.4, 2.0, 5, 0, 2);
  const globe = new THREE.Group(); globe.position.set(7.0, 0, 3.4); props.add(globe);
  mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.1, 24), walnutM, 0, 0.05, 0, globe);
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 10), brassM, 0, 0.28, 0, globe);
  mesh(new THREE.SphereGeometry(0.46, 28, 20), mat({ color: '#4d6a78', roughness: 0.45 }), 0, 0.92, 0, globe);
  const arc = mesh(new THREE.TorusGeometry(0.54, 0.03, 8, 40, Math.PI * 1.15), brassM, 0, 0.92, 0, globe); arc.rotation.z = -1.9;

  // Worn rug
  const rug = mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.03, 56), mat({ color: '#4b3a63', roughness: 1 }), 0, 0.02, 5.6, props, false);
  const rug2 = mesh(new THREE.RingGeometry(2.9, 3.15, 56), mat({ color: '#9a7f56', roughness: 1 }), 0, 0.04, 5.6, props, false); rug2.rotation.x = -Math.PI / 2;
  rug.scale.z = rug2.scale.y = 0.8;

  /* ---- table for the cat ---- */
  const T = dims.table, tw = T.x1 - T.x0, tx = (T.x0 + T.x1) / 2, tz = (T.z0 + T.z1) / 2;
  mesh(rbox(tw, T.y1 - T.y0, T.z1 - T.z0, 0.04), paleM, tx, (T.y0 + T.y1) / 2, tz);
  mesh(rbox(tw - 0.2, 0.3, T.z1 - T.z0 - 0.16, 0.03), walnutM, tx, T.y0 - 0.14, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.075, 0.045, T.y0, 12), walnutM, tx + sx * (tw / 2 - 0.16), T.y0 / 2, tz + sz * 0.28);
  }
  mesh(rbox(tw - 0.3, 0.07, 0.55, 0.02), walnutM, tx, 1.1, tz);

  /* ---- movables: vermilion ---- */
  const hot = (o) => mat({ color: VERMILION, roughness: 0.5, emissive: VERMILION, emissiveIntensity: 0.16, ...o });

  // Book on its stand. The stand slides in a groove on the floor.
  const B = dims.book, book = new THREE.Group(); props.add(book);
  const bh = B.y1 - B.y0, bd = B.z1 - B.z0, bz = (B.z0 + B.z1) / 2, by = (B.y0 + B.y1) / 2;
  const bookM = hot();
  const coverM = hot({ color: '#ffffff', map: cover(), emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 });
  mesh(rbox(B.hw * 2, 0.045, bd, 0.02), bookM, 0, B.y1 - 0.0225, bz, book);
  mesh(rbox(B.hw * 2, 0.045, bd, 0.02), bookM, 0, B.y0 + 0.0225, bz, book);
  mesh(rbox(B.hw * 2 - 0.04, bh - 0.06, bd - 0.06, 0.01), mat({ color: '#eadfc6' }), 0, by, bz + 0.02, book);
  mesh(rbox(B.hw * 2, bh, 0.07, 0.03), bookM, 0, by, B.z0 + 0.035, book);
  const face = mesh(new THREE.PlaneGeometry(B.hw * 2 - 0.05, bd - 0.05), coverM, 0, B.y1 + 0.003, bz, book, false); face.rotation.x = -Math.PI / 2;
  const C = dims.cradle;
  mesh(rbox(C.hw * 2, C.y1 - C.y0, C.z1 - C.z0, 0.03), brassM, 0, (C.y0 + C.y1) / 2, bz, book);
  mesh(new THREE.CylinderGeometry(dims.pole.r, dims.pole.r, dims.pole.y1, 16), brassM, 0, dims.pole.y1 / 2, dims.pole.z, book);
  const knob = new THREE.LatheGeometry([[0, 0], [0.55, 0], [0.55, 0.06], [0.42, 0.12], [0.16, 0.2], [0.12, 0.42], [0.17, 0.5], [0.08, 0.6]].map((p) => new THREE.Vector2(...p)), 32);
  mesh(knob, bookM, 0, 0.02, dims.pole.z, book);
  const groove = mesh(rbox(4.6, 0.02, 0.12, 0.01), darkM, 0, 0.015, dims.pole.z, props, false);
  groove.castShadow = false;

  // Loaf-shaped cat ornament
  const cat = new THREE.Group(); cat.position.set(0, TOP, dims.catZ); props.add(cat);
  const catM = hot({ roughness: 0.28 });
  const blob = ([x, y, z, rx, ry, rz]) => { const m = mesh(new THREE.SphereGeometry(1, 32, 24), catM, x, y, z, cat); m.scale.set(rx, ry, rz); return m; };
  blob(dims.cat.body); blob(dims.cat.head); blob(dims.cat.tail);
  // Flattened cones whose silhouette is exactly the analytic ear triangle
  for (const [x0, x1, tip] of dims.cat.ears) {
    const [y0, y1] = dims.cat.earY, h = y1 - y0, geo = new THREE.ConeGeometry((x1 - x0) / 2, h, 24);
    geo.translate(0, h / 2, 0);
    const P = geo.attributes.position, mid = (x0 + x1) / 2;
    for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) + (tip - mid) * (P.getY(i) / h));
    mesh(geo, catM, mid, y0, 0.02, cat);
  }
  const creamM = mat({ color: '#fbeedb', roughness: 0.4 }), inkM = mat({ color: '#2a2238', roughness: 0.4 });
  for (const x of [-0.37, -0.24]) { const e = mesh(new THREE.TorusGeometry(0.026, 0.008, 6, 14, Math.PI), inkM, x, 0.36, 0.215, cat, false); e.rotation.z = Math.PI; }
  mesh(new THREE.SphereGeometry(0.016, 10, 8), creamM, -0.305, 0.325, 0.222, cat, false);
  const collar = mesh(new THREE.TorusGeometry(0.13, 0.022, 8, 28), brassM, -0.22, 0.25, 0.07, cat, false); collar.rotation.set(1.2, 0.5, 0);
  mesh(rbox(1.2, 0.012, 0.09, 0.005), darkM, 4.45, TOP + 0.002, dims.catZ, props, false);

  /* ---- lamp ---- */
  const PIVOT = 11.4;
  const lamp = new THREE.Group(); lamp.position.set(0, PIVOT, 10); props.add(lamp);     // swings from here
  const drop = PIVOT - TOP;
  mesh(new THREE.CylinderGeometry(0.025, 0.025, drop - 0.5, 8), darkM, 0, -(drop - 0.5) / 2, 0, lamp, false);
  mesh(rbox(0.5, 0.16, 0.5, 0.05), brassM, 0, 0, 0, lamp, false);
  mesh(rbox(0.24, 0.2, 9, 0.03), walnutM, 0, PIVOT + 0.14, 6.6, props, false);             // ceiling track
  const head = new THREE.Group(); head.position.y = -drop; head.rotation.x = -Math.PI / 2 + 0.12; lamp.add(head);
  const shadeGeo = new THREE.LatheGeometry([[0.1, 0.42], [0.16, 0.4], [0.2, 0.3], [0.3, 0.2], [0.5, 0.04], [0.6, -0.14], [0.63, -0.16]].map((p) => new THREE.Vector2(...p)), 40);
  // The bulb sits inside the shade, so real lighting would burn it out: shade it by hand instead.
  const N = shadeGeo.attributes.normal, tint = new Float32Array(N.count * 3);
  for (let i = 0; i < N.count; i++) {
    const lit = 0.34 + 0.5 * Math.max(0, N.getZ(i) * 0.75 + N.getX(i) * 0.45 + N.getY(i) * 0.25);
    tint.set([lit, lit, lit], i * 3);
  }
  shadeGeo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const shadeM = new THREE.MeshBasicMaterial({ color: VERMILION, vertexColors: true, alphaHash: true });
  const innerM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 0.82, 0.38), side: THREE.BackSide, alphaHash: true });
  faders.push(shadeM, innerM);
  mesh(shadeGeo, shadeM, 0, 0, 0, head, false);
  const inner = mesh(shadeGeo, innerM, 0, 0, 0, head, false);
  inner.scale.setScalar(0.985);
  mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 16), brassM, 0, 0.46, 0, head, false);
  const bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.8), alphaHash: true }); faders.push(bulbM);
  const bulb = mesh(new THREE.SphereGeometry(0.17, 20, 16), bulbM, 0, -0.02, 0, head, false);

  /* ---- lights ---- */
  const spot = new THREE.SpotLight('#ffdca3', 1, 0, 1.16, 0.55, 1);
  spot.castShadow = true;
  spot.shadow.mapSize.setScalar(small ? 1024 : 2048);
  spot.shadow.camera.near = 0.4; spot.shadow.camera.far = 14;
  spot.shadow.bias = -0.0006; spot.shadow.normalBias = 0.02; spot.shadow.radius = small ? 2.4 : 4;
  spot.target.position.set(0, TOP, 0);
  scene.add(spot, spot.target);
  const spill = new THREE.PointLight('#ffb765', 9, 14, 1.6);                              // warm bounce on the floor
  scene.add(spill);
  const ambient = new THREE.HemisphereLight('#8c7cc4', '#6a464a', 0.85);
  scene.add(ambient);
  const moon = new THREE.DirectionalLight('#8fa0ff', 0.45); moon.position.set(9, 12, 9);
  scene.add(moon);

  /* ---- drag arrows ---- */
  const arrowGeo = new THREE.ConeGeometry(0.17, 0.34, 20);
  const arrows = {};
  const makeArrows = (parent, pos, axis, gap) => {
    const g = new THREE.Group(); g.position.copy(pos); parent.add(g);
    const m = new THREE.MeshBasicMaterial({ color: '#ff7a54', transparent: true, depthTest: false });
    const pair = [-1, 1].map((s) => {
      const c = new THREE.Mesh(arrowGeo, m);
      if (axis === 'x') c.rotation.z = -s * Math.PI / 2; else c.rotation.x = s * Math.PI / 2;
      c.renderOrder = 20; g.add(c);
      return { c, s };
    });
    return { g, m, pair, axis, gap };
  };
  arrows.lamp = makeArrows(props, new THREE.Vector3(0, TOP, 0), 'z', 1.05);
  arrows.book = makeArrows(book, new THREE.Vector3(0, B.y1 + 0.02, bz), 'x', B.hw + 0.45);
  arrows.cat = makeArrows(cat, new THREE.Vector3(0.03, 0.28, 0), 'x', 0.95);

  return { scene, floor, props, faders, wall, frameM, side, lamp, head, bulb, bulbM, inner, spot, spill, ambient, moon, book, cat, arrows, drop, PIVOT, hotMats: { lamp: shadeM, book: bookM, cat: catM }, GOLD };
}
