// The attic: wall, furniture, movable props and the lamp.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { level, solid } from '../game/level1.js';
import { stand } from './assets.js';
import { wood, plaster, rug as rugArt, rng } from './textures.js';

const VERMILION = '#e8553a';
export const WALL_TOP = 13, EAVES = 7.6;

export function buildRoom({ small, assets, renderer }) {
  const { tex } = assets;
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
  // Adjusts a loaded model's material: joins the fade, optional paint
  const real = (paint) => (m) => {
    if (!m.transparent) m.alphaHash = true;
    faders.push(m); m.userData.base = m.opacity;
    if (paint) paint(m);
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

  const walnut = wood('#5d3b2c', '#1e0f0c', 2), pale = wood('#a87a52', '#54301d', 4);
  const walnutM = mat({ map: walnut }), paleM = mat({ map: pale });
  const brassM = mat({ color: '#d9a441', metalness: 0.55, roughness: 0.32, emissive: '#5a3a08', emissiveIntensity: 0.35 });
  const darkM = mat({ color: '#231a2b', roughness: 0.9 });

  /* ---- wall: a gable end framed in timber ---- */
  const wallTex = plaster();
  wallTex.repeat.set(1 / 22, 1 / WALL_TOP); wallTex.offset.x = 0.5; // one tile covers the whole gable
  tex.wall_n.wrapS = tex.wall_n.wrapT = THREE.MirroredRepeatWrapping; tex.wall_n.repeat.set(1 / 3.1, 1 / 4.96);
  const gable = new THREE.Shape([[-11, 0], [11, 0], [11, EAVES], [0, WALL_TOP], [-11, EAVES]].map((p) => new THREE.Vector2(...p)));
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(gable), new THREE.MeshStandardMaterial({ map: wallTex, normalMap: tex.wall_n, normalScale: new THREE.Vector2(0.38, 0.38), color: '#fff0d6', roughness: 0.95, emissive: '#ffe4ba', emissiveMap: wallTex, emissiveIntensity: 0 }));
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
  const storm = { t: { value: 0 }, flash: { value: 0 } };
  win.add(new THREE.Mesh(new THREE.CircleGeometry(1.15, 48), new THREE.ShaderMaterial({
    uniforms: storm,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p; uniform float t, flash;
      float h(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7)))*43758.5); }
      float n(vec2 q){ vec2 i=floor(q), f=fract(q); f*=f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float rain(vec2 q, float w, float s){ q.x += q.y*.12; float c=floor(q.x*w); float y=q.y*.55+t*s*(.8+.4*h(vec2(c,1.)))+h(vec2(c,7.))*9.;
        return step(.55,h(vec2(c,floor(y))))*smoothstep(.5,.0,abs(fract(q.x*w)-.5)*1.6)*smoothstep(0.,.1,fract(y))*smoothstep(.42,.1,fract(y)); }
      void main(){
        vec2 q = p; float d = 0.;                       // drops creeping down the glass bend what is behind them
        for (float k=0.; k<2.; k++) { float w = 5.+k*4.; vec2 g = vec2(p.x*w+k*3.1, 0.); float c = floor(g.x), r = h(vec2(c,k));
          float y = 1.3-fract(t*(.05+.09*r)+r*5.)*2.7; vec2 o = vec2((fract(g.x)-.5-.3*(r-.5))/w, p.y-y);
          float b = smoothstep(.05,.02,length(o*vec2(1.,.75))); d = max(d,b); q -= o*b*4.; }
        float cl = n(q*1.7+vec2(t*.05,0.))*.6+n(q*4.1+vec2(t*.09,2.))*.4;
        vec3 c = mix(vec3(.05,.055,.13), vec3(.15,.15,.29), smoothstep(.3,.8,cl)*.8+.2*smoothstep(1.,-1.,q.y));
        float md = length(q-vec2(.42,.4)), veil = smoothstep(.75,.35,cl);
        c += vec3(.95,.93,.85)*smoothstep(.27,.25,md)*smoothstep(.22,.26,length(q-vec2(.54,.47)))*mix(.35,.9,veil) + vec3(.22,.24,.36)*exp(-md*2.6)*.8;
        c += vec3(.55,.62,.95)*(rain(p,16.,2.6)*.20+rain(p*1.3+3.,24.,3.4)*.11) + d*vec3(.16,.18,.28);
        c += flash*(.35+cl)*vec3(.75,.8,1.);
        gl_FragColor = vec4(c, 1.);
      }`,
  })));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.14, 12, 56), frameM);
  const barH = new THREE.Mesh(rbox(2.3, 0.09, 0.1, 0.03), frameM), barV = barH.clone();
  barV.rotation.z = Math.PI / 2;
  win.add(ring, barH, barV);

  /* ---- floor and side wall ---- */
  for (const t of [tex.floor, tex.floor_n, tex.floor_arm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 3.75); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ map: tex.floor, normalMap: tex.floor_n, roughnessMap: tex.floor_arm, aoMap: tex.floor_arm, color: '#e6b892', roughness: 0.72, alphaHash: true }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 15); floor.receiveShadow = true;
  scene.add(floor);
  // Seen only in 2D: the cut edge of the floor
  const cut = new THREE.Mesh(new THREE.PlaneGeometry(60, 12), new THREE.MeshBasicMaterial({ color: '#1a1322' }));
  cut.position.set(0, -6, 0);
  scene.add(cut);
  const skirt = new THREE.Mesh(rbox(22, 0.55, 0.12, 0.03), frameM);
  skirt.position.set(0, 0.27, 0.0); skirt.receiveShadow = true;
  scene.add(skirt);
  const boards = [tex.floor, tex.floor_n].map((t) => { const c = t.clone(); c.repeat.set(3.4, 1.2); return c; });
  const side = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), mat({ map: boards[0], normalMap: boards[1], color: '#a88f8a', roughness: 0.9 }));
  side.rotation.y = Math.PI / 2; side.position.set(-11.4, 3.4, 13); side.receiveShadow = true;
  scene.add(side);

  /* ---- furniture that stays put: real models, stood exactly where the level's shadows expect them ---- */
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(0.5, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const contact = (x, z, w, d, parent = props, a = 0.8) => { // darkens the floor where something touches it
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex, color: '#000', transparent: true, depthWrite: false }));
    m.material.userData.base = a; faders.push(m.material);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.045, z); m.renderOrder = 1;
    parent.add(m);
  };
  const place = (p, paint, parent = props) => {
    parent.add(stand(assets, p, real(paint)));
    if (p.at[1] === 0) contact(p.at[0], p.at[2], p.size[0] * 1.45, p.size[2] * 2, parent);
  };
  const warm = (m) => {
    if (m.transparent) { m.opacity = m.userData.base = 0.12; m.color.set('#fff'); return; } // the clock's glass
    m.color.set('#ffdcb8').multiplyScalar(/Nightstand/.test(m.name) ? 2.2 : 1.45);
  };
  for (const s of level.solids) if (!s.move) for (const p of s.props ?? []) place(p, warm);

  const [h0, h1, hy0, hy1, hz0, hz1] = solid('shelf').boxes[0];
  mesh(rbox(h1 - h0, hy1 - hy0, hz1 - hz0, 0.03), paleM, (h0 + h1) / 2, (hy0 + hy1) / 2, (hz0 + hz1) / 2);
  for (const x of [h0 + 0.2, h1 - 0.2]) mesh(rbox(0.07, 0.22, 0.3, 0.02), walnutM, x, hy0 - 0.1, 0.17, props, false);

  /* ---- clutter: kept inside the cabinets' shadows so it never adds ground ---- */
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
  stack(-7.6, 1.75, 6, 0, 1); stack(8.0, 1.6, 5, 0, 2);
  contact(-7.6, 1.75, 1.9, 1.5); contact(8, 1.6, 1.9, 1.5); contact(6.3, 1.7, 1.5, 1.5);
  const globe = new THREE.Group(); globe.position.set(6.3, 0, 1.7); props.add(globe);
  mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.1, 24), walnutM, 0, 0.05, 0, globe);
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 10), brassM, 0, 0.28, 0, globe);
  mesh(new THREE.SphereGeometry(0.46, 28, 20), mat({ color: '#4d6a78', roughness: 0.45 }), 0, 0.92, 0, globe);
  const arc = mesh(new THREE.TorusGeometry(0.54, 0.03, 8, 40, Math.PI * 1.15), brassM, 0, 0.92, 0, globe); arc.rotation.z = -1.9;

  // Worn rug
  const rug = mesh(new THREE.PlaneGeometry(8.6, 5.2), mat({ map: rugArt(), roughness: 1, transparent: false }), 0.4, 0.03, 5.9, props, false);
  rug.rotation.x = -Math.PI / 2; rug.rotation.z = 0.05;

  /* ---- movables: lacquered vermilion, with the wood grain showing through ---- */
  const hot = {};
  const movable = (id) => {
    const g = new THREE.Group(), s = solid(id), [lo, hi] = level.range[id], [main] = s.props, z = main.at[2];
    props.add(g);
    mesh(rbox(hi - lo + 0.3, 0.02, 0.1, 0.01), darkM, (lo + hi) / 2, 0.04, z, props, false); // the groove it slides in
    s.props.forEach((p, i) => place(p, i ? (m) => { m.color.set('#ffd9a0').multiplyScalar(1.2); } : (m) => {
      m.color.setRGB(5.2, 0.8, 0.42); m.roughness = 0.75; m.emissive.set(VERMILION); m.emissiveIntensity = 0.3; m.emissiveMap = m.map;
      hot[id] = m;
    }, g));
    arrows[id] = makeArrows(g, new THREE.Vector3(0, main.size[1] - 0.12, z), 'x', main.size[0] / 2 + 0.42);
    return g;
  };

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

  const low = movable('low'), tall = movable('tall');

  /* ---- lamp ---- */
  const PIVOT = 11.4;
  const lamp = new THREE.Group(); lamp.position.set(level.start.lx, PIVOT, level.lampZ); props.add(lamp);     // swings from here
  const cord = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), darkM, 0, -0.5, 0, lamp, false); // scaled to length
  mesh(rbox(0.5, 0.16, 0.5, 0.05), brassM, 0, 0, 0, lamp, false);
  const head = new THREE.Group(); head.rotation.x = Math.PI / 2 - 0.1; // opening towards the wall
  lamp.add(head);
  // Only the shade of the industrial pendant is used: its chain would hang the wrong way once tilted at the wall
  const pendant = assets.models.hanging_industrial_lamp.clone(), shadeMs = [];
  pendant.updateMatrixWorld(true);
  pendant.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone(), raw = geo.attributes.position, f = new Float32Array(raw.count * 3);
    for (let i = 0; i < raw.count; i++) f.set([raw.getX(i), raw.getY(i), raw.getZ(i)], i * 3); // unpack the compressed positions before moving them
    geo.setAttribute('position', new THREE.BufferAttribute(f, 3)); geo.applyMatrix4(o.matrixWorld);
    const P = geo.attributes.position, I = geo.index, keep = [];
    for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (t.every((q) => P.getY(q) < -0.74)) keep.push(...t); }
    geo.setIndex(keep); geo.translate(0, 1.16, 0);
    const glass = /glass/.test(o.material.name), m = real()(o.material.clone());
    if (glass) { m.emissive.set('#ffca7a'); m.emissiveIntensity = 1.6; } else { m.color.setRGB(2.6, 0.5, 0.3); m.emissive.set(VERMILION); m.emissiveMap = m.map; m.emissiveIntensity = 0.5; m.side = THREE.DoubleSide; shadeMs.push(m); }
    const part = mesh(geo, m, 0, 0, 0, head, false); part.scale.setScalar(2.3);
  });
  const bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.8), alphaHash: true }); faders.push(bulbM);
  mesh(new THREE.SphereGeometry(0.19, 20, 16), bulbM, 0, -0.12, 0, head, false);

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
  const ambient = new THREE.HemisphereLight('#8c7cc4', '#6a464a', 1.1);
  scene.add(ambient);
  const moon = new THREE.DirectionalLight('#8fa0ff', 0.55); moon.position.set(9, 12, 9);
  scene.add(moon);

  // What shiny things reflect: a dark room with a warm lamp and a cold window
  const env = new THREE.Scene(); env.background = new THREE.Color('#0d0a14');
  const panel = (color, k, w, h, x, y, z) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 0, 0); env.add(p); };
  panel('#ffc37a', 14, 2.4, 2.4, 1, 1.5, 6); panel('#c9a57a', 1.1, 16, 9, 0, 2, -8); panel('#7f8dff', 5, 2.5, 3, 7, 5, 2); panel('#5a3524', 0.8, 16, 16, 0, -5, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  const reflections = pm.fromScene(env, 0.03).texture;
  for (const m of [...faders, floor.material]) if (m.isMeshStandardMaterial) { m.envMap = reflections; m.envMapIntensity = m === floor.material ? 0.35 : 0.6; }
  pm.dispose();

  // Moonlight falling through the window
  const glow = { a: { value: 1 } }, moonbeam = new THREE.Group(); scene.add(moonbeam);
  const shaft = new THREE.CylinderGeometry(1.1, 1.75, 1, 64, 24, true), sp = shaft.attributes.position;
  const from = new THREE.Vector3(0, 9.7, 0.2), to = new THREE.Vector3(4.9, 0.06, 4.4);
  for (let i = 0; i < sp.count; i++) { const f = 0.5 - sp.getY(i); sp.setXYZ(i, sp.getX(i) + from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f - sp.getZ(i) * (1 - f), from.z + (to.z - from.z) * f + sp.getZ(i) * f); }
  shaft.computeVertexNormals();
  moonbeam.add(new THREE.Mesh(shaft, new THREE.ShaderMaterial({
    uniforms: glow, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 n,v; varying float f; void main(){ f=uv.y; vec4 m=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; v=-m.xyz; gl_Position=projectionMatrix*m; }',
    fragmentShader: 'varying vec3 n,v; varying float f; uniform float a; void main(){ float e=pow(abs(dot(normalize(n),normalize(v))),3.); gl_FragColor=vec4(vec3(.30,.38,.85)*e*(.02+.13*f*f)*a,1.); }',
  })));
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48), new THREE.ShaderMaterial({
    uniforms: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 p; uniform float a; void main(){ float r=smoothstep(2.1,1.1,length(p)), b=smoothstep(.0,.26,min(abs(p.x),abs(p.y))); gl_FragColor=vec4(vec3(.09,.12,.28)*r*mix(.35,1.,b)*a,1.); }',
  }));
  pool.rotation.x = -Math.PI / 2; pool.rotation.z = -0.3; pool.position.copy(to); pool.renderOrder = 2;
  moonbeam.add(pool);

  arrows.ly = makeArrows(props, new THREE.Vector3(level.start.lx, 0, level.lampZ), 'y', 1.05);

  return { scene, floor, props, faders, wall, side, lamp, cord, head, spot, spill, ambient, low, tall, glow, storm, moonbeam, arrows, PIVOT, hot: { ...hot, ly: shadeMs[0] } };
}
