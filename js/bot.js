// 電腦玩家：先把這個航季隨機模擬很多次，再估算每件事的期望收入，挑最划算的。
// 線上玩家斷線或超時時也由它代打。

import { GOODS, ROLES, RANK_BONUS, WEATHER, LOT, SHIPS, GOAL, ODD_PAY, TIDES, STAKES, LOAN, NIGHT, VENTURES } from './data.js';
import { playerOf, shipOf, simulate, seatCost, postCost, postOpen, freeSeat, left, homeGoods, riseOf, fallOf, fightChance, raidStakes, inReach, quiapoPay, advance, chance, oddsOf, dareChance, canVenture, ventureCost } from './engine.js';

import { kidDecide } from './kid.js';

const RUNS = 160;

/** 期望值：每艘船的進港率、各名次機率，以及每種貨預計漲跌 */
export function forecast(s, rng) {
  const rank = Object.fromEntries(s.ships.map((x) => [x.key, [0, 0, 0, 0]]));
  let passes = 0;
  let bay = 0;
  let landed = 0;
  for (let k = 0; k < RUNS; k++) {
    const r = simulate(s, rng);
    for (const [key, n] of Object.entries(r.rank)) if (n !== null) rank[key][n] += 1 / RUNS;
    passes += r.passes / RUNS;
    bay += r.bay / RUNS;
    landed += (r.landed - s.landed) / RUNS;
  }
  const arrive = Object.fromEntries(Object.entries(rank).map(([k, l]) => [k, l.reduce((a, b) => a + b, 0)]));
  const rise = Object.fromEntries(homeGoods(s).map((g) => [g, 1]));
  for (const x of s.ships) rise[x.good] = rank[x.key].reduce((n, q, i) => n + q * (riseOf(s.weather, x.good, i) + GOODS[x.good].div), 0) - (1 - arrive[x.key]) * fallOf(x.good);
  return { rank, arrive, rise, passes, bay, landed };
}

function options(s, me, f) {
  const list = [{ type: 'odd', ev: ODD_PAY }];
  const later = (s.settings.rounds - s.round) * 0.45; // 之後每季貨價平均會再漲一點
  const value = (g) => s.prices[g] + f.rise[g] + later;
  const tip = WEATHER[s.weather].tip ?? 0;
  for (const x of s.ships) {
    if (x.rank !== null) continue;
    for (const role of Object.keys(ROLES)) {
      const cost = seatCost(s, role);
      if (!freeSeat(x, role) || cost > me.cash) continue;
      let get = ROLES[role].pay + tip;
      if (role === 'porter') get += value(x.good);
      const p = f.arrive[x.key];
      const lift = role === 'helm' ? (1 - p) * p * 0.5 : 0;
      list.push({ type: 'seat', ship: x.key, role, ev: (p + lift) * get + f.rank[x.key].reduce((n, q, i) => n + q * RANK_BONUS[i], 0) - cost });
    }
  }
  const late = s.ships.filter((x) => x.rank === null).reduce((n, x) => n + 1 - f.arrive[x.key], 0);
  const post = { corregidor: f.bay * 2, farola: f.passes * 2, cavite: late * 5, aduana: f.landed * 2 };
  for (const [k, get] of Object.entries(post)) if (postOpen(s, k) && postCost(s, k) <= me.cash) list.push({ type: 'post', post: k, ev: get - postCost(s, k) });
  if (s.landed === 0 && postOpen(s, 'quiapo') && postCost(s, 'quiapo') <= me.cash) {
    for (const x of s.ships) list.push({ type: 'post', post: 'quiapo', ship: x.key, ev: f.rank[x.key][0] * quiapoPay(s.tide) - postCost(s, 'quiapo') });
  }
  if (postOpen(s, 'divisoria')) list.push({ type: 'post', post: 'divisoria', ev: me.food.length < 3 ? 2 + Math.min(3, (s.settings.rounds - s.round) * 1.5 + (TIDES - s.tide)) : 4 });
  const afloat = s.ships.filter((x) => x.rank === null);
  const crewOn = (x) => x.seats.filter((q) => q.by === me.id);
  if (postOpen(s, 'cove') && postCost(s, 'cove') <= me.cash) {
    const hit = s.pirate === null ? 0 : afloat.reduce((n, x) => n + SHIPS[x.key].die.filter((r) => inReach(s, advance(s.weather, x.key, x.pos, r, x.boost))).length / 6, 0);
    list.push({ type: 'post', post: 'cove', ev: 4 * (hit + (TIDES - s.tide) * 0.4) - postCost(s, 'cove') });
  }
  if (postOpen(s, 'cover') && postCost(s, 'cover') <= me.cash && !s.posts.cover.some((q) => q.by === me.id)) {
    list.push({ type: 'post', post: 'cover', ev: afloat.filter((x) => crewOn(x).length).reduce((n, x) => n + 7 * (1 - f.arrive[x.key]), 0) - postCost(s, 'cover') });
  }
  if (postOpen(s, 'tug') && postCost(s, 'tug') <= me.cash) {
    for (const x of afloat) {
      const now = chance(s, x.key);
      const worth = crewOn(x).reduce((n, q) => n + ROLES[q.role].pay + 1, 0) + me.shares[x.good] * 4 - s.posts.cavite.filter((q) => q.by === me.id).length * 5;
      for (const dir of [1, -1]) {
        const then = chance({ ...s, ships: [{ ...x, boost: x.boost + 2 * dir }] }, x.key);
        list.push({ type: 'post', post: 'tug', ship: x.key, dir, ev: (then - now) * worth - postCost(s, 'tug') });
      }
    }
  }
  for (const g of Object.keys(GOODS)) {
    const cost = s.prices[g];
    const cheap = Math.max(1, cost - 1);
    const worth = value(g) - cost;
    if (left(s, g) >= LOT && postOpen(s, 'binondo') && me.cash >= cheap * LOT + 4) list.push({ type: 'post', post: 'binondo', good: g, ev: (value(g) - cheap) * LOT * 0.9 });
    for (let n = 1; n <= LOT; n++) if (left(s, g) >= n && me.cash >= cost * n + 5) list.push({ type: 'buy', good: g, n, ev: worth * n * 0.9 });
    const spare = Object.values(me.shares).reduce((n, k) => n + k, 0) - me.loans; // 抵押中的不能賣
    for (let n = 1; n <= Math.min(LOT, me.shares[g], spare); n++) list.push({ type: 'sell', good: g, n, ev: -worth * n + (me.cash < 6 ? 2 : 0) - 0.5 });
  }
  if (s.settings.invest) {
    for (const x of s.ships) {
      const mult = oddsOf(s, x.key);
      if (!mult || x.stakes.some((q) => q.by === me.id)) continue;
      const helm = x.seats[0].by && !x.rerolled ? 0.08 : 0; // 有舵手能重擲，實際機會比表面高
      for (const n of STAKES) if (n <= me.cash * 0.45) list.push({ type: 'stake', ship: x.key, amount: n, ev: Math.min(1, f.arrive[x.key] + helm) * Math.round(n * mult) - n - n * 0.06 });
    }
    const rounds = s.settings.rounds - s.round + 1;
    const income = { inn: 3, rope: 2 * 1.1, toll: 2.8, yard: 3.4, bank: Math.min(4, me.cash / 10), depot: Object.values(me.shares).filter((n) => n >= 3).length * 2 + 0.8 };
    for (const v of Object.keys(VENTURES)) {
      const cost = ventureCost(s, me.id, v);
      if (canVenture(s, me.id, v) && me.cash >= cost + 3) list.push({ type: 'venture', venture: v, ev: income[v] * rounds - cost / 2 - 1 });
    }
  }
  return list;
}

const strip = ({ ev, ...a }) => a;

export function decide(s, id, rng = Math.random) {
  if (s.kid) return kidDecide(s, rng);
  const me = playerOf(s, id);
  if (s.phase === 'bid') {
    // 旗子的好處：先挑位置，還能選天氣
    const worth = Math.min(1 + Math.floor(rng() * 5), Math.floor(me.cash / 4));
    return worth > s.bid.high ? { type: 'bid', amount: s.bid.high + 1 } : { type: 'pass' };
  }
  if (s.phase === 'weather') {
    // 選對自己手上貨單最有利的天氣
    const best = s.forecasts.map((w) => {
      const f = forecast({ ...s, weather: w }, rng);
      return { w, v: Object.keys(GOODS).reduce((n, g) => n + me.shares[g] * f.rise[g], 0) + rng() };
    }).sort((a, b) => b.v - a.v)[0];
    return { type: 'weather', weather: best.w };
  }
  if (s.phase === 'helm') {
    const { ship: key } = s.helm[0];
    const ship = shipOf(s, key);
    const after = (n) => {
      const pos = advance(s.weather, key, ship.pos, n, ship.boost);
      if (pos >= GOAL) return 1;
      if (s.tide === TIDES) return 0;
      return chance({ ...s, tide: s.tide + 1, ships: [{ ...ship, pos, boost: 0 }] }, key);
    };
    const again = SHIPS[key].die.reduce((n, v) => n + after(v) / 6, 0);
    const now = advance(s.weather, key, ship.pos, s.rolls[key], ship.boost);
    if (inReach(s, now)) return { type: 'reroll' };
    const margin = s.tide === TIDES ? 0 : 0.12; // 重擲只有一次，還早就先留著
    return { type: again > after(s.rolls[key]) + margin ? 'reroll' : 'keep' };
  }
  if (s.phase === 'raid') {
    const p = fightChance(s, s.raid[0].ship);
    const { toll, loot, fine } = raidStakes(s);
    return { type: p * loot - (1 - p) * (fine + 5) > -toll + 0.5 ? 'fight' : 'toll' };
  }
  if (s.phase === 'night') {
    const { ship: key } = s.night[0];
    const ship = shipOf(s, key);
    const stake = ship.stakes.find((q) => q.by === id);
    const p = dareChance(s, key);
    const win = ROLES.helm.pay + (RANK_BONUS[s.landed] ?? 0) + me.shares[ship.good] * 3 + (stake ? stake.amount * stake.mult : 0);
    return { type: p * win - (1 - p) * NIGHT.fine > NIGHT.anchor ? 'dare' : 'anchor' };
  }
  if (!me.loans && Object.values(me.shares).some(Boolean) && me.cash < 7 && s.round < s.settings.rounds) return { type: 'loan' };
  if (me.loans && me.cash >= LOAN.cash + 18) return { type: 'repay' };
  const f = forecast(s, rng);
  const list = options(s, me, f).map((o) => ({ ...o, ev: o.ev + rng() * 0.9 })).sort((a, b) => b.ev - a.ev);
  const best = list[0];
  if (!s.ate && me.food.length) {
    const last = s.settings.rounds - s.round <= 1;
    if (me.food.includes('pancit') && best.type === 'seat' && best.role === 'helm' && (last || rng() < 0.35)) return { type: 'food', food: 'pancit' };
    if (me.food.includes('taho') && list[1]?.ev > (last ? 2.5 : 4)) return { type: 'food', food: 'taho' };
    if (me.food.includes('salabat')) {
      const mine = s.ships.find((x) => x.rank === null && x.seats.some((q) => q.by === id && q.role !== 'porter') && f.arrive[x.key] > 0.2 && f.arrive[x.key] < 0.65);
      if (mine && (last || s.tide >= 2)) return { type: 'food', food: 'salabat', ship: mine.key };
    }
  }
  return strip(best);
}

/** 給玩家的建議：回傳動作、理由需要的數字，不會改變局面 */
export function advise(s, id) {
  const a = decide(s, id);
  const o = s.phase === 'act' ? options(s, playerOf(s, id), forecast(s, Math.random)).find((x) => Object.keys(a).every((k) => x[k] === a[k])) : null;
  return { action: a, ev: o ? o.ev : null };
}
