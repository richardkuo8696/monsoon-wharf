// 規則引擎：純資料，不碰畫面和網路。act() 直接修改傳入的 state，並回傳發生的事件。

import {
  GOAL, BAR, TIDES, PRICE, SUPPLY, RISE, ODD_PAY, MAJORITY, GOODS, SHIPS, SHIP_KEYS, ROLES, RANK_BONUS, WEATHER, POSTS, FOODS,
  STAKES, LOAN, NIGHT, VENTURES, VENTURE_MAX, GOALS, PIRATE, LOT, EXTRA_POSTS,
} from './data.js';

import { newKidGame, kidAct, kidActor } from './kid.js';

export class RuleError extends Error {}
const need = (ok, msg) => { if (!ok) throw new RuleError(msg); };
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const sum = (l) => l.reduce((a, b) => a + b, 0);

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- 查詢 ---------- */

export const playerOf = (s, id) => s.players.find((p) => p.id === id);
export const shipOf = (s, key) => s.ships.find((x) => x.key === key);
export const phase = (s) => s.phase;
export function actor(s) {
  if (s.kid) return kidActor(s);
  if (s.phase === 'bid') return s.bid.queue[0];
  if (s.phase === 'weather') return s.first;
  if (s.phase === 'act') return s.queue[0];
  if (s.phase === 'helm') return s.helm[0].by;
  if (s.phase === 'raid') return s.raid[0].by;
  if (s.phase === 'night') return s.night[0].by;
  return null;
}
export const issued = (s, good) => sum(s.players.map((p) => p.shares[good]));
export const left = (s, good) => SUPPLY - issued(s, good);
export const homeGoods = (s) => Object.keys(GOODS).filter((g) => !s.ships.some((x) => x.good === g));
/** 越晚上船越貴：每過一次漲潮多 1 */
export const seatCost = (s, role) => (s.free ? 0 : ROLES[role].cost + s.tide - 1);
export const postCost = (s, post) => (s.free ? 0 : POSTS[post].cost);
/** 船長：船上職位最高的人，舵手、水手、挑夫依序。遇到海盜和夜潮時由他決定 */
export const captain = (ship) => ship.seats.find((x) => x.by)?.by ?? null;
/** 海盜守住自己那格和前面一格 */
export const inReach = (s, pos) => s.pirate !== null && pos >= s.pirate && pos < s.pirate + PIRATE.reach;
/** 迎戰海盜的勝率：擲一顆六面骰，加上船員人數要達到 5 */
export const fightChance = (s, key) => Math.min(1, Math.max(0, (7 - PIRATE.need + shipOf(s, key).seats.filter((x) => x.by).length) / 6));
/** 這支股票在船進港或沒進港時會漲跌多少 */
export const riseOf = (weather, good, rank) => Math.max(1, RISE[rank] + GOODS[good].up + (WEATHER[weather]?.rise ?? 0));
export const fallOf = (good, aground) => 2 + GOODS[good].down + (aground ? 1 : 0);
export const freeSeat = (ship, role) => ship.seats.find((x) => x.role === role && !x.by);
export const postOpen = (s, post) => has(s.posts, post) && s.posts[post].length < POSTS[post].slots && s.tide >= (POSTS[post].from ?? 1);
export const quiapoPay = (tide) => POSTS.quiapo.pays[tide - 1];

/** 一艘船擲出 roll 之後會到哪裡。回傳值可以超過 GOAL，用來比誰先到 */
export function advance(weather, key, pos, roll, boost = 0) {
  const w = WEATHER[weather] ?? {};
  const ship = SHIPS[key];
  let n = Math.max(roll, w.floor ?? 0) + boost;
  if (pos < BAR) n += (w.bay?.all ?? 0) + (ship.sail ? w.bay?.sail ?? 0 : 0);
  else n += w.river ?? 0;
  let to = pos + Math.max(0, n);
  if (pos < BAR && to >= BAR && !ship.flat && !w.nobar) to -= 1; // 沙洲
  return to;
}
const blown = (weather, tide, pos) => (WEATHER[weather]?.storm && tide === 2 && pos < BAR ? Math.max(0, pos - WEATHER[weather].storm) : pos);

/** 這艘船準時進港的機率（不計舵手重擲） */
export function chance(s, key) {
  const ship = shipOf(s, key);
  if (ship.rank !== null) return 1;
  let dist = new Map([[ship.pos, 1]]);
  for (let t = s.tide; t <= TIDES; t++) {
    const next = new Map();
    for (const [pos, p] of dist) {
      for (const r of SHIPS[key].die) {
        const raw = pos >= GOAL ? GOAL : Math.min(GOAL, advance(s.weather, key, pos, r, t === s.tide ? ship.boost : 0));
        const to = blown(s.weather, t, raw);
        next.set(to, (next.get(to) ?? 0) + p / 6);
      }
    }
    dist = next;
  }
  return dist.get(GOAL) ?? 0;
}

/** 合股倍率：越難進港賠率越高，下注當下就鎖定。0 代表不收 */
export function oddsOf(s, key) {
  if (shipOf(s, key).rank !== null || !s.weather) return 0;
  const p = chance(s, key);
  return p < 0.04 ? 0 : Math.min(5, Math.max(1.1, Math.round((1.15 / p) * 10) / 10));
}
/** 闖夜潮一次成功的機率 */
export function dareChance(s, key) {
  const ship = shipOf(s, key);
  return SHIPS[key].die.filter((n) => advance(s.weather, key, ship.pos, n) >= GOAL).length / 6;
}
export const ownerOf = (s, v) => s.players.find((p) => p.ventures[v]);
export const ventureCost = (s, id, v) => VENTURES[v].cost + (playerOf(s, id).ventures[v] ? 2 : 0);
export const canVenture = (s, id, v) => {
  const p = playerOf(s, id);
  const o = ownerOf(s, v);
  return o ? o === p && p.ventures[v] < 2 : Object.keys(p.ventures).length < VENTURE_MAX;
};
export const resale = (p) => sum(Object.entries(p.ventures).map(([v, n]) => Math.floor((VENTURES[v].cost * n + (n - 1) * 2) / 2)));

export function majority(s, good) {
  const top = Math.max(...s.players.map((p) => p.shares[good]));
  return top > 0 ? s.players.filter((p) => p.shares[good] === top).map((p) => p.id) : [];
}
export function score(s, id) {
  const p = playerOf(s, id);
  const goods = sum(Object.keys(GOODS).map((g) => p.shares[g] * s.prices[g]));
  const bonus = sum(Object.keys(GOODS).map((g) => {
    const m = majority(s, g);
    return m.includes(id) ? Math.floor(MAJORITY / m.length) : 0;
  }));
  const estate = resale(p);
  const debt = p.loans * LOAN.cash;
  return { id, cash: p.cash, goods, bonus, estate, debt, total: p.cash + goods + bonus + estate - debt };
}
export const ranking = (s) => s.players.map((p) => score(s, p.id)).sort((a, b) => b.total - a.total || b.cash - a.cash);

/* ---------- 開局 ---------- */

export function newGame({ players, settings }, rng = Math.random) {
  if (settings.kid) return newKidGame({ players, settings });
  const goods = Object.keys(GOODS);
  const s = {
    settings, round: 0, tide: 0, phase: 'bid', weather: null, forecasts: [], ships: [], posts: {}, queue: [], helm: [], bid: null,
    first: players[0].id, free: false, extra: false, ate: false, landed: 0, rolls: {}, night: [], raid: [], pirate: null, over: null,
    goals: settings.invest ? shuffle(Object.keys(GOALS), rng).slice(0, 4).map((key) => ({ key, by: null })) : [],
    prices: Object.fromEntries(goods.map((g) => [g, PRICE.start])),
    history: Object.fromEntries(goods.map((g) => [g, [PRICE.start]])),
    players: players.map(({ id, name, color, token }) => ({ id, name, color, token, cash: settings.startCash, shares: Object.fromEntries(goods.map((g) => [g, 0])), food: Object.keys(FOODS), ventures: {}, loans: 0, crewed: [], stats: { crew: 0, stake: 0, venture: 0, post: 0, dare: 0, goal: 0, best: 0, bold: 0, guess: 0, won: 0, dividend: 0 } })),
  };
  // 每人兩張不同的股票，盡量平均分散
  const deck = [...shuffle(goods, rng), ...shuffle(goods, rng), ...shuffle(goods, rng)];
  for (const p of s.players) {
    for (let k = 0; k < 2; k++) {
      const at = deck.findIndex((g) => !p.shares[g]);
      p.shares[deck.splice(at, 1)[0]]++;
    }
  }
  startRound(s, rng);
  return s;
}

const around = (s, from) => {
  const ids = s.players.map((p) => p.id);
  const i = ids.indexOf(from);
  return [...ids.slice(i), ...ids.slice(0, i)];
};

/** 海盜一潮比一潮兇：保護費、戰利品和罰金都會變大 */
export function raidStakes(s) {
  const k = Math.min(TIDES, Math.max(1, s.tide)) - 1;
  return { toll: PIRATE.toll[k], loot: PIRATE.loot[k], fine: PIRATE.fine[k] };
}

function startRound(s, rng) {
  s.round++;
  s.tide = 0;
  s.landed = 0;
  s.weather = null;
  s.rolls = {};
  s.night = [];
  s.raid = [];
  s.pirate = null;
  s.players.forEach((p) => { p.crewed = []; });
  const cargo = shuffle(Object.keys(GOODS), rng);
  const sailors = s.players.length >= 5 ? 2 : 1;
  s.ships = SHIP_KEYS.map((key, i) => ({
    key, good: cargo[i], pos: SHIPS[key].start, rank: null, stakes: [], aground: false, boost: 0, rerolled: false,
    seats: [{ role: 'helm', by: null }, ...Array.from({ length: sailors }, () => ({ role: 'sailor', by: null })), { role: 'porter', by: null }],
  }));
  s.posts = Object.fromEntries(Object.keys(POSTS).filter((k) => s.settings.invest || !EXTRA_POSTS.includes(k)).map((k) => [k, []]));
  s.forecasts = shuffle(Object.keys(WEATHER), rng).slice(0, 3);
  s.phase = 'bid';
  const [last, ...rest] = around(s, s.first);
  s.bid = { high: 0, by: null, queue: [...rest, last] }; // 現任旗手最後喊價
}

/* ---------- 動作 ---------- */

export function act(s, id, a, rng = Math.random) {
  if (s.kid) return kidAct(s, id, a, rng, (msg) => need(false, msg));
  const ev = step(s, id, a, rng);
  // 達成商會委託就立刻領獎金，插在換人之前
  const extra = [];
  const order = [id, ...s.players.map((p) => p.id).filter((x) => x !== id)];
  for (const g of s.goals) {
    if (g.by || s.over) continue;
    const who = order.find((x) => GOAL_TESTS[g.key](s, playerOf(s, x)));
    if (!who) continue;
    g.by = who;
    const p = playerOf(s, who);
    p.cash += GOALS[g.key].reward;
    p.stats.goal += GOALS[g.key].reward;
    extra.push({ t: 'goal', id: who, goal: g.key, amount: GOALS[g.key].reward });
  }
  const last = ev.at(-1)?.t === 'turn' ? ev.length - 1 : ev.length;
  ev.splice(last, 0, ...extra);
  if (s.phase === 'over' && !s.over) { finish(s, ev); }
  return ev;
}

const GOAL_TESTS = {
  collector: (s, p) => Object.values(p.shares).every((n) => n > 0),
  monopoly: (s, p) => Object.values(p.shares).some((n) => n >= 5),
  landlord: (s, p) => Object.keys(p.ventures).length >= 2,
  fleet: (s, p) => p.crewed.length >= 3,
  bold: (s, p) => p.stats.bold > 0,
  longshot: (s, p) => p.stats.best >= 2,
  rich: (s, p) => p.cash >= 60 && !p.loans,
  brave: (s, p) => p.stats.won > 0,
  dividend: (s, p) => p.stats.dividend >= 12,
  insider: (s, p) => p.stats.guess > 0,
};

/** 領錢：加到玩家身上、記進統計，並留下事件 */
const STAT = { dividend: 'dividend', loot: 'dare', crew: 'crew', stake: 'stake', anchor: 'dare', inn: 'venture', rope: 'venture', toll: 'venture', yard: 'venture', bank: 'venture', depot: 'venture' };
const gainer = (s, ev) => (id, amount, why, extra) => {
  if (!amount) return;
  const p = playerOf(s, id);
  p.cash += amount;
  p.stats[STAT[why] ?? 'post'] += amount;
  ev.push({ t: 'gain', id, amount, why, ...extra });
};
/** 產業收入：等級 × 每單位金額 × 次數 */
function earn(s, v, times, gain) {
  const o = ownerOf(s, v);
  if (o) gain(o.id, o.ventures[v] * times, v);
}

function step(s, id, a, rng) {
  need(a && typeof a === 'object', '看不懂的動作');
  need(!s.over && actor(s) === id, '還沒輪到你');
  const ev = [];
  const p = playerOf(s, id);
  const pay = (n) => { need(p.cash >= n, '錢不夠'); p.cash -= n; };

  if (s.phase === 'bid') {
    if (a.type === 'bid') {
      need(Number.isInteger(a.amount) && a.amount > s.bid.high, `至少要喊 ${s.bid.high + 1}`);
      need(p.cash >= a.amount, '錢不夠');
      Object.assign(s.bid, { high: a.amount, by: id });
      ev.push({ t: 'bid', id, amount: a.amount });
    } else {
      need(a.type === 'pass', '現在要喊價或放棄');
      ev.push({ t: 'pass', id });
    }
    s.bid.queue.shift();
    if (!s.bid.queue.length) {
      if (s.bid.by) {
        s.first = s.bid.by;
        playerOf(s, s.first).cash -= s.bid.high;
        s.phase = 'weather';
        ev.push({ t: 'flag', id: s.first, amount: s.bid.high });
      } else setWeather(s, s.forecasts[Math.floor(rng() * 3)], ev, null, rng);
    }
    turn(s, ev);
    return ev;
  }

  if (s.phase === 'weather') {
    need(a.type === 'weather' && s.forecasts.includes(a.weather), '請從三張天氣裡選一張');
    setWeather(s, a.weather, ev, id, rng);
    turn(s, ev);
    return ev;
  }

  if (s.phase === 'helm') {
    const { ship: key } = s.helm.shift();
    const ship = shipOf(s, key);
    if (a.type === 'reroll') {
      ship.rerolled = true;
      const from = s.rolls[key];
      s.rolls[key] = roll(key, rng);
      ev.push({ t: 'reroll', id, ship: key, from, n: s.rolls[key] });
    } else {
      need(a.type === 'keep', '要重擲還是照走？');
      ev.push({ t: 'keep', id, ship: key });
    }
    if (!s.helm.length) sail(s, ev, rng);
    turn(s, ev);
    return ev;
  }

  if (s.phase === 'raid') {
    const { ship: key } = s.raid[0];
    const ship = shipOf(s, key);
    const gain = gainer(s, ev);
    need(a.type === 'toll' || a.type === 'fight', '付保護費還是迎戰？');
    if (a.type === 'toll') {
      pay(Math.min(p.cash, raidStakes(s).toll));
      s.raid.shift();
      ev.push({ t: 'toll', id, ship: key, amount: raidStakes(s).toll });
    } else {
      s.raid.shift();
      const n = 1 + Math.floor(rng() * 6);
      const crew = ship.seats.filter((x) => x.by);
      const ok = n + crew.length >= PIRATE.need;
      ev.push({ t: 'fight', id, ship: key, n, crew: crew.length, ok });
      if (ok) {
        gain(id, raidStakes(s).loot, 'loot', { ship: key });
        crew.slice(1).forEach((x) => gain(x.by, PIRATE.share, 'loot', { ship: key }));
        p.stats.won++;
        s.pirate = null;
        s.raid = []; // 海盜被打跑，其他船也得救
      } else {
        const fine = Math.min(p.cash, raidStakes(s).fine);
        const from = ship.pos;
        p.cash -= fine;
        ship.pos = Math.max(0, from - PIRATE.push);
        if (fine) ev.push({ t: 'lose', id, amount: fine, why: 'pirate', ship: key });
        ev.push({ t: 'move', back: true, moves: [{ ship: key, from, to: ship.pos }] });
      }
    }
    if (!s.raid.length) dusk(s, ev, rng);
    turn(s, ev);
    return ev;
  }

  if (s.phase === 'night') {
    const { ship: key } = s.night[0];
    const ship = shipOf(s, key);
    const gain = gainer(s, ev);
    need(a.type === 'dare' || a.type === 'anchor', '要闖夜潮還是下錨？');
    s.night.shift();
    if (a.type === 'dare') {
      const n = roll(key, rng);
      const from = ship.pos;
      ship.pos = Math.min(GOAL, advance(s.weather, key, from, n));
      const ok = ship.pos >= GOAL;
      ev.push({ t: 'dare', id, ship: key, n, ok }, { t: 'move', moves: [{ ship: key, from, to: ship.pos }] });
      if (ok) { p.stats.bold++; land(s, ship, ev, gain); } else {
        ship.aground = true;
        const fine = Math.min(p.cash, NIGHT.fine);
        p.cash -= fine;
        p.stats.dare -= fine;
        ev.push({ t: 'lose', id, amount: fine, why: 'aground', ship: key });
      }
    } else gain(id, NIGHT.anchor, 'anchor', { ship: key });
    if (!s.night.length) settle(s, ev, rng, gain);
    turn(s, ev);
    return ev;
  }

  switch (a.type) {
    case 'loan':
      need(p.loans < LOAN.max, `最多借 ${LOAN.max} 筆`);
      need(sum(Object.values(p.shares)) > p.loans, '要有股票才能抵押');
      p.loans++;
      p.cash += LOAN.cash;
      ev.push({ t: 'loan', id, amount: LOAN.cash });
      return ev; // 借錢和還錢都不算一件事
    case 'repay':
      need(p.loans > 0, '你沒有借款');
      pay(LOAN.cash);
      p.loans--;
      ev.push({ t: 'repay', id, amount: LOAN.cash });
      return ev;
    case 'stake': {
      need(s.settings.invest && has(SHIPS, a.ship) && STAKES.includes(a.amount), '請選一艘船和金額');
      const mult = oddsOf(s, a.ship);
      need(mult > 0, '這艘船現在不收股金');
      need(!shipOf(s, a.ship).stakes.some((x) => x.by === id), '你已經投資這艘船了');
      pay(a.amount);
      shipOf(s, a.ship).stakes.push({ by: id, amount: a.amount, mult });
      p.stats.stake -= a.amount;
      ev.push({ t: 'stake', id, ship: a.ship, amount: a.amount, mult });
      break;
    }
    case 'venture': {
      need(s.settings.invest && has(VENTURES, a.venture), '沒有這間產業');
      need(canVenture(s, id, a.venture), `買不了：可能已經有主人、擴建到頂，或你已有 ${VENTURE_MAX} 間`);
      const cost = ventureCost(s, id, a.venture);
      pay(cost);
      p.ventures[a.venture] = (p.ventures[a.venture] ?? 0) + 1;
      ev.push({ t: 'venture', id, venture: a.venture, level: p.ventures[a.venture], cost });
      break;
    }
    case 'food': {
      need(has(FOODS, a.food) && p.food.includes(a.food), '這份點心已經吃掉了');
      need(!s.ate, '一回合只能吃一份點心');
      if (a.food === 'salabat') {
        need(has(SHIPS, a.ship) && shipOf(s, a.ship).rank === null, '請選一艘還在路上的船');
        shipOf(s, a.ship).boost += 2;
      }
      if (a.food === 'taho') s.extra = true;
      if (a.food === 'pancit') s.free = true;
      s.ate = true;
      p.food = p.food.filter((f) => f !== a.food);
      ev.push({ t: 'food', id, food: a.food, ship: a.food === 'salabat' ? a.ship : undefined });
      return ev; // 吃點心不算一件事
    }
    case 'seat': {
      need(has(SHIPS, a.ship) && has(ROLES, a.role), '沒有這個位置');
      const ship = shipOf(s, a.ship);
      need(ship.rank === null, '這艘船已經進港了');
      const seat = freeSeat(ship, a.role);
      need(seat, '這個位置有人了');
      const cost = seatCost(s, a.role);
      pay(cost);
      seat.by = id;
      ev.push({ t: 'seat', id, ship: a.ship, role: a.role, cost });
      break;
    }
    case 'post': {
      need(has(POSTS, a.post), '沒有這個地方');
      need(has(s.posts, a.post) && s.tide >= (POSTS[a.post].from ?? 1), '這裡現在還沒開放');
      need(postOpen(s, a.post), '這裡已經有人了');
      need(a.post !== 'cover' || !s.posts.cover.some((x) => x.by === id), '你已經買過保險了');
      const spot = { by: id };
      let cost = postCost(s, a.post);
      const e = { t: 'post', id, post: a.post };
      if (a.post === 'quiapo') {
        need(has(SHIPS, a.ship), '請選一艘船');
        need(s.landed === 0, '已經有船進港，猜船結束了');
        Object.assign(spot, { ship: a.ship, tide: s.tide });
        e.ship = a.ship;
      }
      if (a.post === 'tug') {
        need(has(SHIPS, a.ship) && shipOf(s, a.ship).rank === null, '請選一艘還在路上的船');
        need(a.dir === 1 || a.dir === -1, '要往前拖還是往後拖？');
        Object.assign(e, { ship: a.ship, dir: a.dir });
      }
      if (a.post === 'binondo') {
        need(has(GOODS, a.good), '請選一種貨');
        need(left(s, a.good) >= LOT, `這支股票不夠 ${LOT} 張`);
        cost = LOT * Math.max(1, s.prices[a.good] - 1);
        e.good = a.good;
      }
      pay(cost);
      if (a.post === 'binondo') p.shares[a.good] += LOT;
      if (a.post === 'tug') shipOf(s, a.ship).boost += 2 * a.dir;
      if (a.post === 'divisoria') {
        const eaten = Object.keys(FOODS).filter((f) => !p.food.includes(f));
        if (eaten.length) {
          const back = eaten.includes(a.food) ? a.food : eaten[0];
          p.food.push(back);
          e.food = back;
        }
        e.gain = eaten.length ? 2 : 4;
        p.cash += e.gain;
      }
      e.cost = cost;
      s.posts[a.post].push(spot);
      ev.push(e);
      break;
    }
    case 'buy': {
      const n = a.n ?? 1;
      need(has(GOODS, a.good) && Number.isInteger(n) && n >= 1 && n <= LOT, `一次買 1 到 ${LOT} 張`);
      need(left(s, a.good) >= n, '這支股票不夠了');
      pay(s.prices[a.good] * n);
      p.shares[a.good] += n;
      ev.push({ t: 'buy', id, good: a.good, n, cost: s.prices[a.good] * n });
      break;
    }
    case 'sell': {
      const n = a.n ?? 1;
      need(has(GOODS, a.good) && Number.isInteger(n) && n >= 1 && n <= LOT, `一次賣 1 到 ${LOT} 張`);
      need(p.shares[a.good] >= n, '你沒有這麼多張');
      need(sum(Object.values(p.shares)) - n >= p.loans, '抵押中的股票不能賣，先還錢');
      p.shares[a.good] -= n;
      p.cash += s.prices[a.good] * n;
      ev.push({ t: 'sell', id, good: a.good, n, gain: s.prices[a.good] * n });
      break;
    }
    case 'odd':
      p.cash += ODD_PAY;
      ev.push({ t: 'odd', id, gain: ODD_PAY });
      break;
    default: need(false, '看不懂的動作');
  }
  // 做完一件事
  s.free = false;
  if (s.extra) s.extra = false;
  else {
    s.ate = false;
    s.queue.shift();
    if (!s.queue.length) rollAll(s, ev, rng);
  }
  turn(s, ev);
  return ev;
}

function turn(s, ev) {
  const id = actor(s);
  if (id) ev.push({ t: 'turn', id });
}

function setWeather(s, weather, ev, by, rng) {
  s.weather = weather;
  s.bid = null;
  ev.push({ t: 'weather', weather, by });
  startTide(s, ev, rng);
}

function startTide(s, ev, rng) {
  s.tide++;
  s.phase = 'act';
  s.queue = around(s, s.first);
  s.free = false;
  s.extra = false;
  s.ate = false;
  // 颱風天海盜不出海
  s.pirate = s.settings.pirates && s.tide > 1 && !WEATHER[s.weather].storm ? PIRATE.from + Math.floor(rng() * (PIRATE.to - PIRATE.from + 1)) : null;
  ev.push({ t: 'tide', tide: s.tide, pirate: s.pirate });
}

const roll = (key, rng) => SHIPS[key].die[Math.floor(rng() * 6)];

function rollAll(s, ev, rng) {
  s.rolls = Object.fromEntries(s.ships.filter((x) => x.rank === null).map((x) => [x.key, roll(x.key, rng)]));
  if (Object.keys(s.rolls).length) ev.push({ t: 'roll', rolls: { ...s.rolls } });
  s.helm = s.ships.filter((x) => x.rank === null && !x.rerolled && x.seats[0].by).map((x) => ({ ship: x.key, by: x.seats[0].by }));
  if (s.helm.length) s.phase = 'helm';
  else sail(s, ev, rng);
}

function sail(s, ev, rng) {
  const gain = gainer(s, ev);
  const moves = s.ships.filter((x) => x.rank === null).map((x) => {
    const raw = advance(s.weather, x.key, x.pos, s.rolls[x.key], x.boost);
    const from = x.pos;
    x.pos = Math.min(GOAL, raw);
    x.boost = 0;
    return { ship: x.key, from, to: x.pos, raw };
  });
  s.rolls = {};
  if (moves.length) ev.push({ t: 'move', moves: moves.map(({ ship, from, to }) => ({ ship, from, to })) });
  const passed = moves.filter((m) => m.from < BAR && m.to >= BAR).length;
  for (const spot of s.posts.farola) gain(spot.by, passed * 2, 'farola');
  earn(s, 'toll', passed, gain);
  // 同一次漲潮進港的，衝得最遠的算先到；再平手就看原本誰在前面
  for (const m of moves.filter((x) => x.to >= GOAL).sort((a, b) => b.raw - a.raw || b.from - a.from)) land(s, shipOf(s, m.ship), ev, gain);

  const back = s.ships.filter((x) => x.rank === null && blown(s.weather, s.tide, x.pos) !== x.pos)
    .map((x) => { const from = x.pos; x.pos = blown(s.weather, s.tide, x.pos); return { ship: x.key, from, to: x.pos }; });
  if (back.length) ev.push({ t: 'storm', moves: back });
  // 剛好停在海盜那格的船會被攔下；空船只能被趕回去
  const caught = s.pirate === null ? [] : s.ships.filter((x) => x.rank === null && inReach(s, x.pos));
  for (const spot of s.posts.cove) gain(spot.by, caught.length * 4, 'cove');
  for (const x of caught.filter((q) => !captain(q))) {
    const from = x.pos;
    x.pos = Math.max(0, from - PIRATE.drift);
    ev.push({ t: 'robbed', ship: x.key }, { t: 'move', back: true, moves: [{ ship: x.key, from, to: x.pos }] });
  }
  s.raid = caught.filter(captain).map((x) => ({ ship: x.key, by: captain(x) }));
  if (s.raid.length) {
    s.phase = 'raid';
    ev.push({ t: 'raid', ships: s.raid.map((x) => x.ship) });
  } else dusk(s, ev, rng);
}

/** 海盜處理完之後，結束這次漲潮 */
function dusk(s, ev, rng) {
  const gain = gainer(s, ev);
  const bay = s.ships.filter((x) => x.pos < BAR).length;
  for (const spot of s.posts.corregidor ?? []) gain(spot.by, bay * 2, 'corregidor');

  if (s.tide < TIDES) { startTide(s, ev, rng); return; }
  if (s.settings.invest) s.night = s.ships.filter((x) => x.rank === null && captain(x) && x.pos >= GOAL - NIGHT.reach).map((x) => ({ ship: x.key, by: captain(x) }));
  if (s.night.length) {
    s.phase = 'night';
    ev.push({ t: 'night', ships: s.night.map((x) => x.ship) });
  } else settle(s, ev, rng, gain);
}

function land(s, ship, ev, gain) {
  ship.rank = s.landed++;
  ev.push({ t: 'arrive', ship: ship.key, good: ship.good, rank: ship.rank });
  const tip = WEATHER[s.weather].tip ?? 0;
  for (const { role, by } of ship.seats) {
    if (!by) continue;
    let amount = ROLES[role].pay + RANK_BONUS[ship.rank] + tip;
    let good;
    if (role === 'porter') {
      if (left(s, ship.good) > 0) { playerOf(s, by).shares[ship.good]++; good = ship.good; } else amount += s.prices[ship.good];
    }
    gain(by, amount, 'crew', { ship: ship.key, role, good });
    const { crewed } = playerOf(s, by);
    if (!crewed.includes(ship.key)) crewed.push(ship.key);
  }
  for (const { by, amount, mult } of ship.stakes) {
    gain(by, Math.round(amount * mult), 'stake', { ship: ship.key });
    const { stats } = playerOf(s, by);
    stats.best = Math.max(stats.best, mult);
  }
  for (const p of s.players) gain(p.id, p.shares[ship.good] * GOODS[ship.good].div, 'dividend', { good: ship.good });
  if (SHIPS[ship.key].sail) earn(s, 'rope', 2, gain);
  for (const spot of s.posts.aduana) gain(spot.by, 2, 'aduana');
  if (ship.rank === 0) for (const spot of s.posts.quiapo) {
    if (spot.ship !== ship.key) continue;
    playerOf(s, spot.by).stats.guess++;
    gain(spot.by, quiapoPay(spot.tide), 'quiapo');
  }
}

function settle(s, ev, rng, gain) {
  const late = s.ships.filter((x) => x.rank === null);
  if (late.length) ev.push({ t: 'late', ships: late.map((x) => x.key) });
  for (const spot of s.posts.cavite) gain(spot.by, late.length * 5, 'cavite');
  for (const { by } of s.posts.cover) gain(by, late.filter((x) => x.seats.some((q) => q.by === by)).length * 7, 'cover');
  earn(s, 'inn', 3, gain);
  earn(s, 'yard', late.length * 2, gain);
  const banker = ownerOf(s, 'bank');
  if (banker) earn(s, 'bank', Math.min(4, Math.floor(banker.cash / 8)), gain);
  const keeper = ownerOf(s, 'depot');
  if (keeper) earn(s, 'depot', Object.values(keeper.shares).filter((n) => n >= 3).length * 2, gain);
  for (const p of s.players) {
    const due = Math.min(p.cash, p.loans * LOAN.interest);
    if (!due) continue;
    p.cash -= due;
    ev.push({ t: 'lose', id: p.id, amount: due, why: 'interest' });
  }
  const before = { ...s.prices };
  const change = (g, n) => { s.prices[g] = Math.min(PRICE.max, Math.max(PRICE.min, s.prices[g] + n)); };
  for (const x of s.ships) change(x.good, x.rank === null ? -fallOf(x.good, x.aground) : riseOf(s.weather, x.good, x.rank));
  for (const g of homeGoods(s)) change(g, 1); // 這季沒出航的貨變得稀少
  for (const g of Object.keys(GOODS)) s.history[g].push(s.prices[g]);
  ev.push({ t: 'prices', before, after: { ...s.prices } });
  if (s.round >= s.settings.rounds) {
    s.phase = 'over';
    return;
  }
  startRound(s, rng);
  ev.push({ t: 'round', round: s.round });
}

function finish(s, ev) {
  const r = ranking(s);
  s.over = { winners: r.filter((x) => x.total === r[0].total && x.cash === r[0].cash).map((x) => x.id) };
  ev.push({ t: 'over', winners: s.over.winners });
}

const TITLES = [
  ['dare', '海上勇士', (p) => (p.stats.bold + p.stats.won) * 9], ['stake', '慧眼船東', (p) => p.stats.stake], ['venture', '河岸地主', (p) => p.stats.venture],
  ['crew', '老練水手', (p) => p.stats.crew * 0.5], ['post', '碼頭萬事通', (p) => p.stats.post * 0.8], ['goal', '商會紅人', (p) => p.stats.goal],
  ['goods', '股市大亨', (p, s) => p.stats.dividend + sum(Object.keys(GOODS).map((g) => p.shares[g] * s.prices[g])) * 0.4],
];
/** 依照這局怎麼賺錢給一個稱號 */
export function titleOf(s, id) {
  const p = playerOf(s, id);
  return TITLES.map(([, name, f]) => ({ name, v: f(p, s) })).sort((a, b) => b.v - a.v)[0].name;
}

/** 給電腦玩家估算用：從目前局面隨機跑完這個航季，回傳各船名次與統計 */
export function simulate(s, rng) {
  const at = s.ships.map((x) => ({ key: x.key, pos: x.pos, rank: x.rank, boost: x.boost }));
  let landed = s.landed;
  let passes = 0;
  let bay = 0;
  for (let t = Math.max(1, s.tide); t <= TIDES; t++) {
    const done = [];
    for (const x of at) {
      if (x.rank !== null) continue;
      const raw = advance(s.weather, x.key, x.pos, roll(x.key, rng), x.boost);
      if (x.pos < BAR && raw >= BAR) passes++;
      x.from = x.pos;
      x.raw = raw;
      x.boost = 0;
      x.pos = Math.min(GOAL, raw);
      if (raw >= GOAL) done.push(x);
    }
    done.sort((a, b) => b.raw - a.raw || b.from - a.from).forEach((x) => { x.rank = landed++; });
    for (const x of at) { x.pos = blown(s.weather, t, x.pos); if (x.pos < BAR) bay++; }
  }
  return { rank: Object.fromEntries(at.map((x) => [x.key, x.rank])), landed, passes, bay };
}
