// Everything that lives flat on the wall: ink shadows, the doorway, Wisp and particles.
import * as THREE from 'three';
import { level } from '../game/level1.js';

const NOISE = `
  float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ return .5*noise(p)+.3*noise(p*2.1+7.)+.2*noise(p*4.3+3.); }`;
const VERT = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const INK = 'vec3(.0578,.0506,.0741)'; // comes out as #2a2238 after neutral tone mapping

const flat = (w, h, uniforms, frag, z, order) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, transparent: true, depthWrite: false,
    fragmentShader: `varying vec2 vP; ${NOISE}\n${frag}`,
  }));
  m.position.z = z; m.renderOrder = order;
  return m;
};

/* ---- ink: a distance field of the analytic outlines, sampled with drifting noise ---- */
export function makeInk() {
  const W = 22, H = 9, nx = 704, ny = 288;
  const data = new Uint16Array(nx * ny);
  const tex = new THREE.DataTexture(data, nx, ny, THREE.RedFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  const u = { map: { value: tex }, t: { value: 0 }, set: { value: 0 } };
  const mesh = flat(W, H, u, `
    uniform sampler2D map; uniform float t, set;
    void main(){
      vec2 uv = vP/vec2(${W}.,${H}.)+.5;
      vec2 q = vP;
      // edges breathe a little; the amount stays far below what the feet would notice
      vec2 w = vec2(noise(q*2.3+vec2(t*.35,0.)), noise(q*2.3+vec2(9.,t*.3)))-.5;
      float d = texture2D(map, uv + w*.055/vec2(${W}.,${H}.)).r;
      float n = fbm(q*1.6+t*.05);
      float reach = -1.3*pow(1.-set,1.8) + (n-.5)*1.1*(1.-set);
      float aa = fwidth(d)*.8+.004;
      float a = smoothstep(aa,-aa,d-reach) * smoothstep(0.,.06,set);
      vec3 c = ${INK} * (.86 + .34*fbm(q*vec2(.9,2.2)+vec2(t*.04,-t*.03)));
      c += vec3(.022,.014,.036) * smoothstep(-.20,.0,d-reach);            // wet rim
      float feather = smoothstep(.16,.0,d-reach)*(.16+.12*n)*set;         // ink soaking into plaster
      gl_FragColor = vec4(c, max(a, feather));
    }`, 0.03, 3);
  mesh.position.y = H / 2;
  mesh.visible = false;

  const half = THREE.DataUtils.toHalfFloat;
  const field = new Float32Array(nx * ny), px = W / nx;
  function bake(polys) {
    // Outside: the true distance to the nearest piece. Inside: distance to the edge of all pieces together,
    // so the seams between a model's pieces never show.
    field.fill(2);
    const FAR = 0.6;
    for (const { poly, x0, x1, unseen } of polys) {
      if (unseen) continue;
      let y0 = Infinity, y1 = -Infinity;
      for (const p of poly) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const e = [];
      for (let i = 0; i < poly.length; i++) {
        const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length], l = Math.hypot(bx - ax, by - ay);
        if (l > 1e-5) e.push((by - ay) / l, (ax - bx) / l, ax, ay, bx - ax, by - ay, l * l);
      }
      const i0 = Math.max(0, Math.floor((x0 - FAR + W / 2) / px)), i1 = Math.min(nx - 1, Math.ceil((x1 + FAR + W / 2) / px));
      const j0 = Math.max(0, Math.floor((y0 - FAR) / px)), j1 = Math.min(ny - 1, Math.ceil((y1 + FAR) / px));
      for (let j = j0; j <= j1; j++) for (let i = i0, k = j * nx + i0; i <= i1; i++, k++) {
        const best = field[k];
        if (best < 0) continue;
        const x = (i + 0.5) * px - W / 2, y = (j + 0.5) * px;
        let d = -9;
        for (let m = 0; m < e.length; m += 7) { const v = e[m] * (x - e[m + 2]) + e[m + 1] * (y - e[m + 3]); if (v > d) { d = v; if (d >= best) break; } }
        if (d >= best) continue;
        if (d > 0) {
          let q = 9;
          for (let m = 0; m < e.length; m += 7) {
            const vx = x - e[m + 2], vy = y - e[m + 3], h = Math.max(0, Math.min(1, (vx * e[m + 4] + vy * e[m + 5]) / e[m + 6]));
            q = Math.min(q, (vx - e[m + 4] * h) ** 2 + (vy - e[m + 5] * h) ** 2);
          }
          d = Math.min(best, Math.sqrt(q));
        } else d = -1;
        field[k] = d;
      }
    }
    // Two sweeps carry the distance inwards from the edge
    const diag = px * Math.SQRT2;
    for (let k = 0; k < field.length; k++) if (field[k] < 0.004) field[k] = -9;
    const sweep = (k, i, a, b) => {
      if (field[k] > -9 && field[k] >= 0) return;
      let v = field[k];
      const near = (q, l) => { if (q >= 0 && q < field.length) v = Math.max(v, Math.min(0, field[q]) - (field[q] > 0 ? Math.max(0.2 * px, l - field[q]) : l)); };
      near(k + a, px); near(k + b, px);
      if (i > 0) near(k + b - 1, diag);
      if (i < nx - 1) near(k + b + 1, diag);
      field[k] = v;
    };
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) sweep(k, i, i ? -1 : -nx, -nx);
    for (let j = ny - 1, k = nx * ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--, k--) sweep(k, i, i < nx - 1 ? 1 : nx, nx);
    for (let k = 0; k < field.length; k++) data[k] = half(Math.max(-2, field[k]));
    tex.needsUpdate = true;
  }
  return { mesh, u, bake };
}

/* ---- the exit ---- */
export function makeDoor() {
  const D = level.door;
  const u = { t: { value: 0 }, open: { value: 1 }, burst: { value: 0 } };
  const mesh = flat(5, 5, u, `
    uniform float t, open, burst;
    float arch(vec2 p, float w, float h){
      vec2 q = vec2(abs(p.x), p.y - (h-w)); 
      return q.y > 0. ? length(q)-w : max(q.x-w, -p.y);
    }
    void main(){
      vec2 p = vP + vec2(0.,2.5-.8);
      float w = ${(D.w / 2).toFixed(3)}, h = ${D.h.toFixed(3)};
      float d = arch(p, w, h);
      float in_ = smoothstep(.012,-.012,d);
      float lines = .5+.5*sin(p.y*7.-t*1.6+noise(p*3.)*3.);
      vec3 gold = vec3(.90,.545,.107);
      vec3 inside = mix(gold*1.15, vec3(1.9,1.45,.62), smoothstep(1.5,.0,length(p-vec2(0.,.55))*1.35)) * (.94+.10*lines);
      inside *= mix(.10, 1.+burst*1.6, open);
      // locked: a keyhole glows in a dark door
      vec2 k = p-vec2(0.,.72); float hole = min(length(k-vec2(0.,.07))-.085, max(abs(k.x)-.035-max(0.,-k.y)*.22, abs(k.y+.08)-.12));
      inside += vec3(1.7,1.1,.4)*smoothstep(.012,-.012,hole)*(1.-open);
      float rim = smoothstep(.075,.055,abs(d-.04))*step(0.,p.y);
      float glow = exp(-max(d,0.)*2.6)*(.42+.05*sin(t*1.9))*open*(1.+burst*2.);
      glow *= smoothstep(-.9,.1,p.y);
      vec3 col = mix(gold*1.1, inside, in_);
      float a = max(in_, glow*(1.-in_));
      col = mix(col, vec3(.16,.075,.03), rim*(1.-in_)); a = max(a, rim);
      a *= smoothstep(2.5,1.7,length(vP));
      gl_FragColor = vec4(col, a);
    }`, 0.022, 2);
  mesh.position.set(D.x, D.y + 2.5 - 0.8, 0.022);
  return { mesh, u };
}

/* ---- a key: glowing, floating on the wall ---- */
export function makeKey({ x, y }) {
  const u = { t: { value: 0 }, a: { value: 1 } };
  const mesh = flat(2.4, 2.4, u, `
    uniform float t, a;
    float bx(vec2 p, vec2 b){ vec2 d = abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
    void main(){
      vec2 p = vP - vec2(0., sin(t*1.7)*.05);
      float s = sin(t*1.1)*.16; p = mat2(cos(s),-sin(s),sin(s),cos(s))*p;
      float d = abs(length(p-vec2(0.,.2))-.125)-.042;
      d = min(d, bx(p-vec2(0.,-.13), vec2(.036,.22)));
      d = min(d, bx(p-vec2(.085,-.29), vec2(.075,.032)));
      d = min(d, bx(p-vec2(.07,-.18), vec2(.055,.03)));
      float body = smoothstep(.012,-.012,d), rim = smoothstep(.055,.035,d);
      float glow = exp(-max(d,0.)*5.)*(.5+.08*sin(t*2.3))*smoothstep(1.2,.7,length(vP));
      vec3 c = mix(vec3(.95,.55,.10), vec3(.22,.10,.03), rim);
      c = mix(c, vec3(1.7,1.12,.36), body);
      gl_FragColor = vec4(c, max(max(rim*.9, body), glow)*a);
    }`, 0.045, 4);
  mesh.position.set(x, y, 0.045);
  return { mesh, u };
}

/* ---- Wisp: one quad, drawn as blended ink shapes ---- */
export function makeWisp() {
  const u = {
    t: { value: 0 }, facing: { value: 1 }, squash: { value: 1 }, ear: { value: 0 }, step: { value: 0 }, run: { value: 0 },
    air: { value: 0 }, blink: { value: 1 }, look: { value: new THREE.Vector2(0.03, 0) }, burn: { value: 0 }, tail: { value: 0 }, glow: { value: 0 },
  };
  const mesh = flat(3, 3, u, `
    uniform float t,facing,squash,ear,step,run,air,blink,burn,tail,glow; uniform vec2 look;
    float cap(vec2 p, vec2 a, vec2 b, float r0, float r1){ vec2 q=p-a,e=b-a; float h=clamp(dot(q,e)/dot(e,e),0.,1.); return length(q-e*h)-mix(r0,r1,h); }
    float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
    vec2 rot(vec2 v,float a){ return vec2(v.x*cos(a)-v.y*sin(a), v.x*sin(a)+v.y*cos(a)); }
    void main(){
      vec2 p = vP + vec2(0.,1.1);
      p.x *= facing;
      p.x -= p.y*run*.10;                       // lean into the run
      p = vec2(p.x*sqrt(squash), p.y/squash);
      float bob = abs(sin(step))*.035*run + sin(t*2.)*.008*(1.-run);
      vec2 b = vec2(0.,.49+bob);
      vec2 e = p-b; float body = (length(e/vec2(.335,.345))-1.)*.335;
      body = smin(body, length(p-b-vec2(.02,.10))-.27, .1);
      float er = ear + sin(t*3.1)*.03;
      vec2 r1 = b+vec2(.17,.25), r2 = b+vec2(-.15,.26);
      float d = smin(body, cap(p,r1,r1+rot(vec2(.07,.36),er),.115,.018), .06);
      d = smin(d, cap(p,r2,r2+rot(vec2(-.09,.36),er*1.25),.115,.018), .06);
      float sw = sin(step)*.15*run, sl = cos(step)*.09*run;
      float tuck = air*.07;
      d = smin(d, cap(p,vec2(.13,.26),vec2(.14+sw,.045+max(0.,sl)+tuck),.07,.05), .06);
      d = smin(d, cap(p,vec2(-.13,.26),vec2(-.13-sw,.045+max(0.,-sl)+tuck*.4),.07,.05), .06);
      vec2 t0 = vec2(-.27,.36+bob), t1 = t0+rot(vec2(-.22,.02),-tail*.6), t2 = t1+rot(vec2(-.07,.2),-tail);
      d = smin(d, cap(p,t0,t1,.075,.06), .07);
      d = smin(d, cap(p,t1,t2,.06,.015), .05);
      d += (noise(p*7.+t*.9)-.5)*.018;
      float n = fbm(p*5.+vec2(0.,-t*1.6));
      float eat = burn*1.25;                    // light eats inwards from the edge
      float alive = n + smoothstep(0.,-.34,d)*.75 - eat;
      float edge = smoothstep(.01,-.01,d);
      float a = edge*smoothstep(-.02,.03,alive);
      vec3 c = ${INK};
      c = mix(c, vec3(1.9,.62,.14), smoothstep(.16,.0,alive)*smoothstep(0.,.12,burn));
      vec2 q = p-b-vec2(.115,.055);
      float eye = length(q/vec2(1.,max(.08,blink)))-.092;
      float pup = length((q-look)/vec2(1.,max(.08,blink)))-.042;
      c = mix(c, vec3(.93,.90,.84), smoothstep(.008,-.008,eye));
      c = mix(c, ${INK}, smoothstep(.008,-.008,pup)*smoothstep(.008,-.008,eye));
      c = mix(c, vec3(2.,1.5,.7), glow);
      gl_FragColor = vec4(c,a);
    }`, 0.05, 5);
  return { mesh, u };
}

/* ---- particles on the wall: ink trail, burn embers, gold ---- */
export function makeParticles(max = 160) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const u = { px: { value: 60 } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec4 color; attribute float size; uniform float px; varying vec4 c; void main(){ c=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=size*px; }',
    fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c.rgb,c.a*smoothstep(1.,.72,d)); }',
  }));
  points.frustumCulled = false; points.renderOrder = 4; points.position.z = 0.04;
  const live = [];
  const INKC = [0.0578, 0.0506, 0.0741], EMBER = [2.2, 0.7, 0.16], GOLD = [1.8, 1.2, 0.4];
  const add = (p) => { if (live.length >= max) live.shift(); live.push({ age: 0, vx: 0, vy: 0, g: 0, ...p }); };
  return {
    points, u,
    trail(x, y) { add({ x: x + (Math.random() - 0.5) * 0.2, y: y + 0.12 + Math.random() * 0.4, vx: 0, vy: 0.12, s: 0.1 + Math.random() * 0.14, life: 0.5 + Math.random() * 0.4, c: INKC, a: 0.55 }); },
    puff(x, y, n) { for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; add({ x: x + s * 0.12, y: y + 0.05, vx: s * (0.5 + Math.random() * 1.5), vy: 0.3 + Math.random() * 0.8, g: -3, s: 0.08 + Math.random() * 0.1, life: 0.35 + Math.random() * 0.2, c: INKC, a: 0.8 }); } },
    burn(x, y) { for (let i = 0; i < 34; i++) { const a = Math.random() * 6.28, v = 0.4 + Math.random() * 1.9; add({ x: x + Math.cos(a) * 0.2, y: y + 0.5 + Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 0.9, g: 1.2, s: 0.05 + Math.random() * 0.12, life: 0.5 + Math.random() * 0.5, c: i % 3 ? INKC : EMBER, a: 1 }); } },
    gold(x, y) { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, v = 0.6 + Math.random() * 3; add({ x, y: y + 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.2, g: -2.4, s: 0.04 + Math.random() * 0.1, life: 0.8 + Math.random() * 0.8, c: GOLD, a: 1 }); } },
    clear() { live.length = 0; },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) if ((live[i].age += dt) > live[i].life) live.splice(i, 1);
      live.forEach((p, i) => {
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const k = 1 - p.age / p.life;
        pos.set([p.x, p.y, 0], i * 3); col.set([...p.c, p.a * Math.min(1, k * 2)], i * 4); size[i] = p.s * (0.4 + 0.6 * k);
      });
      g.setDrawRange(0, live.length);
      for (const k of ['position', 'color', 'size']) g.attributes[k].needsUpdate = true;
    },
  };
}

/* ---- light beam and dust, in the room ---- */
export function makeBeam(small) {
  const LEN = 7;
  const geo = new THREE.CylinderGeometry(0.42, 3.9, LEN, 48, 1, true);
  geo.translate(0, -LEN / 2, 0); geo.rotateX(Math.PI / 2); // from the bulb towards -z (the wall)
  const u = { a: { value: 1 }, t: { value: 0 } };
  const cone = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 n,v; varying vec3 q; void main(){ q=position; vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
    fragmentShader: `varying vec3 n,v; varying vec3 q; uniform float a,t; ${NOISE}
      void main(){ float k = clamp(-q.z/${LEN}.,0.,1.);
        float f = pow(abs(dot(normalize(n),normalize(v))),1.6);
        float s = .75+.5*noise(vec2(atan(q.y,q.x)*3., q.z*.35+t*.12));
        gl_FragColor = vec4(vec3(1.,.72,.36)*f*s*pow(1.-k,1.7)*.20*a, 1.); }`,
  }));
  cone.renderOrder = 10;

  const n = small ? 90 : 170, p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([(Math.random() - 0.5) * 11, Math.random() * 8 + 0.4, Math.random() * 9 + 0.6], i * 3); s[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const du = { t: { value: 0 }, a: { value: 1 }, lamp: { value: new THREE.Vector3() }, px: { value: 800 } };
  const dust = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: du, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float t,px; uniform vec3 lamp; varying float b;
      void main(){ vec3 q=position; float k=seed*6.283;
        q += vec3(sin(t*.21+k)*.6, sin(t*.16+k*3.)*.5, cos(t*.18+k*2.)*.6);
        vec3 d=q-lamp; float r=length(d); float c=-d.z/max(r,.01);
        b = smoothstep(.42,.85,c)*smoothstep(10.,1.,r)*(.55+.45*sin(t*(.6+seed)+k*5.));
        vec4 m=modelViewMatrix*vec4(q,1.); gl_Position=projectionMatrix*m; gl_PointSize=(.028+.045*seed)*px/-m.z; }`,
    fragmentShader: 'varying float b; uniform float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.8,.48)*smoothstep(1.,.1,d)*b*a*1.1,1.); }',
  }));
  dust.frustumCulled = false; dust.renderOrder = 11;
  return { cone, u, dust, du };
}
