// The rules of the game. No graphics here, so this file also runs in Node (see tests/balance.mjs).
// `s` is the whole game state as plain JSON; `w` is the island, rebuilt from the seed.

export const N = 52;            // the map is N x N tiles
export const DAY = 360;         // seconds per game day at normal speed
export const LIGHT = 240;       // of which daylight

// ---- numbers to tune by playing ----
export const RULES = {
  walk: 1.2, carry: 4, urgent: 25, fireNight: 24, fireReach: 4.5,
  fall: { food: 50 / DAY, water: 80 / DAY, rest: 80 / LIGHT, warmth: 60 / (DAY - LIGHT) },
  sleep: 80 / (DAY - LIGHT), meal: 20, drink: 50,
  hurt: { food: 25 / DAY, water: 50 / DAY, rest: 25 / DAY, warmth: 25 / DAY }, heal: 15 / DAY,
  work: { tree: 20, bush: 10, palm: 13, pond: 6, pool: 110 },
  cap: { wood: 30, food: 20, water: 15 },
  start: { wood: 6, food: 5, water: 4 },
  count: { tree: 95, bush: 5, palm: 4, pool: 3 },
  max: { tree: 8, bush: 3, palm: 3, pool: 6 },
  regrow: { tree: 5 * DAY, bush: 6 * DAY, palm: 7 * DAY, pool: .3 * DAY },   // seconds per unit
};

export const JOBS = ['water', 'food', 'wood', 'fire'];
export const TRAITS = {
  lazy: ['Lazy', 'Stops for extra breaks during the day'],
  hard: ['Hard-working', 'Keeps going until nearly exhausted'],
  owl: ['Night owl', 'Works after dark, sleeps through the morning'],
  eater: ['Big eater', 'Hungry 50% faster, but carries twice as much'],
  careful: ['Careful', 'Won’t leave the firelight at night unless ordered'],
  selfish: ['Selfish', 'Takes a double portion when food is short'],
};
const NAMES = ['Ines', 'Tomasz', 'Amara', 'Viktor', 'Leila', 'Noah', 'Hanna', 'Kofi', 'Mei', 'Rafael', 'Sofia', 'Emil', 'Zofia', 'Dario', 'Yuki', 'Samuel', 'Nadia', 'Oskar', 'Priya', 'Mateo', 'Freya', 'Idris', 'Clara', 'Jonas'];
const PASTS = [['Gardener', 'gathering'], ['Carpenter', 'building'], ['Line cook', 'cooking'], ['Postal worker', 'gathering'], ['Architect', 'building'], ['Baker', 'cooking'], ['Forester', 'gathering'], ['Electrician', 'building'], ['Nurse', 'cooking'], ['Dock worker', 'gathering'], ['Stage hand', 'building'], ['Teacher', 'cooking'], ['Accountant', null], ['Violinist', null], ['Taxi driver', null], ['Student', null]];

export function rnd(s) {
  s.r = (s.r + 0x6D2B79F5) | 0;
  let t = Math.imul(s.r ^ (s.r >>> 15), 1 | s.r);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const nearShore = (w, v, k) => k.shore ||= w.shore.reduce((a, b) => dist(v.x, v.y, a.x, a.y) <= dist(v.x, v.y, b.x, b.y) ? a : b);
const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const at = (x, y) => y * N + x;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- island

function noise(seed) {
  const v = (x, y) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const one = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
    const u = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g);
    return (v(i, j) * (1 - u) + v(i + 1, j) * u) * (1 - t) + (v(i, j + 1) * (1 - u) + v(i + 1, j + 1) * u) * t;
  };
  return (x, y) => one(x, y) * .6 + one(x * 2.1 + 9, y * 2.1 + 4) * .28 + one(x * 4.3 + 3, y * 4.3 + 7) * .12;
}

export function buildWorld(seed) {
  const n = noise(seed), M = N + 1, h = new Float32Array(M * M);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const a = x / N * 2 - 1, b = y / N * 2 - 1;
    const e = .8 - (a * a + b * b) * 1.28 + (n(x * .11, y * .11) - .5) * .85;
    h[y * M + x] = e > 0 ? e * 3.6 : Math.max(e * 4, -2.5);
  }
  const mid = (x, y) => (h[y * M + x] + h[y * M + x + 1] + h[(y + 1) * M + x] + h[(y + 1) * M + x + 1]) / 4;
  const flatten = (cx, cy, r, level) => {
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const d = dist(x, y, cx + .5, cy + .5);
      if (d < r + 2.5) { const k = clamp((r + 2.5 - d) / 2.5, 0, 1); h[y * M + x] += (level - h[y * M + x]) * k; }
    }
  };
  // Camp: a flat spot just above the beach, on the side that faces the camera.
  let camp = null, best = -1e9;
  for (let y = 6; y < N - 6; y++) for (let x = 6; x < N - 6; x++) {
    const e = mid(x, y);
    if (e < .35 || e > .75) continue;
    let ok = 0;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (mid(x + i, y + j) > .1) ok++;
    const score = ok * 2 + (x + y) * .8 - Math.abs(x - y) * .5;
    if (score > best) { best = score; camp = { x, y }; }
  }
  flatten(camp.x, camp.y, 3, .5);
  // Pond: fresh water inland, a real walk from camp.
  let pond = null; best = -1e9;
  for (let y = 6; y < N - 6; y++) for (let x = 6; x < N - 6; x++) {
    const e = mid(x, y), d = dist(x, y, camp.x, camp.y);
    if (e < .8 || d < 11) continue;
    const score = -Math.abs(d - 14) - Math.abs(e - 1.2) * 2 + n(x * .7, y * .7) * 3;
    if (score > best) { best = score; pond = { x, y }; }
  }
  pond.h = mid(pond.x, pond.y);
  flatten(pond.x, pond.y, 2.6, pond.h);
  const type = new Uint8Array(N * N), blocked = new Uint8Array(N * N);   // 0 sea 1 sand 2 grass 3 forest 4 pond
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const e = mid(x, y), i = at(x, y);
    type[i] = e < .08 ? 0 : e < .55 ? 1 : n(x * .16 + 40, y * .16) > .5 ? 3 : 2;
    if (dist(x, y, pond.x, pond.y) < 2.1) type[i] = 4;
    blocked[i] = type[i] === 0 || type[i] === 4 ? 1 : 0;
  }
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) if (dist(x, y, pond.x + .5, pond.y + .5) < 1.9) h[y * M + x] -= .45;
  const store = { x: camp.x + 3, y: camp.y - 2 };
  blocked[at(camp.x, camp.y)] = blocked[at(store.x, store.y)] = 1;
  const w = { seed, h, type, blocked, camp, pond, store, shore: [] };
  const open = flood(w);
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (open[at(x, y)] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => type[at(x + a, y + b)] === 4)) w.shore.push({ x, y });
  return w;
}

export function heightAt(w, x, y) {
  const M = N + 1; x = clamp(x, 0, N - .001); y = clamp(y, 0, N - .001);
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, h = w.h;
  return (h[j * M + i] * (1 - f) + h[j * M + i + 1] * f) * (1 - g) + (h[(j + 1) * M + i] * (1 - f) + h[(j + 1) * M + i + 1] * f) * g;
}

function flood(w) {
  const seen = new Uint8Array(N * N), q = [at(w.camp.x, w.camp.y + 1)]; seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop(), x = i % N, y = (i / N) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + a, Y = y + b, k = at(X, Y);
      if (X >= 0 && Y >= 0 && X < N && Y < N && !seen[k] && !w.blocked[k]) { seen[k] = 1; q.push(k); }
    }
  }
  return seen;
}

function placeNodes(s, w) {
  const open = flood(w), taken = new Set(), nodes = [];
  const put = (kind, count, test) => {
    for (let tries = 0, c = 0; c < count && tries < 6000; tries++) {
      const x = Math.floor(rnd(s) * N), y = Math.floor(rnd(s) * N), i = at(x, y);
      if (!open[i] || taken.has(i) || dist(x, y, w.camp.x, w.camp.y) < 5 || dist(x, y, w.pond.x, w.pond.y) < 4 || !test(w.type[i], x, y)) continue;
      taken.add(i); c++;
      const max = RULES.max[kind];
      nodes.push({ kind, x, y, max, amt: kind === 'tree' ? max : 1 + Math.floor(rnd(s) * max), grow: 0 });
    }
  };
  put('bush', RULES.count.bush, t => t >= 2);
  put('palm', RULES.count.palm, t => t === 1);
  put('pool', RULES.count.pool, (t, x, y) => t === 1 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => w.type[at(x + a, y + b)] === 0) && !nodes.some(n => n.kind === 'pool' && dist(n.x, n.y, x, y) < 7));
  put('tree', RULES.count.tree, t => t === 3 || (t === 2 && rnd(s) < .12));
  for (const n of nodes) w.blocked[at(n.x, n.y)] = 1;
  const can = flood(w);
  const keep = nodes.filter(n => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => can[at(n.x + a, n.y + b)]));
  keep.forEach((n, i) => n.id = i);
  return keep;
}

// ---------------------------------------------------------------- setup

function makeSurvivor(s, id, used) {
  let name; do name = pick(s, NAMES); while (used.has(name)); used.add(name);
  const [past, good] = pick(s, PASTS), keys = Object.keys(TRAITS);
  const a = pick(s, keys); let b;
  do b = pick(s, keys); while (b === a || (a === 'lazy' && b === 'hard') || (a === 'hard' && b === 'lazy'));
  const skills = {};
  for (const k of ['gathering', 'building', 'cooking']) skills[k] = clamp(Math.floor(rnd(s) * 4) + (k === good ? 2 : 0), 0, 5);
  return {
    id, name, past, traits: [a, b], skills, look: Math.floor(rnd(s) * 1000),
    x: 0, y: 0, dir: 0, moving: false, health: 100, food: 70, water: 65, rest: 100, warmth: 100,
    work: { water: 2, food: 2, wood: 2, fire: 3 },
    carry: null, task: null, order: null, path: null, goal: null, timer: 0, think: rnd(s), breakAt: 40 + rnd(s) * 60,
    said: {}, dead: null,
  };
}

export function newGame(seed = Math.floor(Math.random() * 1e9)) {
  const s = { v: 1, seed, r: seed, t: 0, stock: { ...RULES.start }, fire: 0, people: [], nodes: [], log: [], logId: 0, over: false };
  const w = buildWorld(seed), used = new Set();
  s.nodes = placeNodes(s, w);
  for (let i = 0; i < 3; i++) {
    const v = makeSurvivor(s, i, used); const p = spot(w, i);
    v.x = p.x + .5; v.y = p.y + .5; s.people.push(v);
  }
  say(s, `${s.people.map(v => v.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} reach the beach.`);
  return { s, w };
}
export function restore(s) {
  const w = buildWorld(s.seed);
  for (const n of s.nodes) w.blocked[at(n.x, n.y)] = 1;
  return { s, w };
}

// ---------------------------------------------------------------- helpers

export const isDark = s => s.t % DAY >= LIGHT;
export const dayOf = s => Math.floor(s.t / DAY) + 1;
export const clock = s => { const m = Math.floor((s.t % DAY) / DAY * 1440 / 10) * 10 + 360; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const alive = s => s.people.filter(v => !v.dead);
const has = (v, t) => v.traits.includes(t);
const load = v => RULES.carry * (has(v, 'eater') ? 2 : 1);
const spot = (w, i) => { const o = [[-2, 0], [0, 2], [2, 1], [0, -2], [-2, 2], [2, 3]][i % 6]; return { x: w.camp.x + o[0], y: w.camp.y + o[1] }; };
const nearFire = (w, v) => dist(v.x, v.y, w.camp.x + .5, w.camp.y + .5) < RULES.fireReach;

function say(s, text, tone = '', who = null) {
  s.log.push({ id: ++s.logId, t: s.t, text, tone, who });
  if (s.log.length > 120) s.log.shift();
}
// At most one remark of a kind per survivor per day.
function remark(s, v, key, text, tone) {
  if (v.said[key] === dayOf(s)) return;
  v.said[key] = dayOf(s); say(s, text, tone, v.id);
}

function findPath(w, sx, sy, tx, ty) {
  const start = at(sx, sy), goal = at(tx, ty);
  if (start === goal) return [];
  const g = new Float32Array(N * N).fill(1e9), from = new Int16Array(N * N).fill(-1), heap = [[0, start]]; g[start] = 0;
  const est = i => { const a = Math.abs(i % N - tx), b = Math.abs(((i / N) | 0) - ty); return Math.max(a, b) + .414 * Math.min(a, b); };
  const free = i => !w.blocked[i] || i === goal;
  const push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break;[heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } }
    return top;
  };
  while (heap.length) {
    const [, i] = pop();
    if (i === goal) {
      const path = []; let k = i;
      while (k !== start) { path.push(k); k = from[k]; }
      path.reverse(); if (w.blocked[goal]) path.pop();
      return path;
    }
    const x = i % N, y = (i / N) | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue;
      const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
      const k = at(X, Y); if (!free(k)) continue;
      if (a && b && (w.blocked[at(X, y)] || w.blocked[at(x, Y)])) continue;
      const c = g[i] + (a && b ? 1.414 : 1);
      if (c < g[k]) { g[k] = c; from[k] = i; push([c + est(k), k]); }
    }
  }
  return null;
}

// Returns true on arrival, false on the way, null if there is no way.
function moveTo(s, w, v, tx, ty, dt) {
  const goal = at(tx, ty);
  if (v.there === goal) return true;
  v.there = null;
  if (v.goal !== goal || !v.path) {
    v.path = findPath(w, Math.floor(v.x), Math.floor(v.y), tx, ty); v.goal = goal;
    if (!v.path) { v.goal = null; return null; }
  }
  let left = RULES.walk * dt * (isDark(s) && !nearFire(w, v) ? .7 : 1);
  while (left > 0 && v.path.length) {
    const i = v.path[0], X = i % N + .5, Y = ((i / N) | 0) + .5, d = dist(v.x, v.y, X, Y);
    if (d > .01) v.dir = Math.atan2(X - v.x, Y - v.y);
    if (d <= left) { v.x = X; v.y = Y; left -= d; v.path.shift(); }
    else { v.x += (X - v.x) / d * left; v.y += (Y - v.y) / d * left; left = 0; }
    v.moving = true;
  }
  if (v.path.length) return false;
  if (w.blocked[goal]) v.dir = Math.atan2(tx + .5 - v.x, ty + .5 - v.y);
  v.path = null; v.goal = null; v.there = goal; return true;
}

// ---------------------------------------------------------------- deciding

const staysIn = (s, v) => isDark(s) && has(v, 'careful');

function nearestNode(s, v, test) {
  let best = null, bd = 1e9;
  for (const n of s.nodes) {
    if (n.amt < 1 || !test(n)) continue;
    const claimed = s.people.filter(o => o !== v && !o.dead && o.task && o.task.node === n.id).length;
    const d = dist(v.x, v.y, n.x, n.y) + claimed * 8 - Math.min(n.amt, 3) * .8 + (n.kind === 'pool' ? 14 : 0);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
const isFood = n => n.kind !== 'tree';

function serve(s, w, v, need) {
  const home = dist(v.x, v.y, w.store.x, w.store.y);
  if (need === 'food') {
    if (v.carry?.kind === 'food') return { type: 'eat', from: 'carry', need };
    const n = staysIn(s, v) ? null : nearestNode(s, v, isFood);
    if (s.stock.food > 0 && (!n || home < dist(v.x, v.y, n.x, n.y) + 6)) return { type: 'eat', from: 'stock', need };
    return n && { type: 'eat', from: 'node', node: n.id, need };
  }
  if (need === 'water') {
    if (v.carry?.kind === 'water') return { type: 'drink', from: 'carry', need };
    if (s.stock.water > 0 && home < dist(v.x, v.y, w.pond.x, w.pond.y) + 6) return { type: 'drink', from: 'stock', need };
    return staysIn(s, v) ? null : { type: 'drink', from: 'pond', need };
  }
  if (need === 'rest') return { type: 'sleep', need };
  if (need === 'warmth') {
    if (s.fire > 0) return nearFire(w, v) ? null : { type: 'warm', need };
    return s.stock.wood > 0 ? { type: 'tend', need } : null;
  }
}

function urgentTask(s, w, v, limit = RULES.urgent) {
  const list = ['water', 'food', 'warmth', 'rest'].filter(k => v[k] < (k === 'rest' && has(v, 'hard') ? 8 : limit)).sort((a, b) => v[a] - v[b]);
  for (const k of list) { const t = serve(s, w, v, k); if (t) return t; }
  return null;
}

function jobTask(s, w, v, job) {
  const c = RULES.cap;
  if (job === 'fire') return s.t % DAY > LIGHT - 50 && s.fire < RULES.fireNight - 2 && s.stock.wood > 0 && !s.people.some(o => o !== v && !o.dead && o.task?.type === 'tend') ? { type: 'tend' } : null;
  if (s.stock[job] >= c[job]) return null;
  if (job === 'water') return { type: 'gather', kind: 'water', pond: true };
  const n = nearestNode(s, v, job === 'wood' ? n => n.kind === 'tree' : isFood);
  return n && { type: 'gather', kind: job, node: n.id };
}

function wantsSleep(s, v) {
  if (has(v, 'owl')) return !isDark(s) && s.t % DAY < LIGHT * .6 && v.rest < 62;
  if (has(v, 'hard')) return false;
  return isDark(s) && v.rest < 92;
}

function choose(s, w, v) {
  const u = urgentTask(s, w, v); if (u) return u;
  if (has(v, 'selfish') && v.food < 65 && s.stock.food > 0 && s.stock.food <= alive(s).length + 1) return { type: 'eat', from: 'stock', need: 'food', greedy: true };
  if (v.carry) return { type: 'haul' };
  const home = nearFire(w, v);
  if (home && v.water < 55 && s.stock.water > 0) return { type: 'drink', from: 'stock', need: 'water' };
  if (home && v.food < 58 && s.stock.food > 0) return { type: 'eat', from: 'stock', need: 'food' };
  if (v.work.fire) { const t = jobTask(s, w, v, 'fire'); if (t && v.work.fire >= Math.max(v.work.water, v.work.food, v.work.wood)) return t; }
  if (wantsSleep(s, v)) return { type: 'sleep', need: 'rest' };
  if (isDark(s) && (has(v, 'careful') || !(has(v, 'hard') || has(v, 'owl')))) {
    if (has(v, 'careful') && (has(v, 'hard') || has(v, 'owl'))) remark(s, v, 'careful', `${v.name} is awake but won’t leave the firelight.`);
    return { type: 'idle', time: 6 + rnd(s) * 6 };
  }
  if (has(v, 'lazy') && !isDark(s) && s.t > v.breakAt) {
    v.breakAt = s.t + 45 + rnd(s) * 45;
    remark(s, v, 'lazy', `${v.name} sits down for a break. Again.`);
    return { type: 'break', time: 18 };
  }
  for (let level = 3; level > 0; level--) {
    // Same priority: do what the camp is shortest of, counting what others are already fetching.
    const jobs = JOBS.filter(j => v.work[j] === level).map(j => {
      const busy = s.people.filter(o => o !== v && !o.dead && o.task?.kind === j).length;
      return [j === 'fire' ? -1 : (s.stock[j] + busy * RULES.carry) / RULES.cap[j], j];
    }).sort((a, b) => a[0] - b[0]);
    for (const [, j] of jobs) { const t = jobTask(s, w, v, j); if (t) return t; }
  }
  return { type: 'idle', time: 6 + rnd(s) * 6 };
}

export function giveOrder(s, w, v, o) {
  if (v.dead) return;
  v.order = o; v.task = null; v.path = null; v.goal = null; v.timer = 0;
  if (o.type === 'goto' && w.blocked[at(o.x, o.y)]) v.order = null;
}
export function cancelOrder(v) { v.order = null; v.task = null; v.path = null; v.goal = null; v.timer = 0; }

function orderTask(s, w, v) {
  const o = v.order;
  const refuse = text => { say(s, text, 'warn', v.id); v.order = null; return null; };
  if (o.type === 'gather') return s.nodes[o.node].amt >= 1 ? { type: 'gather', kind: s.nodes[o.node].kind === 'tree' ? 'wood' : 'food', node: o.node } : refuse(`${v.name} finds nothing left there.`);
  if (o.type === 'water') return { type: 'gather', kind: 'water', pond: true };
  if (o.type === 'goto') return { type: 'goto', x: o.x, y: o.y };
  if (o.type === 'fire') return s.stock.wood > 0 ? { type: 'tend' } : refuse(`There is no wood for the fire.`);
  if (o.type === 'sleep') return { type: 'sleep', need: 'rest' };
  if (o.type === 'eat') return serve(s, w, v, 'food') || refuse(`${v.name} can’t find anything to eat.`);
  if (o.type === 'drink') return serve(s, w, v, 'water') || (isDark(s) ? { type: 'drink', from: 'pond', need: 'water' } : null);
}

// ---------------------------------------------------------------- doing

function finish(v) { v.task = null; v.timer = 0; v.path = null; v.goal = null; }
function done(v) { finish(v); v.order = null; }

function act(s, w, v, dt) {
  const k = v.task, go = (x, y) => { const r = moveTo(s, w, v, x, y, dt); if (r === null) done(v); return r === true; };
  const speed = 1 + v.skills.gathering * .1;
  switch (k.type) {
    case 'gather': {
      if (v.carry && v.carry.kind !== k.kind) { say(s, `${v.name} drops ${v.carry.n} ${v.carry.kind} to follow the order.`, 'warn', v.id); v.carry = null; }
      const n = k.pond ? null : s.nodes[k.node], full = v.carry && v.carry.n >= load(v);
      if (full || (n && n.amt < 1)) { if (v.carry) { v.task = { type: 'haul' }; v.timer = 0; } else done(v); return; }
      const to = n || nearShore(w, v, k);
      if (!go(to.x, to.y)) return;
      if (k.pond) v.dir = Math.atan2(w.pond.x + .5 - v.x, w.pond.y + .5 - v.y);
      v.timer += dt * speed * (isDark(s) ? .7 : 1);
      if (v.timer >= RULES.work[k.pond ? 'pond' : n.kind]) {
        v.timer = 0; if (n) n.amt--;
        v.carry = { kind: k.kind, n: (v.carry?.n || 0) + 1 };
      }
      return;
    }
    case 'haul':
      if (!v.carry) return done(v);
      if (!go(w.store.x, w.store.y)) return;
      s.stock[v.carry.kind] = Math.min(RULES.cap[v.carry.kind], s.stock[v.carry.kind] + v.carry.n);
      v.carry = null; return done(v);
    case 'eat': case 'drink': {
      const kind = k.type === 'eat' ? 'food' : 'water', gain = k.type === 'eat' ? RULES.meal : RULES.drink;
      if (k.from === 'stock') {
        if (!go(w.store.x, w.store.y)) return;
        if (s.stock[kind] < 1) return done(v);
        if ((v.timer += dt) < 3) return;
        let n = 1;
        if (has(v, 'selfish') && kind === 'food' && s.stock.food >= 2 && s.stock.food <= alive(s).length + 1) { n = 2; say(s, `${v.name} takes a double portion while food is short.`, 'warn', v.id); }
        s.stock[kind] -= n; v[kind] = Math.min(100, v[kind] + gain * n); return done(v);
      }
      if (k.from === 'carry') {
        if (!v.carry || v.carry.kind !== kind) return done(v);
        if ((v.timer += dt) < 3) return;
        if (--v.carry.n < 1) v.carry = null;
        v[kind] = Math.min(100, v[kind] + gain); return done(v);
      }
      const n = k.from === 'node' ? s.nodes[k.node] : null;
      if (n && n.amt < 1) return finish(v);
      const to = n || nearShore(w, v, k);
      if (!go(to.x, to.y)) return;
      if (!n) v.dir = Math.atan2(w.pond.x + .5 - v.x, w.pond.y + .5 - v.y);
      if ((v.timer += dt * speed) < RULES.work[n ? n.kind : 'pond']) return;
      if (n) n.amt--;
      v[kind] = Math.min(100, v[kind] + gain); v.timer = 0;
      if (v[kind] > 70 || n) done(v);
      return;
    }
    case 'sleep': {
      const p = spot(w, v.id);
      if (!k.down && v.rest <= 1 && !nearFire(w, v)) { k.down = true; v.path = null; v.goal = null; v.there = null; say(s, `${v.name} collapses and sleeps on the ground.`, 'warn', v.id); }
      if (!k.down && !go(p.x, p.y)) return;
      k.down = true; v.rest = Math.min(100, v.rest + (RULES.sleep + RULES.fall.rest) * dt);
      if (v.rest >= 99 || (!isDark(s) && v.rest > 70 && !has(v, 'owl') && !has(v, 'hard'))) done(v);
      return;
    }
    case 'tend':
      if (s.stock.wood < 1 && !k.got) return done(v);
      if (!k.got) { if (!go(w.store.x, w.store.y)) return; k.got = Math.min(s.stock.wood, Math.max(1, Math.ceil(RULES.fireNight - s.fire))); s.stock.wood -= k.got; return; }
      if (!go(w.camp.x, w.camp.y)) return;
      if ((v.timer += dt) < 3) return;
      if (s.fire <= 0) say(s, `${v.name} lights the fire.`, 'good', v.id);
      s.fire += k.got; return done(v);
    case 'warm': { const p = spot(w, v.id); if (go(p.x, p.y) && (v.warmth > 60 || s.fire <= 0)) done(v); return; }
    case 'goto': if (go(k.x, k.y) && (v.timer += dt) > 20) done(v); return;
    case 'break': if ((v.timer += dt) > k.time) finish(v); return;
    case 'idle': { const p = spot(w, v.id); if (go(p.x, p.y) && (v.timer += dt) > k.time) finish(v); return; }
  }
}

const CAUSE = { food: 'hunger', water: 'thirst', rest: 'exhaustion', warmth: 'cold' };
const WARN = { food: 'is starving', water: 'is desperately thirsty', rest: 'can barely stand', warmth: 'is freezing' };

function live(s, w, v, dt) {
  const F = RULES.fall, dark = isDark(s), asleep = v.task?.type === 'sleep' && v.task.down;
  v.food -= F.food * dt * (has(v, 'eater') ? 1.5 : 1);
  v.water -= F.water * dt; v.rest -= F.rest * dt;
  if (s.fire > 0 && nearFire(w, v)) v.warmth += 1.2 * dt; else v.warmth += dark ? -F.warmth * dt : .8 * dt;
  let worst = null, hurt = 0;
  for (const k of ['food', 'water', 'rest', 'warmth']) {
    v[k] = clamp(v[k], 0, 100);
    if (v[k] <= 0) { hurt += RULES.hurt[k]; if (!worst || RULES.hurt[k] > RULES.hurt[worst]) worst = k; remark(s, v, 'w' + k, `${v.name} ${WARN[k]}.`, 'bad'); }
  }
  if (hurt) v.health -= hurt * dt;
  else if (v.food > 30 && v.water > 30) v.health = Math.min(100, v.health + RULES.heal * dt * (asleep ? 2 : 1));
  if (v.health <= 0) {
    v.health = 0; v.dead = { t: s.t, cause: CAUSE[worst] }; v.task = v.order = v.carry = v.path = null; v.moving = false;
    say(s, `${v.name} has died of ${CAUSE[worst]}.`, 'bad', v.id);
  }
}

export function step(s, w, dt) {
  if (s.over) return;
  const wasDark = isDark(s), day = dayOf(s);
  s.t += dt;
  if (isDark(s)) {
    if (!wasDark) say(s, s.fire > 0 ? 'Night falls. The fire is burning.' : 'Night falls and there is no fire.', s.fire > 0 ? '' : 'warn');
    if (s.fire > 0) { s.fire = Math.max(0, s.fire - RULES.fireNight / (DAY - LIGHT) * dt); if (s.fire === 0) say(s, 'The fire has gone out.', 'warn'); }
  }
  if (dayOf(s) !== day) say(s, `Day ${dayOf(s)} begins.`);
  for (const n of s.nodes) if (n.amt < n.max && (n.grow += dt) >= RULES.regrow[n.kind]) { n.grow = 0; n.amt++; }
  for (const v of s.people) {
    if (v.dead) continue;
    v.moving = false;
    live(s, w, v, dt); if (v.dead) continue;
    if (!v.order && v.task && (v.think -= dt) < 0) {
      v.think = 1;
      const k = v.task, down = k.type === 'sleep';
      const thirsty = k.need === 'food' && k.from === 'node' && v.water < 12;
      if (!k.need || thirsty || (down && v.rest > 35)) { const u = urgentTask(s, w, v, down ? 10 : RULES.urgent); if (u && u.need !== k.need) finish(v), v.task = u; }
      if (v.task === k && (k.type === 'gather' || k.type === 'break') && isDark(s) && (staysIn(s, v) || !(has(v, 'hard') || has(v, 'owl')))) finish(v);
    }
    if (!v.task) v.task = v.order ? orderTask(s, w, v) || choose(s, w, v) : choose(s, w, v);
    if (v.task.type === 'gather' && isDark(s) && !v.order) remark(s, v, 'night', `${v.name} keeps working in the dark.`);
    act(s, w, v, dt);
  }
  if (!alive(s).length) { s.over = true; say(s, 'Nobody is left on the island.', 'bad'); }
}

export function describe(s, v) {
  if (v.dead) return `Died of ${v.dead.cause}`;
  const k = v.task; if (!k) return 'Thinking';
  switch (k.type) {
    case 'gather': return v.moving ? { water: 'Going for water', wood: 'Going for wood', food: 'Going for food' }[k.kind] : k.pond ? 'Filling water' : { tree: 'Chopping wood', bush: 'Picking berries', palm: 'Collecting coconuts', pool: 'Gathering shellfish' }[s.nodes[k.node].kind];
    case 'haul': return `Carrying ${v.carry?.kind ?? ''} to camp`;
    case 'eat': return v.moving ? 'Going to eat' : 'Eating';
    case 'drink': return v.moving ? 'Going to drink' : 'Drinking';
    case 'sleep': return k.down ? 'Asleep' : 'Going to bed';
    case 'tend': return 'Tending the fire';
    case 'warm': return 'Warming up';
    case 'goto': return v.moving ? 'Walking there' : 'Waiting there';
    case 'break': return 'Taking a break';
    case 'idle': return isDark(s) ? 'Sitting by the fire' : 'Idle';
  }
}
