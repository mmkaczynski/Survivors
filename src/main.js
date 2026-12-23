// Panels, touch and mouse, and the clock that drives the game.
import { newGame, restore, step, giveOrder, cancelOrder, describe, clock, dayOf, alive, isDark, DAY, RULES, JOBS, TRAITS } from './sim.js';
import { createView, SHIRT } from './view.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const canvas = $('map'), LEVEL = ['Off', 'Low', 'Normal', 'High'], JOB = { water: 'Water', food: 'Food', wood: 'Wood', fire: 'Fire' };
const NEEDS = { food: 'Food', water: 'Water', rest: 'Rest', warmth: 'Warmth' };
const ICON = {
  wood: 'M2 9l9-6 3 4-9 6zM1 11l2 3 2-1-2-3z', food: 'M8 5C5 2 1 5 2 9c1 4 4 6 6 5 2 1 5-1 6-5 1-4-3-7-6-4zM8 4c0-2 1-3 3-3 0 2-1 3-3 3z',
  water: 'M8 1c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z', fire: 'M8 1c1 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 1 1 2 2 2 1-2 0-4 1-7z',
};
const svg = k => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;

let view, s, w, speed = 0, lastSpeed = 1, selected = null, started = false, milestone = false, logSeen = 0;
try { view = createView(canvas); } catch (e) { gameFailed('This game needs WebGL 3D graphics, which this browser has turned off.'); throw e; }

// ---------------------------------------------------------------- panels

function build() {
  $('stock').innerHTML = ['wood', 'food', 'water', 'fire'].map(k => `<div id="s-${k}" title="${JOB[k]}">${svg(k)}<b></b><small>${JOB[k]}</small></div>`).join('');
  $('crew').style.setProperty('--n', s.people.length);
  $('crew').replaceChildren(...s.people.map(v => {
    const b = el('button', { id: 'c' + v.id }); b.style.setProperty('--c', SHIRT[v.id % 6]);
    const bar = (k, cls = '') => { const i = el('i'), o = el('span', { className: 'bar ' + cls }, i); i.dataset.k = k; o.style.setProperty('--k', `var(--${k})`); return o; };
    b.append(el('b', { textContent: v.name }), el('small'), bar('health', 'hp'), el('span', { className: 'needs' }, ...Object.keys(NEEDS).map(k => bar(k))));
    b.onclick = () => { select(selected === v.id ? null : v.id); if (selected !== null) view.center(v.x, v.y, innerHeight * .12); };
    return b;
  }));
  $('labels').replaceChildren(...s.people.map(v => el('span', {}, el('b', { textContent: v.name }), el('em', { style: 'font-style:normal' }))));
  grid(); logSeen = 0; $('lines').replaceChildren(); $('news').replaceChildren();
}

function grid() {
  const g = $('grid'); g.style.gridTemplateColumns = `56px repeat(${s.people.length},minmax(0,1fr))`;
  g.replaceChildren(el('span'), ...s.people.map(v => el('span', { textContent: v.name })), ...JOBS.flatMap(j => [el('span', { textContent: JOB[j] }), ...s.people.map(v => {
    const b = el('button', { disabled: !!v.dead }), show = () => { b.textContent = v.dead ? '–' : LEVEL[v.work[j]]; b.dataset.l = v.work[j]; b.setAttribute('aria-label', `${v.name}, ${JOB[j]}: ${LEVEL[v.work[j]]}`); };
    b.onclick = () => { v.work[j] = (v.work[j] + 3) % 4; if (v.task?.type === 'gather' && !v.order && !v.carry) v.task = null; show(); }; show(); return b;
  })]));
}

function select(id) {
  selected = id; const box = $('who'); box.hidden = id === null; if (id === null) return;
  if (innerWidth < 1000) closePanels();
  const v = s.people[id];
  const meter = k => { const i = el('i'), o = el('span', { className: 'bar' }, i), n = el('span'); i.dataset.k = n.dataset.n = k; o.style.setProperty('--k', `var(--${k})`); return el('div', {}, el('dt', {}, NEEDS[k] || 'Health', n), el('dd', {}, o)); };
  const act = (text, order) => el('button', { textContent: text, onclick: () => { giveOrder(s, w, v, order); if (!speed && started) toast('Order given. The game is paused.'); } });
  const list = el('ul', {}, ...v.traits.map(t => el('li', {}, el('b', { textContent: TRAITS[t][0] }), el('span', { textContent: ' – ' + TRAITS[t][1] }))));
  box.replaceChildren(
    el('header', {}, el('h2', { textContent: v.name }), el('span', { textContent: `${v.past}. Gathering ${v.skills.gathering}, building ${v.skills.building}, cooking ${v.skills.cooking}` })),
    list, el('dl', {}, ...['health', ...Object.keys(NEEDS)].map(meter)));
  if (!v.dead) box.append(
    el('div', { className: 'do' }, act('Eat', { type: 'eat' }), act('Drink', { type: 'drink' }), act('Sleep', { type: 'sleep' }), act('Feed fire', { type: 'fire' }),
      el('button', { className: 'stop', id: 'stop', textContent: 'Cancel order', onclick: () => cancelOrder(v) })),
    el('p', { className: 'hint', textContent: `Tap a tree, bush, palm, rock pool, the pond or the ground to send ${v.name} there.` }));
}

function toast(text, tone = '') {
  const p = el('p', { textContent: text, className: tone }); $('news').append(p);
  while ($('news').children.length > 3) $('news').firstChild.remove();
  setTimeout(() => p.remove(), 4500);
}

let deadCount = 0;
function refresh() {
  $('day').textContent = 'Day ' + dayOf(s); $('clock').textContent = clock(s); $('sun').firstChild.style.left = (s.t % DAY) / DAY * 100 + '%';
  for (const k of ['wood', 'food', 'water']) { const d = $('s-' + k); d.querySelector('b').textContent = s.stock[k]; d.classList.toggle('low', s.stock[k] < 3); }
  $('s-fire').querySelector('b').textContent = s.fire > 0 ? Math.round(s.fire / RULES.fireNight * 100) + '%' : 'Out'; $('s-fire').classList.toggle('low', isDark(s) && s.fire < 4);
  for (const v of s.people) {
    const b = $('c' + v.id); b.setAttribute('aria-pressed', v.id === selected); b.classList.toggle('gone', !!v.dead);
    b.querySelector('small').textContent = (v.order ? 'Order: ' : '') + describe(s, v);
    b.querySelectorAll('[data-k]').forEach(i => i.style.width = (v.dead ? 0 : v[i.dataset.k]) + '%');
  }
  if (selected !== null) {
    const v = s.people[selected]; if (v.dead && $('stop')) select(selected);
    $('who').querySelectorAll('[data-k]').forEach(i => i.style.width = v[i.dataset.k] + '%'); $('who').querySelectorAll('[data-n]').forEach(i => i.textContent = Math.round(v[i.dataset.n]));
    if ($('stop')) $('stop').hidden = !v.order;
  }
  const fresh = s.log.filter(l => l.id > logSeen);
  for (const l of fresh) {
    $('lines').prepend(el('li', {}, el('time', { textContent: `Day ${dayOf({ t: l.t })}, ${clock({ t: l.t })}` }), el('span', { textContent: l.text, className: l.tone })));
    if (started && fresh.length < 8) toast(l.text, l.tone); logSeen = l.id;
  }
  while ($('lines').children.length > 120) $('lines').lastChild.remove();
  const dead = s.people.filter(v => v.dead).length; if (dead !== deadCount) { deadCount = dead; grid(); }
  document.querySelectorAll('[data-speed]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.speed === speed));
  if (s.over && started) ending(false);
  else if (started && !milestone && s.t >= DAY * 10) { milestone = true; ending(true); }
}

function setSpeed(n) { if (!started || s.over) return; if (n) lastSpeed = n; speed = n; refresh(); }

// ---------------------------------------------------------------- start and end

function cover(...kids) { $('card').replaceChildren(...kids); $('cover').hidden = false; }
const go = (text, fn, cls = '') => el('button', { textContent: text, onclick: fn, className: cls });

function begin(game) {
  ({ s, w } = game); selected = null; $('who').hidden = true; deadCount = 0; milestone = s.t > DAY * 10;
  view.setGame(s, w); build(); view.resize(); view.setHeight(innerWidth < 700 ? 17 : 19); view.center(w.camp.x, w.camp.y, innerHeight * .04); refresh();
}
function intro() {
  started = false; speed = 0;
  cover(el('h1', { textContent: 'Island survivors' }), el('p', { textContent: 'Three strangers wash up with a little food and water. They look after themselves, but not wisely. Set their work, step in when it matters, and keep them alive for 10 days.' }),
    el('div', { className: 'trio' }, ...s.people.map(v => { const d = el('div', {}, el('h3', { textContent: v.name }), el('p', { textContent: v.past }), el('p', { textContent: v.traits.map(t => TRAITS[t][0]).join(', ') })); d.style.setProperty('--c', SHIRT[v.id % 6]); return d; })),
    el('div', { className: 'do' }, go('Start', play, 'go'), go('Different people', () => { begin(newGame()); intro(); })));
}
function play() { $('cover').hidden = true; started = true; setSpeed(lastSpeed); }
function ending(won) {
  speed = 0; started = false;
  const left = alive(s), deaths = s.people.filter(v => v.dead).map(v => `${v.name} died of ${v.dead.cause} on day ${dayOf({ t: v.dead.t })}.`).join(' ');
  cover(el('h1', { textContent: won ? 'Ten days survived' : `Everyone is gone` }),
    el('p', { textContent: won ? `${left.map(v => v.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} made it to day ${dayOf(s)}. ${deaths}` : `The camp lasted ${(s.t / DAY).toFixed(1)} days. ${deaths}` }),
    el('div', { className: 'do' }, won ? go('Keep going', play, 'go') : '', go('New island', () => { begin(newGame()); intro(); }, won ? '' : 'go')));
}

// ---------------------------------------------------------------- mouse, touch, keys

const WHAT = { tree: ['Tree', 'wood', 'Chop wood'], bush: ['Berry bush', 'food', 'Pick berries'], palm: ['Coconut palm', 'food', 'Collect coconuts'], pool: ['Rock pool', 'food', 'Gather shellfish'] };
function meaning(hit) {
  if (!hit) return null; const v = selected === null ? null : s.people[selected], can = v && !v.dead;
  if (hit.type === 'person') return { text: s.people[hit.id].name };
  if (hit.type === 'node') { const n = s.nodes[hit.id], [name, kind, verb] = WHAT[n.kind]; return n.amt < 1 ? { text: `${name}: nothing left for now` } : { text: can ? `${verb} (${v.name})` : `${name}: ${n.amt} ${kind}`, order: { type: 'gather', node: n.id }, at: n }; }
  if (hit.type === 'pond') return { text: can ? `Fetch water (${v.name})` : 'Pond: fresh water', order: { type: 'water' }, at: w.pond };
  if (hit.type === 'fire') return { text: can ? `Feed the fire (${v.name})` : s.fire > 0 ? 'Campfire: burning' : 'Campfire: out', order: { type: 'fire' }, at: w.camp };
  if (hit.type === 'store') return { text: `Storage: ${s.stock.wood} wood, ${s.stock.food} food, ${s.stock.water} water` };
  return can ? { text: null, order: { type: 'goto', x: hit.x, y: hit.y }, at: hit } : null;
}
function tap(x, y, reach) {
  if (!started) return; const hit = view.pick(x, y, reach), m = meaning(hit);
  if (hit?.type === 'person') return select(hit.id === selected ? null : hit.id);
  if (!m) return; const v = selected === null ? null : s.people[selected];
  if (m.order && v && !v.dead) { giveOrder(s, w, v, m.order); view.flash(m.at.x, m.at.y); refresh(); }
  else if (m.text) toast(m.text + (m.order && !v ? '. Choose a survivor first to send them.' : ''));
}
const down = new Map(); let moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); if (!down.size) moved = 0; down.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; $('tip').hidden = true; });
canvas.addEventListener('pointermove', e => {
  const p = down.get(e.pointerId);
  if (!p) {
    if (e.pointerType !== 'mouse' || !started) return;
    const m = meaning(view.pick(e.clientX, e.clientY, 14)), t = $('tip'); canvas.classList.toggle('over', !!m?.text); t.hidden = !m?.text;
    if (m?.text) { t.textContent = m.text; t.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8)}px,${e.clientY + 16}px)`; } return;
  }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); down.set(e.pointerId, [e.clientX, e.clientY]);
  if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.zoom(pinch / d); pinch = d; moved = 99; view.pan(dx / 2, dy / 2); }
  else if (moved > 7) view.pan(dx, dy);
});
const lift = e => { if (down.delete(e.pointerId) && !down.size && moved <= 7 && e.type === 'pointerup') tap(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 28); pinch = 0; };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); view.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .003)); }, { passive: false });
const keys = new Set();
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space' && started) { e.preventDefault(); if (!e.repeat) setSpeed(speed ? 0 : lastSpeed); }
  else if (['1', '2', '3'].includes(e.key)) setSpeed([1, 2, 4][e.key - 1]);
  else if (e.key === 'Escape') select(null); else keys.add(e.key.toLowerCase());
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
document.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { setSpeed(+b.dataset.speed); b.blur(); });
for (const [b, p, o] of [['bWork', 'work', 'log'], ['bLog', 'log', 'work']]) $(b).onclick = () => {
  const show = $(p).hidden; if (show && innerWidth < 1000) select(null); $(p).hidden = !show; $(o).hidden = true; $(b).setAttribute('aria-expanded', show); $(b === 'bWork' ? 'bLog' : 'bWork').setAttribute('aria-expanded', false); $('news').hidden = show && innerWidth < 1000;
};
function closePanels() { for (const [b, p] of [['bWork', 'work'], ['bLog', 'log']]) { $(p).hidden = true; $(b).setAttribute('aria-expanded', false); } $('news').hidden = false; }
addEventListener('resize', () => view.resize());
const topBar = new ResizeObserver(() => document.body.style.setProperty('--top', $('top').getBoundingClientRect().bottom + 'px')); topBar.observe($('top'));

// ---------------------------------------------------------------- the loop

let before = performance.now(), ui = 0;
function advance(real) { let left = real * speed; while (left > 1e-6 && !s.over) { const d = Math.min(.1, left); step(s, w, d); left -= d; } }
function frame(now) {
  const dt = Math.min(.1, (now - before) / 1000); before = now;
  const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0), mx = k('a', 'arrowleft') - k('d', 'arrowright'), my = k('w', 'arrowup') - k('s', 'arrowdown');
  if (mx || my) view.pan(mx * dt * 700, my * dt * 700);
  advance(dt); if ((ui += dt) > .15) { ui = 0; refresh(); }
  draw(dt, now / 1000); requestAnimationFrame(frame);
}
function draw(dt, now) {
  view.render(dt, speed, selected, now);
  s.people.forEach((v, i) => {
    const e = $('labels').children[i], [x, y] = view.project(v.x, v.y, v.task?.down ? .7 : 1.45);
    e.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; const t = v.dead ? '' : describe(s, v); if (e.lastChild.textContent !== t) e.lastChild.textContent = t;
  });
}

// A new version of the page reloads it; this carries the running game over.
function boot(d) {
  if (d?.s?.v === 1) { begin(restore(d.s)); lastSpeed = d.speed || 1; if (d.started) { $('cover').hidden = true; started = true; speed = 0; toast('Game restored and paused.'); refresh(); } else intro(); }
  else { begin(newGame()); intro(); }
  requestAnimationFrame(t => { before = t; frame(t); });
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ s, started, speed: lastSpeed }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
window.game = { get s() { return s; }, get w() { return w; }, view, skip: t => { for (let i = 0; i < t * 10; i++) step(s, w, .1); refresh(); }, load: seed => { begin(newGame(seed)); intro(); } };   // for testing in the browser console
