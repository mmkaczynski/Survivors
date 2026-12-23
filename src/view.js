// Draws the island with Three.js. It only reads the game state and never changes it.
import * as THREE from 'three';
import { N, DAY, LIGHT, RULES, heightAt } from './sim.js';

const C = h => new THREE.Color(h);
const mat = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
const rand = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5; return x - Math.floor(x); };

// Joins simple coloured shapes into one: [geometry, colour, x, y, z, rx, ry, rz, sx, sy, sz]
function merge(parts) {
  const pos = [], nor = [], col = [], m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
  for (const [geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), c = C(hex);
    g.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const cyl = (a, b, h, n = 6) => new THREE.CylinderGeometry(a, b, h, n), ico = r => new THREE.IcosahedronGeometry(r, 0), box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cone = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n);

function shapes() {
  const frond = [], nuts = [], stones = [], dots = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    frond.push([box(1.25, .05, .3), i % 2 ? '#5d9a3c' : '#4c8734', Math.cos(a) * .55 + .28, 2.42, Math.sin(a) * .55, 0, -a, -.32]);
    frond.push([box(.7, .04, .2), '#6fab45', Math.cos(a) * 1.3 + .28, 2.05, Math.sin(a) * 1.3, 0, -a, -.75]);
  }
  for (let i = 0; i < 3; i++) nuts.push([ico(.15), '#7a4a24', .28 + Math.cos(i * 2.1) * .2, 2.22, Math.sin(i * 2.1) * .2]);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; stones.push([ico(.2 + rand(i) * .1), i % 2 ? '#7c7f86' : '#93959a', Math.cos(a) * .5, .06, Math.sin(a) * .5]); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4; dots.push([ico(.075), '#d8304a', Math.cos(a) * .42, .35 + (i % 3) * .16, Math.sin(a) * .42]); }
  return {
    tree: merge([[cyl(.1, .16, .9), '#6b4a2f', 0, .45, 0], [ico(.68), '#3f7a3a', 0, 1.3, 0], [ico(.5), '#4f8d42', .3, 1.75, .12], [ico(.42), '#356b34', -.34, 1.6, -.16]]),
    palm: merge([[cyl(.1, .15, 1.2), '#9a7650', .04, .6, 0, 0, 0, -.08], [cyl(.08, .1, 1.3), '#a88259', .18, 1.75, 0, 0, 0, -.16], ...frond]),
    nuts: merge(nuts),
    bush: merge([[ico(.42), '#5a9440', 0, .3, 0], [ico(.32), '#6aa548', .3, .26, .14], [ico(.3), '#4d8438', -.26, .24, -.16]]),
    berries: merge(dots),
    pool: merge([[cyl(.5, .5, .06, 10), '#2f8fa8', 0, .02, 0], ...stones]),
    shells: merge([0, 1, 2, 3, 4].map(i => [cone(.09, .07, 5), i % 2 ? '#f6e3cf' : '#e9a98f', Math.cos(i * 1.3) * .27, .09, Math.sin(i * 1.3) * .27])),
    rock: merge([[ico(.4), '#8b8d90', 0, .16, 0, .3, .5, 0, 1, .8, 1], [ico(.24), '#74777c', .36, .1, .16]]),
    tuft: merge([0, 1, 2].map(i => [cone(.05, .34, 3), '#7fae4a', (i - 1) * .1, .15, (i % 2) * .08, 0, 0, (i - 1) * -.25])),
  };
}

const SKIN = ['#f0c9a4', '#d9a577', '#b57c4f', '#8a5a38', '#5e3c26'], HAIR = ['#2a1d16', '#5b3a1e', '#a8652b', '#d9b25a', '#8d8d8d', '#111417'];
export const SHIRT = ['#ff6a3c', '#f2c637', '#57c4e5', '#e27fb0', '#9ad05a', '#b79cf2'];

function makePerson(v) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const add = (geo, y, x = 0, parent = body) => { const m = new THREE.Mesh(geo, mat()); m.position.set(x, y, 0); m.castShadow = true; parent.add(m); return m; };
  const skin = SKIN[v.look % 5], hair = HAIR[(v.look >> 2) % 6], shirt = SHIRT[v.id % 6];
  const leg = () => merge([[box(.13, .34, .15), '#3c4a5c', 0, -.17, 0], [box(.13, .07, .2), '#2b2622', 0, -.36, .03]]);
  const arm = () => merge([[box(.1, .2, .12), shirt, 0, -.09, 0], [box(.09, .17, .1), skin, 0, -.27, 0]]);
  add(merge([[box(.36, .42, .22), shirt, 0, .6, 0], [box(.26, .26, .25), skin, 0, .96, 0], [box(.3, .12, .29), hair, 0, 1.12, -.01], [box(.3, .22, .08), hair, 0, 1.0, -.13]]), 0);
  const L = [add(leg(), .4, -.09), add(leg(), .4, .09)], A = [add(arm(), .78, -.24), add(arm(), .78, .24)];
  const loads = {
    wood: merge([[cyl(.06, .06, .6), '#80552f', 0, 0, 0, 0, 0, 1.57], [cyl(.06, .06, .6), '#976739', 0, .11, .03, 0, 0, 1.57], [cyl(.06, .06, .6), '#6d4726', 0, .02, .12, 0, 0, 1.57]]),
    food: merge([[cyl(.2, .14, .2, 8), '#c79a5b'], [ico(.1), '#d8304a', .05, .12, 0], [ico(.09), '#d8304a', -.07, .12, .03]]),
    water: merge([[cyl(.15, .12, .24, 8), '#8a949c'], [cyl(.13, .13, .02, 8), '#4db8e0', 0, .12, 0]]),
  };
  const carry = {}; for (const k in loads) { carry[k] = add(loads[k], .68); carry[k].position.z = .28; }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.42, .54, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .06; ring.renderOrder = 5; g.add(ring);
  const grave = new THREE.Mesh(merge([[box(.09, .8, .09), '#8d6a45', 0, .4, 0], [box(.46, .09, .09), '#8d6a45', 0, .56, 0], [ico(.3), '#b59a6c', 0, -.05, .2, 0, 0, 0, 1, .4, 1.5]]), mat());
  grave.castShadow = true; g.add(grave);
  return { g, body, L, A, carry, ring, grave, dir: 0, lie: 0, phase: v.id * 2 };
}

export function createView(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.shadowMap.enabled = true;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 220), look = new THREE.Vector3(), OFF = new THREE.Vector3(60, 62, 60);
  const sky = new THREE.HemisphereLight('#fff', '#fff', 1), sun = new THREE.DirectionalLight('#fff', 2), glow = new THREE.PointLight('#ff8a3c', 0, 16, 1.4);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.004; sun.shadow.normalBias = .09;
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 140 });
  scene.add(sky, sun, sun.target, glow); sun.target.position.set(N / 2, 0, N / 2);
  scene.background = C('#3aa0b8');
  const G = shapes(), wide = { h: 20 }; let S, W, root, inst, people, sea, pondTop, flames, piles, mark, last = {}, width = 1, height = 1;

  const dummy = new THREE.Object3D();
  function instances(geo, list, place) {
    const m = new THREE.InstancedMesh(geo, mat(), Math.max(1, list.length)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    m.set = (i, k) => { place(list[i], dummy, k); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.instanceMatrix.needsUpdate = true; };
    list.forEach((_, i) => m.set(i, 1)); if (!list.length) m.count = 0; root.add(m); return m;
  }

  function terrain() {
    const M = N + 1, pos = [], col = [], P = (x, y) => [x, W.h[y * M + x], y];
    const tint = { 1: ['#f0d79c', '#ead092'], 2: ['#93bf5a', '#8ab653'], 3: ['#6fa24a', '#679844'], 4: ['#7a6f52', '#6f6549'] };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = W.type[y * N + x], a = P(x, y), b = P(x + 1, y), c = P(x, y + 1), d = P(x + 1, y + 1);
      if (Math.max(a[1], b[1], c[1], d[1]) < -2.2) continue;
      for (const [k, tri] of [[a, c, b], [b, c, d]].entries()) {
        const e = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const color = C(t === 0 ? (e > -.35 ? '#e3cb8f' : '#9fc0a0') : tint[t][(x * 7 + y * 13 + k) % 2]);
        if (t === 2 || t === 3) color.offsetHSL(0, 0, (rand(x * 53 + y * 97 + k) - .5) * .035);
        for (const p of tri) { pos.push(...p); col.push(color.r, color.g, color.b); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat()); m.receiveShadow = true; root.add(m);
  }

  function setGame(s, w) {
    S = s; W = w; last = {};
    if (root) { scene.remove(root); root.traverse(o => { if (o.isMesh) { if (!Object.values(G).includes(o.geometry)) o.geometry.dispose(); o.material.dispose(); } }); }
    root = new THREE.Group(); scene.add(root); terrain();
    sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ color: '#2f9db8', transparent: true, opacity: .74, roughness: .35 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(N / 2, 0, N / 2); sea.receiveShadow = true; root.add(sea);
    const deep = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ color: '#5fa3a5', roughness: 1 })); deep.rotation.x = -Math.PI / 2; deep.position.set(N / 2, -2.3, N / 2); root.add(deep);
    pondTop = new THREE.Mesh(new THREE.CircleGeometry(2.5, 14), new THREE.MeshStandardMaterial({ color: '#3fa9cf', transparent: true, opacity: .86, roughness: .2 }));
    pondTop.rotation.x = -Math.PI / 2; pondTop.position.set(w.pond.x + .5, w.pond.h - .13, w.pond.y + .5); pondTop.receiveShadow = true; root.add(pondTop);

    const by = k => s.nodes.filter(n => n.kind === k);
    const put = (min, stump) => (n, o, k) => {
      const f = 1 + (rand(n.id) - .5) * .4, z = min + (1 - min) * k;
      o.position.set(n.x + .5, heightAt(w, n.x + .5, n.y + .5) - .03, n.y + .5); o.rotation.set(0, rand(n.id + 9) * 6.28, 0);
      if (stump && k === 0) o.scale.set(1.2, .28, 1.2).multiplyScalar(.8), o.position.y -= .1; else o.scale.setScalar(Math.max(.001, f * z));
    };
    const L = { tree: by('tree'), palm: by('palm'), bush: by('bush'), pool: by('pool') };
    inst = {
      tree: [L.tree, instances(G.tree, L.tree, put(.55, true))], palm: [L.palm, instances(G.palm, L.palm, put(1))], bush: [L.bush, instances(G.bush, L.bush, put(1))], pool: [L.pool, instances(G.pool, L.pool, put(1))],
      nuts: [L.palm, instances(G.nuts, L.palm, (n, o, k) => { put(1)(n, o, 1); if (!k) o.scale.setScalar(.001); })],
      berries: [L.bush, instances(G.berries, L.bush, (n, o, k) => { put(1)(n, o, 1); if (!k) o.scale.setScalar(.001); })],
      shells: [L.pool, instances(G.shells, L.pool, (n, o, k) => { put(1)(n, o, 1); if (!k) o.scale.setScalar(.001); })],
    };
    const decor = [[], []];
    for (let i = 0; i < 420; i++) {
      const x = rand(i + s.seed % 999) * N, y = rand(i * 3.3 + s.seed % 777) * N, t = w.type[Math.floor(y) * N + Math.floor(x)];
      if (Math.hypot(x - w.camp.x, y - w.camp.y) < 4.5) continue;
      if (t === 2 || t === 3) decor[i % 14 ? 1 : 0].push({ x, y, i }); else if (t === 1 && i % 7 === 0) decor[0].push({ x, y, i });
    }
    decor.forEach((d, k) => instances(k ? G.tuft : G.rock, d, (n, o) => { o.position.set(n.x, heightAt(w, n.x, n.y) - .02, n.y); o.rotation.set(0, n.i, 0); o.scale.setScalar(k ? .8 + rand(n.i) * .7 : .45 + rand(n.i) * .5); }));

    // Camp: fire, storage that visibly fills up, and the life raft they came in.
    const cx = w.camp.x + .5, cy = w.camp.y + .5, y0 = heightAt(w, cx, cy), solid = (g, x, y, z) => { const m = new THREE.Mesh(g, mat()); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; root.add(m); return m; };
    const ring = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; ring.push([ico(.13), '#77797d', Math.cos(a) * .42, .05, Math.sin(a) * .42]); }
    solid(merge([...ring, [cyl(.07, .07, .7), '#5b3b22', 0, .1, 0, 1.4, 0, .6], [cyl(.07, .07, .7), '#4a301c', 0, .12, 0, 1.4, 1.2, -.6], [cyl(.4, .4, .03, 9), '#3a342f', 0, .01, 0]]), cx, y0, cy);
    flames = [[.26, .8, '#ff7a2a'], [.17, .6, '#ffc04a'], [.09, .4, '#fff0b0']].map(([r, h, c]) => { const m = new THREE.Mesh(cone(r, h, 5), new THREE.MeshBasicMaterial({ color: c })); m.position.set(cx, y0 + .1 + h / 2, cy); root.add(m); return m; });
    glow.position.set(cx, y0 + 1.1, cy);
    const sx = w.store.x + .5, sy = w.store.y + .5, y1 = heightAt(w, sx, sy);
    solid(merge([[box(1.7, .08, 1.3), '#a57c4d', 0, .06, 0], [box(.08, 1.3, .08), '#8a6238', -.8, .65, -.6], [box(.08, 1.3, .08), '#8a6238', .8, .65, -.6], [box(1.9, .05, .9), '#ff6a3c', 0, 1.28, -.3, .28]]), sx, y1, sy);
    const pile = (n, geo, f) => Array.from({ length: n }, (_, i) => { const p = f(i); return solid(geo, sx + p[0], y1 + p[1], sy + p[2]); });
    const log = merge([[cyl(.075, .075, .75), '#8a5c34', 0, 0, 0, 1.57]]), crate = merge([[box(.26, .2, .26), '#c79a5b'], [ico(.08), '#d8304a', .04, .12, .03], [ico(.07), '#7a4a24', -.06, .12, -.04]]), jar = merge([[cyl(.12, .12, .28, 8), '#4db8e0'], [cyl(.13, .13, .05, 8), '#e9eef0', 0, .15, 0]]);
    piles = {
      wood: [pile(10, log, i => i < 4 ? [-.72 + i * .16, .18, .1] : i < 7 ? [-.64 + (i - 4) * .16, .32, .1] : i < 9 ? [-.56 + (i - 7) * .16, .46, .1] : [-.48, .6, .1]), 3],
      food: [pile(5, crate, i => i < 3 ? [.1 + (i % 2) * .29, .2, -.3 + (i > 1 ? .3 : 0)] : [.1 + (i % 2) * .29, .4, -.3]), 4],
      water: [pile(5, jar, i => [.7, .24, -.42 + i * .22]), 3],
    };
    let raft = [cx + 2, cy + 5];
    for (let r = 5; r < 12; r++) { const x = cx + r * .6, y = cy + r * .6; if (heightAt(w, x, y) < .22) { raft = [x, y]; break; } }
    const rm = solid(merge([[new THREE.TorusGeometry(.95, .24, 6, 12), '#ff6a3c', 0, .2, 0, 1.57, 0, 0, 1, 1.35, 1], [cyl(.85, .85, .06, 12), '#2f3f49', 0, .1, 0, 0, 0, 0, 1, 1, 1.35]]), raft[0], Math.max(.02, heightAt(w, raft[0], raft[1])), raft[1]);
    rm.rotation.set(.06, .6, .08);

    people = new Map(); s.people.forEach(v => addPerson(v));
    mark = new THREE.Mesh(new THREE.RingGeometry(.3, .42, 20), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false })); mark.rotation.x = -Math.PI / 2; mark.renderOrder = 6; mark.visible = false; mark.life = 0; root.add(mark);
    look.set(cx, y0, cy); aim();
  }
  function addPerson(v) { const p = makePerson(v); p.g.position.set(v.x, heightAt(W, v.x, v.y), v.y); root.add(p.g); people.set(v.id, p); return p; }

  function aim() {
    look.x = Math.max(2, Math.min(N - 2, look.x)); look.z = Math.max(2, Math.min(N - 2, look.z));
    cam.position.copy(look).add(OFF); cam.lookAt(look);
    const a = width / height, h = wide.h / 2; cam.left = -h * a; cam.right = h * a; cam.top = h; cam.bottom = -h; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  function resize() { width = canvas.clientWidth || 1; height = canvas.clientHeight || 1; gl.setSize(width, height, false); aim(); }

  const v3 = new THREE.Vector3(), ray = new THREE.Raycaster(), night = C('#0d2a44'), day = C('#3aa0b8'), warm = C('#e79a6a'), tmp = C('#000');
  function project(x, y, up = 0) { v3.set(x, heightAt(W, x, y) + up, y).project(cam); return [(v3.x + 1) / 2 * width, (1 - v3.y) / 2 * height]; }
  function groundAt(px, py) {
    ray.setFromCamera({ x: px / width * 2 - 1, y: 1 - py / height * 2 }, cam);
    const o = ray.ray.origin, d = ray.ray.direction;
    for (let t = 20; t < 200; t += .15) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= heightAt(W, x, z)) return x >= 0 && z >= 0 && x < N && z < N && y > -.2 ? { x: Math.floor(x), y: Math.floor(z) } : null; if (y < -3) return null; }
    return null;
  }
  // What is under this point? Survivors win over things, things over ground.
  function pick(px, py, reach = 26) {
    const u = height / wide.h; let best = null, bd = Math.max(reach, u * .55);
    for (const v of S.people) { if (v.dead) continue; const [a, b] = project(v.x, v.y, .6), d = Math.hypot(a - px, (b - py) * .8); if (d < bd) { bd = d; best = { type: 'person', id: v.id }; } }
    if (best) return best;
    bd = Math.max(reach * .7, u * .8);
    const up = { tree: 1, palm: 1.6, bush: .35, pool: .1 };
    for (const n of S.nodes) { const [a, b] = project(n.x + .5, n.y + .5, up[n.kind]), d = Math.hypot(a - px, (b - py) * (n.kind === 'palm' || n.kind === 'tree' ? .65 : 1)); if (d < bd) { bd = d; best = { type: 'node', id: n.id }; } }
    const spot = (k, x, y, r) => { const [a, b] = project(x + .5, y + .5, .3), d = Math.hypot(a - px, b - py); if (d < Math.max(reach, u * r) && d < bd * 1.4 + 6) { best = { type: k }; bd = d; } };
    spot('fire', W.camp.x, W.camp.y, .7); spot('store', W.store.x, W.store.y, 1);
    const g = groundAt(px, py);
    if (g && W.type[g.y * N + g.x] === 4) return { type: 'pond' };
    return best || (g && !W.blocked[g.y * N + g.x] ? { type: 'ground', ...g } : null);
  }
  function flash(x, y) { mark.position.set(x + .5, heightAt(W, x + .5, y + .5) + .08, y + .5); mark.life = 1; }

  function render(dt, speed, selected, now) {
    const f = S.t % DAY, up = Math.min(1, f / 18), dn = Math.max(0, Math.min(1, (f - LIGHT + 28) / 40)), dark = Math.max(1 - up, dn), low = Math.max(0, 1 - Math.abs(dark - .45) * 2.4);
    const a = .35 + f / LIGHT * 2.45; sun.position.set(N / 2 + Math.cos(a) * 46, 18 + Math.sin(Math.min(a, 3)) * 38, N / 2 + 22);
    sun.color.set('#fff3da').lerp(warm, low); sun.intensity = 2.7 * (1 - dark) + .32 * dark; if (dark > .8) sun.color.set('#8fb4ff');
    sky.color.set('#dff2ff').lerp(tmp.set('#5f86c9'), dark); sky.groundColor.set('#b9a77c').lerp(tmp.set('#1c2b45'), dark); sky.intensity = 1.35 - dark * .55;
    scene.background.copy(day).lerp(night, dark); sea.material.color.set('#2f9db8').lerp(tmp.set('#123f63'), dark);
    sea.position.y = Math.sin(now * .7) * .035;
    const lit = S.fire > 0, big = lit ? .55 + Math.min(1, S.fire / RULES.fireNight) * .6 : 0;
    flames.forEach((m, i) => { m.visible = lit; const w = 1 + Math.sin(now * (9 + i * 3) + i) * .13; m.scale.set(big, big * w, big); m.rotation.y = now * (i + 1); });
    glow.intensity = lit ? (dark * 34 + 3) * (.9 + Math.sin(now * 11) * .06 + Math.sin(now * 17) * .04) : 0;

    for (const k in inst) {
      const [list, m] = inst[k];
      list.forEach((n, i) => { const v = n.kind === 'tree' ? n.amt / n.max : n.amt > 0 ? 1 : 0; if (last[k + i] !== v) { last[k + i] = v; m.set(i, v); } });
    }
    for (const k in piles) { const n = Math.ceil(S.stock[k] / piles[k][1]); if (last[k] !== n) { last[k] = n; piles[k][0].forEach((m, i) => m.visible = i < n); } }

    for (const v of S.people) {
      const p = people.get(v.id) || addPerson(v), k = v.task, ease = Math.min(1, dt * 14);
      p.g.position.x += (v.x - p.g.position.x) * ease; p.g.position.z += (v.y - p.g.position.z) * ease; p.g.position.y = heightAt(W, p.g.position.x, p.g.position.z);
      p.grave.visible = !!v.dead; p.body.visible = !v.dead; p.ring.visible = !v.dead && v.id === selected; if (v.dead) continue;
      let turn = v.dir - p.dir; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); p.dir += turn * ease;
      const down = k?.type === 'sleep' && k.down, sit = !v.moving && (k?.type === 'break' || k?.type === 'idle' || k?.type === 'warm'), busy = !v.moving && ['gather', 'eat', 'drink', 'tend'].includes(k?.type);
      p.lie += ((down ? 1 : 0) - p.lie) * Math.min(1, dt * 6);
      p.body.rotation.set(-p.lie * 1.5, p.dir, 0, 'YXZ'); p.body.position.y = p.lie * .14 - (sit ? .24 : 0);
      if (speed) p.phase += dt * speed * (v.moving ? 8 : 5);
      const w = Math.sin(p.phase), hold = v.carry && !busy;
      p.L[0].rotation.x = v.moving ? w * .7 : sit ? -1.45 : 0; p.L[1].rotation.x = v.moving ? -w * .7 : sit ? -1.45 : 0;
      p.A[0].rotation.x = hold ? -1.1 : v.moving ? -w * .6 : busy ? -1.2 + w * .6 : 0; p.A[1].rotation.x = hold ? -1.1 : v.moving ? w * .6 : busy ? -1.2 + w * .6 : 0;
      for (const c in p.carry) p.carry[c].visible = !!hold && v.carry.kind === c;
    }
    mark.visible = mark.life > 0; if (mark.life > 0) { mark.life -= dt * 1.4; mark.material.opacity = Math.max(0, mark.life); mark.scale.setScalar(1.6 - mark.life * .6); }
    gl.render(scene, cam);
  }

  // Screen drag to world movement for this fixed camera angle.
  function pan(dx, dy) { const u = wide.h / height, r = dx * u * .7071, f = dy * u * .7071 / .59; look.x -= r + f; look.z -= f - r; look.y = Math.max(0, heightAt(W, look.x, look.z)); aim(); }
  function zoom(k) { wide.h = Math.max(8, Math.min(48, wide.h * k)); aim(); }
  function center(x, y, shift = 0) { look.set(x, Math.max(0, heightAt(W, x, y)), y); aim(); if (shift) pan(0, -shift); }
  return { setGame, resize, render, pan, zoom, center, project, pick, flash, setHeight: h => { wide.h = h; aim(); } };
}
