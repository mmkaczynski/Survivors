// Plays many 10-day games with nobody giving orders and reports how they went.
// Run: node tests/balance.mjs [games] [food|wood]
import { newGame, step, alive, DAY, RULES } from '../src/sim.js';
const games = +process.argv[2] || 150, left = [0, 0, 0, 0], causes = {}, first = [], doing = {}, byTrait = {};
// Optional second argument: food | wood, to put that job first for everyone.
const plan = { food: { water: 2, food: 3, wood: 1, fire: 3 }, wood: { water: 2, food: 1, wood: 3, fire: 3 } }[process.argv[3]];
let food = 0, bad = 0;
for (let g = 0; g < games; g++) {
  const { s, w } = newGame(1000 + g * 77);
  if (plan) for (const v of s.people) v.work = plan;
  while (s.t < DAY * 10 && !s.over) {
    step(s, w, .1);
    for (const v of s.people) if (!v.dead) { const k = v.task?.type || 'none'; doing[k] = (doing[k] || 0) + 1; if (!isFinite(v.x + v.food)) bad++; }
  }
  left[alive(s).length]++; food += s.stock.food;
  for (const v of s.people) {
    if (v.dead) { causes[v.dead.cause] = (causes[v.dead.cause] || 0) + 1; first.push(v.dead.t / DAY); }
    for (const t of v.traits) { const b = byTrait[t] ||= [0, 0]; b[0]++; if (v.dead) b[1]++; }
  }
}
const total = Object.values(doing).reduce((a, b) => a + b, 0);
console.log('survivors left after 10 days [0,1,2,3]:', left.map(x => Math.round(x / games * 100) + '%').join(' '));
console.log('causes', causes, 'earliest death day', Math.min(...first).toFixed(1), 'food in store', (food / games).toFixed(1), 'broken values', bad);
console.log('time', Object.entries(doing).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${(n / total * 100).toFixed(0)}%`).join(', '));
console.log('deaths by trait', Object.entries(byTrait).map(([k, [n, d]]) => `${k} ${(d / n * 100).toFixed(0)}%`).join(', '));
