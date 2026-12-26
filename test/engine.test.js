import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, actor, advance, chance, oddsOf, dareChance, ranking, score, titleOf, issued, playerOf, shipOf, RuleError } from '../js/engine.js';
import { decide, advise } from '../js/bot.js';
import { MODES, GOODS, SUPPLY, PRICE, GOAL, BAR, SHIPS } from '../js/data.js';
import { eventsMs } from '../js/timing.js';
import { describe } from '../js/log.js';

const div = (s, id) => { const g = shipOf(s, 'steamer').good; return playerOf(s, id).shares[g] * GOODS[g].div; };
function seeded(n) { return () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; }; }
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `玩家${i}`, color: '#000', token: 'mango' }));
const game = (n = 3, seed = 1, settings = MODES.classic.settings) => newGame({ players: players(n), settings }, seeded(seed));
function toAct(s, weather = 'harvest') {
  s.settings = { ...s.settings, pirates: false };
  s.forecasts[0] = weather;
  while (s.phase === 'bid') act(s, actor(s), s.bid.by ? { type: 'pass' } : { type: 'bid', amount: 1 });
  act(s, actor(s), { type: 'weather', weather });
  return s;
}
/** 其他人都打零工，直到輪到擲骰 */
const idle = (s, rng) => { const all = []; const t = s.tide; const r = s.round; while (!s.over && s.phase !== 'bid' && s.tide === t && s.round === r) all.push(...act(s, actor(s), s.phase === 'helm' ? { type: 'keep' } : s.phase === 'night' ? { type: 'anchor' } : s.phase === 'raid' ? { type: 'toll' } : { type: 'odd' }, rng)); return all; };

test('電腦能把各種人數的整局玩完，帳目合理', () => {
  for (const n of [2, 3, 4, 5, 6]) for (let seed = 1; seed <= 4; seed++) {
    const rng = seeded(seed * 97 + n);
    const s = newGame({ players: players(n), settings: seed % 2 ? MODES.quick.settings : MODES.classic.settings }, rng);
    let steps = 0;
    while (!s.over) {
      const id = actor(s);
      const ev = act(s, id, decide(s, id, rng), rng);
      assert.ok(eventsMs(ev) >= 0);
      ev.forEach((e) => { const line = describe(e, (x) => playerOf(s, x).name); assert.ok(line === null || !/undefined|NaN/.test(line), line); });
      for (const p of s.players) { assert.ok(p.cash >= 0 && Number.isInteger(p.cash)); assert.ok(Object.values(p.shares).every((v) => v >= 0)); }
      for (const g of Object.keys(GOODS)) { assert.ok(issued(s, g) <= SUPPLY); assert.ok(s.prices[g] >= PRICE.min && s.prices[g] <= PRICE.max); }
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
      assert.ok(++steps < 1500);
    }
    assert.ok(s.over.winners.includes(ranking(s)[0].id));
    s.players.forEach((p) => { assert.ok(titleOf(s, p.id)); const r = score(s, p.id); assert.equal(r.total, r.cash + r.goods + r.bonus + r.estate - r.debt); });
  }
});

test('喊價一輪，現任旗手最後，得標者付錢並先行動', () => {
  const s = game();
  assert.equal(actor(s), 'p1');
  act(s, 'p1', { type: 'bid', amount: 2 });
  assert.throws(() => act(s, 'p2', { type: 'bid', amount: 2 }), RuleError);
  act(s, 'p2', { type: 'pass' });
  act(s, 'p0', { type: 'bid', amount: 3 });
  assert.equal(s.phase, 'weather');
  assert.equal(playerOf(s, 'p0').cash, 21);
  assert.throws(() => act(s, 'p0', { type: 'weather', weather: 'nope' }), RuleError);
  act(s, 'p0', { type: 'weather', weather: s.forecasts[1] });
  assert.equal(actor(s), 'p0');
});

test('都不喊價時由天候隨機決定', () => {
  const s = game();
  ['p1', 'p2', 'p0'].forEach((id) => act(s, id, { type: 'pass' }));
  assert.equal(s.phase, 'act');
  assert.ok(s.weather);
});

test('沙洲、天氣與船的速度', () => {
  assert.equal(advance('harvest', 'steamer', 7, 4), 10);
  assert.equal(advance('harvest', 'casco', 7, 4), 11);
  assert.equal(advance('hightide', 'steamer', 7, 4), 11);
  assert.equal(advance('harvest', 'steamer', 5, 4), 8);
  assert.equal(advance('amihan', 'paraw', 2, 4), 7);
  assert.equal(advance('amihan', 'steamer', 2, 4), 6);
  assert.equal(advance('habagat', 'paraw', 0, 1), 0);
  assert.equal(advance('habagat', 'paraw', BAR, 1), BAR + 3);
  assert.equal(advance('lantern', 'paraw', 2, 1), 5);
});

test('舵手可以重擲一次，進港後照職務和名次領錢', () => {
  const s = toAct(game());
  const a = actor(s);
  act(s, a, { type: 'seat', ship: 'steamer', role: 'helm' });
  const b = actor(s);
  act(s, b, { type: 'seat', ship: 'steamer', role: 'porter' });
  shipOf(s, 'steamer').pos = 13;
  const good = shipOf(s, 'steamer').good;
  s.players.forEach((p) => { p.shares[good] = 0; });
  const [cash, had] = [playerOf(s, a).cash, playerOf(s, b).shares[good]];
  act(s, actor(s), { type: 'odd' }, () => 0);
  assert.equal(s.phase, 'helm');
  assert.equal(actor(s), a);
  const ev = act(s, a, { type: 'reroll' }, () => 0.99);
  assert.equal(shipOf(s, 'steamer').rank, 0);
  assert.equal(playerOf(s, a).cash, cash + 16);
  assert.equal(playerOf(s, b).shares[good], had + 1);
  assert.ok(ev.some((e) => e.t === 'reroll' && e.n === 5));
});

test('颱風只在第二次漲潮後吹退海灣裡的船', () => {
  const s = toAct(game(), 'bagyo');
  s.ships.forEach((x) => { x.pos = 0; });
  assert.ok(!idle(s, () => 0).some((e) => e.t === 'storm'));
  s.ships.forEach((x) => { x.pos = 2; });
  shipOf(s, 'casco').pos = 9;
  assert.ok(idle(s, () => 0).some((e) => e.t === 'storm'));
  assert.equal(shipOf(s, 'casco').pos, 12);
  assert.equal(shipOf(s, 'steamer').pos, 2);
});

test('岸上工作的收入', () => {
  const s = toAct(game(3));
  const [a, b, c] = s.queue;
  act(s, a, { type: 'post', post: 'cavite' });
  assert.throws(() => act(s, b, { type: 'post', post: 'cavite' }), RuleError);
  act(s, b, { type: 'post', post: 'corregidor' });
  s.ships.forEach((x) => { x.pos = 0; });
  let ev = act(s, c, { type: 'post', post: 'quiapo', ship: 'paraw' }, () => 0);
  assert.equal(ev.find((e) => e.why === 'corregidor').amount, 8);
  idle(s, () => 0);
  s.ships.forEach((x) => { x.pos = 0; });
  shipOf(s, 'paraw').pos = GOAL - 1;
  ev = idle(s, () => 0);
  assert.equal(ev.find((e) => e.why === 'quiapo').amount, 11);
  assert.equal(ev.find((e) => e.why === 'cavite').amount, 15);
  assert.equal(s.round, 2);
});

test('點心：炒麵免費、豆花多做一件事、薑茶加速，吃過要去市集補', () => {
  const s = toAct(game(2));
  const id = actor(s);
  const p = playerOf(s, id);
  const cash = p.cash;
  act(s, id, { type: 'food', food: 'pancit' });
  assert.throws(() => act(s, id, { type: 'food', food: 'taho' }), RuleError);
  act(s, id, { type: 'seat', ship: 'casco', role: 'helm' });
  assert.equal(p.cash, cash);
  assert.notEqual(actor(s), id);
  const o = actor(s);
  act(s, o, { type: 'food', food: 'taho' });
  act(s, o, { type: 'odd' });
  assert.equal(actor(s), o);
  act(s, o, { type: 'odd' }, () => 0);
  act(s, actor(s), { type: 'keep' });
  assert.equal(actor(s), id);
  act(s, id, { type: 'food', food: 'salabat', ship: 'paraw' });
  assert.equal(shipOf(s, 'paraw').boost, 2);
  act(s, id, { type: 'post', post: 'divisoria', food: 'pancit' });
  assert.deepEqual(p.food.sort(), ['pancit', 'taho']);
});

test('股票買賣與結算', () => {
  const s = toAct(game(2, 3, { ...MODES.quick.settings, rounds: 2 }));
  const id = actor(s);
  const p = playerOf(s, id);
  p.cash = 30;
  const n = p.shares.sugar;
  act(s, id, { type: 'post', post: 'binondo', good: 'sugar' });
  assert.equal(p.cash, 18);
  assert.equal(p.shares.sugar, n + 3);
  assert.throws(() => act(s, actor(s), { type: 'sell', good: '__proto__' }), RuleError);
  s.ships.forEach((x) => { x.pos = 0; });
  const at = { ...s.prices };
  while (s.round === 1) idle(s, () => 0);
  s.ships.forEach(() => {});
  assert.notDeepEqual(s.prices, at);
});

test('進港機率落在合理範圍', () => {
  const s = toAct(game());
  for (const k of Object.keys(SHIPS)) { const c = chance(s, k); assert.ok(c > 0.15 && c < 0.95, `${k} ${c}`); }
});

test('怪動作只會得到規則錯誤', () => {
  const s = toAct(game());
  const id = actor(s);
  for (const a of [null, 1, {}, { type: 'seat', ship: 'constructor', role: 'helm' }, { type: 'post', post: 'toString' }, { type: 'food', food: 'x' }, { type: 'buy' }, { type: 'post', post: 'quiapo' }]) {
    assert.throws(() => act(structuredClone(s), id, a), RuleError);
  }
});

test('合股：倍率下注時鎖定，進港分紅，一人一船一次', () => {
  const s = toAct(game());
  s.goals = [];
  const id = actor(s);
  const mult = oddsOf(s, 'paraw');
  assert.ok(mult >= 1.1 && mult <= 5);
  act(s, id, { type: 'stake', ship: 'paraw', amount: 8 });
  assert.equal(playerOf(s, id).cash, (id === s.first ? 23 : 24) - 8);
  assert.throws(() => act(s, actor(s), { type: 'stake', ship: 'paraw', amount: 7 }), RuleError);
  shipOf(s, 'paraw').pos = GOAL - 1;
  assert.throws(() => act(structuredClone(s), id, { type: 'stake', ship: 'paraw', amount: 4 }), RuleError);
  const ev = idle(s, () => 0);
  assert.equal(ev.find((e) => e.why === 'stake').amount, Math.round(8 * mult));
});

test('產業：買下、擴建、季末收入；借款有利息，計分要扣掉', () => {
  const s = toAct(game(2));
  s.goals = [];
  const id = actor(s);
  const p = playerOf(s, id);
  p.cash = 40;
  act(s, id, { type: 'loan' });
  act(s, id, { type: 'loan' });
  assert.throws(() => act(s, id, { type: 'loan' }), RuleError);
  act(s, id, { type: 'repay' });
  act(s, id, { type: 'venture', venture: 'inn' });
  assert.equal(p.cash, 42);
  assert.throws(() => act(s, actor(s), { type: 'venture', venture: 'inn' }), RuleError);
  act(s, actor(s), { type: 'odd' }, () => 0);
  act(s, id, { type: 'venture', venture: 'inn' });
  assert.equal(p.ventures.inn, 2);
  assert.equal(score(s, id).estate, 9);
  assert.equal(score(s, id).debt, 10);
  const ev = [];
  while (s.round === 1) ev.push(...idle(s, () => 0));
  assert.equal(ev.find((e) => e.why === 'inn').amount, 6);
  assert.equal(ev.find((e) => e.why === 'interest' && e.id === id).amount, 2);
});

test('夜潮：下錨拿小錢，闖過了照樣進港，失敗賠錢又跌價', () => {
  const setup = () => {
    const s = toAct(game(2));
    s.goals = [{ key: 'bold', by: null }];
    const id = actor(s);
    act(s, id, { type: 'seat', ship: 'steamer', role: 'helm' });
    while (s.tide < 3) { s.ships.forEach((x) => { x.pos = 0; }); idle(s, () => 0); }
    s.ships.forEach((x) => { x.pos = 0; });
    shipOf(s, 'steamer').pos = 9;
    while (s.phase !== 'night') act(s, actor(s), s.phase === 'helm' ? { type: 'keep' } : { type: 'odd' }, () => 0);
    return { s, id, cash: playerOf(s, id).cash };
  };
  let { s, id, cash } = setup();
  assert.equal(shipOf(s, 'steamer').pos, 12);
  assert.ok(Math.abs(dareChance(s, 'steamer') - 5 / 6) < 1e-9);
  let ev = act(s, id, { type: 'dare' }, () => 0.99);
  assert.equal(playerOf(s, id).cash, cash + 16 + 8 + div(s, id));
  assert.ok(ev.some((e) => e.t === 'goal'));
  ({ s, id, cash } = setup());
  ev = act(s, id, { type: 'dare' }, () => 0);
  assert.equal(playerOf(s, id).cash, cash - 4);
  const { before, after } = ev.find((e) => e.t === 'prices');
  assert.ok(Object.values(after).some((v, i) => v < Object.values(before)[i]));
  ({ s, id, cash } = setup());
  act(s, id, { type: 'anchor' });
  assert.equal(playerOf(s, id).cash, cash + 3);
});

test('標準玩法沒有合股和產業', () => {
  const s = toAct(game(3, 2, MODES.quick.settings));
  for (const a of [{ type: 'venture', venture: 'inn' }, { type: 'stake', ship: 'paraw', amount: 4 }]) assert.throws(() => act(s, actor(s), a), RuleError);
});

test('海盜：付錢、打贏、打輸，沒有舵手就被趕回去', () => {
  const setup = () => {
    const s = toAct(game(2));
    const id = actor(s);
    act(s, id, { type: 'seat', ship: 'steamer', role: 'helm' });
    s.pirate = 5;
    s.ships.forEach((x) => { x.pos = 0; });
    shipOf(s, 'steamer').pos = 2;
    shipOf(s, 'casco').pos = 2;
    act(s, actor(s), { type: 'odd' }, () => 0);
    act(s, id, { type: 'keep' }, () => 0);
    assert.equal(s.phase, 'raid');
    assert.equal(shipOf(s, 'casco').pos, 4);
    return { s, id, cash: playerOf(s, id).cash };
  };
  let { s, id, cash } = setup();
  act(s, id, { type: 'toll' });
  assert.equal(playerOf(s, id).cash, cash - 2);
  assert.equal(shipOf(s, 'steamer').pos, 5);
  ({ s, id, cash } = setup());
  act(s, id, { type: 'fight' }, () => 0.99);
  assert.equal(playerOf(s, id).cash, cash + 5);
  ({ s, id, cash } = setup());
  act(s, id, { type: 'fight' }, () => 0);
  assert.equal(playerOf(s, id).cash, cash - 2);
  assert.equal(shipOf(s, 'steamer').pos, 2);
  assert.equal(s.tide, 2);
  // 第三次漲潮的海盜最兇
  ({ s, id, cash } = setup());
  s.tide = 3;
  act(s, id, { type: 'fight' }, () => 0.99);
  assert.equal(playerOf(s, id).cash, cash + 11);
});

test('股票：一次最多三張，進港發股息，留下走勢', () => {
  const s = toAct(game(2));
  const id = actor(s);
  const p = playerOf(s, id);
  const g = shipOf(s, 'steamer').good;
  p.cash = 30;
  p.shares[g] = 0;
  assert.throws(() => act(s, id, { type: 'buy', good: g, n: 4 }), RuleError);
  assert.throws(() => act(s, id, { type: 'sell', good: g, n: 1 }), RuleError);
  act(s, id, { type: 'buy', good: g, n: 3 });
  assert.equal(p.cash, 15);
  shipOf(s, 'steamer').pos = 15;
  const ev = act(s, actor(s), { type: 'odd' }, () => 0);
  assert.equal(ev.find((e) => e.why === 'dividend' && e.id === id)?.amount ?? 0, 3 * GOODS[g].div);
  while (s.round === 1) idle(s, () => 0);
  assert.equal(s.history[g].length, 2);
});

test('軍師建議永遠是合法動作', () => {
  const rng = seeded(5);
  const s = newGame({ players: players(3), settings: MODES.classic.settings }, rng);
  for (let k = 0; k < 60 && !s.over; k++) { const id = actor(s); act(s, id, advise(s, id).action, rng); }
});

test('拖船、保險、海盜灣和股票抵押', () => {
  const s = newGame({ players: players(2), settings: MODES.quick.settings }, seeded(4));
  assert.ok(!Object.hasOwn(s.posts, 'corregidor'));
  toAct(s);
  assert.equal(s.pirate, null); // 第一次漲潮沒有海盜
  const id = actor(s);
  const p = playerOf(s, id);
  p.cash = 40;
  assert.throws(() => act(structuredClone(s), id, { type: 'post', post: 'cove' }), RuleError);
  assert.throws(() => act(structuredClone(s), id, { type: 'post', post: 'tug', ship: 'paraw', dir: 5 }), RuleError);
  const t = structuredClone(s);
  act(t, id, { type: 'post', post: 'tug', ship: 'paraw', dir: -1 });
  assert.equal(shipOf(t, 'paraw').boost, -2);
  // 抵押中的股票不能賣
  p.shares = Object.fromEntries(Object.keys(GOODS).map((g) => [g, g === 'silk' ? 1 : 0]));
  act(s, id, { type: 'loan' });
  assert.throws(() => act(s, id, { type: 'loan' }), RuleError);
  assert.throws(() => act(s, id, { type: 'sell', good: 'silk', n: 1 }), RuleError);
  act(s, id, { type: 'repay' });
  // 保險：自己有派人的船沒進港才賠
  act(s, id, { type: 'food', food: 'taho' });
  act(s, id, { type: 'seat', ship: 'paraw', role: 'sailor' });
  act(s, id, { type: 'post', post: 'cover' });
  const ev = [];
  while (s.round === 1) { s.ships.forEach((x) => { if (x.rank === null) x.pos = 0; }); ev.push(...act(s, actor(s), s.phase === 'helm' ? { type: 'keep' } : s.phase === 'raid' ? { type: 'toll' } : { type: 'odd' }, () => 0)); if (ev.length > 400) break; }
  assert.equal(ev.find((e) => e.why === 'cover').amount, 7);
});

test('小船長：選船、擲骰、嚇海盜，每趟大家都有金幣', () => {
  for (const n of [2, 3, 6]) for (let seed = 1; seed <= 5; seed++) {
    const rng = seeded(seed);
    const s = newGame({ players: players(n), settings: MODES.kid.settings }, rng);
    const all = [];
    assert.throws(() => act(s, actor(s), { type: 'roll' }, rng), RuleError);
    assert.throws(() => act(s, actor(s), { type: 'pick', ship: '__proto__' }, rng), RuleError);
    let k = 0;
    while (!s.over) { all.push(...act(s, actor(s), decide(s, actor(s), rng), rng)); assert.ok(++k < 200); }
    assert.ok(all.some((e) => e.t === 'scared'));
    assert.ok(s.players.every((p) => p.cash >= 3));
    assert.ok(s.over.winners.length > 0);
  }
});
