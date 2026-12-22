// The attic: wall, furniture, movable props and the lamp.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { level, solid } from '../game/level1.js';
import { wood, planks, plaster, cover, rng } from './textures.js';

const VERMILION = '#e8553a';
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

  /* ---- cabinets, clock and shelf: outer sizes match the analytic boxes exactly ---- */
  const knobGeo = new THREE.SphereGeometry(0.075, 14, 10);
  const cabinet = ([x0, x1, , h, z0, z1], n, drawers) => {
    const w = x1 - x0, depth = z1 - z0, f = depth / 2 - 0.09, pw = (w - 0.4) / n;
    const g = new THREE.Group(); g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); props.add(g);
    mesh(rbox(w, 0.2, depth, 0.04), paleM, 0, h - 0.1, 0, g);
    mesh(rbox(w - 0.08, h - 0.45, depth - 0.1), oakM, 0, h / 2 + 0.02, -0.05, g);
    mesh(rbox(w, 0.24, depth, 0.04), walnutM, 0, 0.24, 0, g);
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.16, 12), brassM, s * (w / 2 - 0.35), 0.08, 0, g);
    const ph = h - 0.72, py = 0.4 + ph / 2;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.2 + pw * (i + 0.5);
      if (i === drawers) {
        const k = Math.round(ph / 0.75), dh = ph / k;
        for (let j = 0; j < k; j++) {
          mesh(rbox(pw - 0.12, dh - 0.06, 0.12, 0.05), doorM, x, 0.4 + dh * (j + 0.5), f, g);
          mesh(knobGeo, brassM, x, 0.4 + dh * (j + 0.5), f + 0.1, g);
        }
      } else {
        mesh(rbox(pw - 0.12, ph, 0.1, 0.05), doorM, x, py, f, g);
        mesh(rbox(pw - 0.46, ph - 0.42, 0.07, 0.03), oakM, x, py, f + 0.05, g);
        mesh(knobGeo, brassM, x + (i % 2 ? -1 : 1) * (pw / 2 - 0.16), py, f + 0.09, g);
      }
    }
  };
  cabinet(solid('cabL').parts[0], 3, 1); cabinet(solid('cabR').parts[0], 4, 2);

  const [k0, k1, , kh, kz0, kz1] = solid('clock').parts[0], kw = k1 - k0, kd = kz1 - kz0;
  const clock = new THREE.Group(); clock.position.set((k0 + k1) / 2, 0, (kz0 + kz1) / 2); props.add(clock);
  mesh(rbox(kw, 0.7, kd, 0.05), walnutM, 0, 0.35, 0, clock);
  mesh(rbox(kw - 0.06, kh - 2, kd - 0.12, 0.04), oakM, 0, 0.7 + (kh - 2) / 2, -0.02, clock);
  mesh(rbox(kw, 1.24, kd, 0.05), walnutM, 0, kh - 0.72, 0, clock);
  mesh(rbox(kw, 0.14, kd, 0.03), paleM, 0, kh - 0.07, 0, clock);
  const dial = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 36), mat({ color: '#f1e2be', emissive: '#f3c35c', emissiveIntensity: 0.22 }), 0, kh - 0.7, kd / 2, clock, false);
  dial.rotation.x = Math.PI / 2;
  const rim = mesh(new THREE.TorusGeometry(0.31, 0.03, 10, 40), brassM, 0, kh - 0.7, kd / 2 + 0.02, clock, false);
  const hand = (len, w) => { const p = new THREE.Group(); p.position.set(0, kh - 0.7, kd / 2 + 0.03); clock.add(p); mesh(rbox(w, len, 0.012, 0.004), darkM, 0, len / 2 - 0.03, 0, p, false); return p; };
  const hour = hand(0.18, 0.035), minute = hand(0.26, 0.025); hour.rotation.z = 0.6;
  mesh(rbox(kw - 0.3, 1.9, 0.03, 0.02), mat({ color: '#1c1424', roughness: 0.25 }), 0, 2.2, kd / 2 - 0.075, clock, false);
  const pendulum = new THREE.Group(); pendulum.position.set(0, 3.1, kd / 2 - 0.045); clock.add(pendulum);
  mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6), brassM, 0, -0.65, 0, pendulum, false);
  const bob = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 28), brassM, 0, -1.35, 0, pendulum, false); bob.rotation.x = Math.PI / 2;

  const [h0, h1, hy0, hy1, hz0, hz1] = solid('shelf').parts[0];
  mesh(rbox(h1 - h0, hy1 - hy0, hz1 - hz0, 0.03), paleM, (h0 + h1) / 2, (hy0 + hy1) / 2, (hz0 + hz1) / 2);

  /* ---- clutter: kept inside the cabinets' shadows so it never adds ground ---- */
  const trunk = new THREE.Group(); trunk.position.set(-6.9, 0, 1.6); trunk.rotation.y = 0.06; props.add(trunk);
  mesh(rbox(1.7, 0.95, 1.0, 0.07), walnutM, 0, 0.5, 0, trunk);
  mesh(rbox(1.76, 0.36, 1.06, 0.14), oakM, 0, 1.12, 0, trunk);
  for (const x of [-0.55, 0.55]) mesh(rbox(0.13, 1.3, 1.1, 0.03), brassM, x, 0.67, 0, trunk);
  mesh(rbox(0.26, 0.3, 0.08, 0.03), brassM, 0, 0.95, 0.53, trunk);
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
  stack(-7.0, 1.6, 3, 1.3, 1); stack(8.0, 1.5, 5, 0, 2);
  const globe = new THREE.Group(); globe.position.set(6.3, 0, 1.6); props.add(globe);
  mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.1, 24), walnutM, 0, 0.05, 0, globe);
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 10), brassM, 0, 0.28, 0, globe);
  mesh(new THREE.SphereGeometry(0.46, 28, 20), mat({ color: '#4d6a78', roughness: 0.45 }), 0, 0.92, 0, globe);
  const arc = mesh(new THREE.TorusGeometry(0.54, 0.03, 8, 40, Math.PI * 1.15), brassM, 0, 0.92, 0, globe); arc.rotation.z = -1.9;

  // Worn rug
  const rug = mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.03, 56), mat({ color: '#4b3a63', roughness: 1 }), 0, 0.02, 5.6, props, false);
  const rug2 = mesh(new THREE.RingGeometry(2.9, 3.15, 56), mat({ color: '#9a7f56', roughness: 1 }), 0, 0.04, 5.6, props, false); rug2.rotation.x = -Math.PI / 2;
  rug.scale.z = rug2.scale.y = 0.8;

  /* ---- movables: vermilion ---- */
  const hot = (o) => mat({ color: VERMILION, roughness: 0.5, emissive: VERMILION, emissiveIntensity: 0.16, ...o });
  const foot = (r) => new THREE.LatheGeometry([[0, 0], [r, 0], [r, 0.06], [r * 0.76, 0.12], [r * 0.3, 0.2], [r * 0.22, 0.42], [r * 0.32, 0.5], [r * 0.15, 0.6]].map((p) => new THREE.Vector2(...p)), 32);
  const groove = (id) => {
    const [lo, hi] = level.range[id], z = (solid(id).parts[0][4] + solid(id).parts[0][5]) / 2;
    mesh(rbox(hi - lo + 0.3, 0.02, 0.12, 0.01), darkM, (lo + hi) / 2, 0.015, z, props, false);
    return z;
  };

  // A fat book on a lectern
  const book = new THREE.Group(); props.add(book);
  const bz = groove('book'), [b0, b1, by0, by1, bz0, bz1] = solid('book').parts[0], bw = b1 - b0, bh = by1 - by0, bd = bz1 - bz0, by = (by0 + by1) / 2;
  const bookM = hot(), coverM = mat({ map: cover(), roughness: 0.5 });
  mesh(rbox(bw, 0.045, bd, 0.02), bookM, 0, by1 - 0.0225, bz, book);
  mesh(rbox(bw, 0.045, bd, 0.02), bookM, 0, by0 + 0.0225, bz, book);
  mesh(rbox(bw - 0.04, bh - 0.06, bd - 0.05, 0.01), mat({ color: '#eadfc6' }), 0, by, bz, book);
  mesh(rbox(0.06, bh, bd, 0.02), bookM, b0 + 0.03, by, bz, book);
  const face = mesh(new THREE.PlaneGeometry(bw - 0.05, bd - 0.05), coverM, 0, by1 + 0.003, bz, book, false); face.rotation.x = -Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.08, 0.08, by0, 16), brassM, 0, by0 / 2, bz, book);
  mesh(foot(0.5), bookM, 0, 0.02, bz, book);

  // A tall plant stand, with its top kept flat to walk on
  const stool = new THREE.Group(); props.add(stool);
  const sz = groove('stool'), [s0, s1, sy0, sy1, sz0, sz1] = solid('stool').parts[0], stoolM = hot({ roughness: 0.4 });
  mesh(rbox(s1 - s0, sy1 - sy0, sz1 - sz0, 0.05), stoolM, 0, (sy0 + sy1) / 2, sz, stool);
  mesh(new THREE.CylinderGeometry(0.1, 0.1, sy0, 16), brassM, 0, sy0 / 2, sz, stool);
  for (const y of [1.5, 3]) mesh(new THREE.SphereGeometry(0.105, 18, 12), brassM, 0, y, sz, stool);
  mesh(foot(0.55), stoolM, 0, 0.02, sz, stool);

  /* ---- lamp ---- */
  const PIVOT = 11.4;
  const lamp = new THREE.Group(); lamp.position.set(level.start.lx, PIVOT, level.lampZ); props.add(lamp);     // swings from here
  const cord = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), darkM, 0, -0.5, 0, lamp, false); // scaled to length
  mesh(rbox(0.5, 0.16, 0.5, 0.05), brassM, 0, 0, 0, lamp, false);
  const head = new THREE.Group(); head.rotation.x = -Math.PI / 2 + 0.12; lamp.add(head);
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
  spot.target.position.set(0, 3.6, 0);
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
      if (axis === 'x') c.rotation.z = -s * Math.PI / 2; else if (s < 0) c.rotation.z = Math.PI;
      c.renderOrder = 20; g.add(c);
      return { c, s };
    });
    return { g, m, pair, axis, gap };
  };
  arrows.ly = makeArrows(props, new THREE.Vector3(level.start.lx, 0, level.lampZ), 'y', 1.05);
  arrows.book = makeArrows(book, new THREE.Vector3(0, by, bz), 'x', bw / 2 + 0.42);
  arrows.stool = makeArrows(stool, new THREE.Vector3(0, (sy0 + sy1) / 2, sz), 'x', (s1 - s0) / 2 + 0.42);

  return { scene, floor, props, faders, wall, side, lamp, cord, head, spot, spill, ambient, book, stool, hour, minute, pendulum, arrows, PIVOT, hotMats: { ly: shadeM, book: bookM, stool: stoolM } };
}
