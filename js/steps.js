// 輪到自己時的每一步：一次只問一件事，每個答案是一塊大圖。
// view() 只決定要問什麼、有哪些答案；畫到螢幕上由 main.js 負責。

import { GOODS, ROLES, POSTS, WEATHER, FOODS, VENTURES, GOALS, GOAL, BETS, STAKES, LOAN, LOT, NIGHT, PIRATE, ODD_PAY } from './data.js';
import {
  playerOf, shipOf, seatCost, postCost, postOpen, freeSeat, quiapoPay, left, chance, advance, oddsOf, raidStakes, dareChance, fightChance, canVenture, ventureCost, inReach,
} from './engine.js';
import { h, spark } from './dom.js';
import { ART, FOOD_ART } from './art.js';

const C = { sea: '#2f74d0', red: '#e2412e', green: '#1c8f4c', gold: '#e59a12', violet: '#7b4fa8', teal: '#1f8a8a', brown: '#8a5636', gray: '#7a7268', night: '#33456f' };
const WX = { amihan: '#2f8f97', habagat: '#5b7a7d', bagyo: '#45525e', hightide: '#1f8fa3', calm: '#4aa3c7', fiesta: '#d8648f', harvest: '#b97a14', lantern: '#3a4a78' };
export const SHORT = {
  tug: '拖船', cover: '保險', cove: '海盜灣', corregidor: '瞭望台', farola: '燈塔', cavite: '船塢', aduana: '海關', quiapo: '猜船', binondo: '商行', divisoria: '市集',
  inn: '旅店', rope: '繩廠', toll: '領航站', yard: '修船鋪', bank: '錢莊', depot: '貨棧', paraw: '帆船', guilalo: '大帆船', casco: '貨船', steamer: '蒸汽船',
};

const coin = () => h('i', { class: 'gold' });
export const minus = (n) => (n ? h('span', { class: 'cost' }, coin(), `−${n}`) : null);
export const plus = (n) => h('span', { class: 'gain' }, coin(), `+${n}`);
const pct = (p) => h('span', { class: `odds ${p >= 0.6 ? 'hi' : p < 0.35 ? 'lo' : ''}` }, `${Math.round(p * 100)}%`);

/** 一塊大圖按鈕。to 是下一步，act 是直接出手 */
const tile = (art, color, cap, opt = {}) => ({ art, color, cap, ...opt });

const afloat = (s) => s.ships.filter((x) => x.rank === null);
const shipTile = (s, x, opt) => tile(ART[x.key], GOODS[x.good].color, SHORT[x.key], opt);
const goodTile = (g, opt) => tile(ART[g], GOODS[g].color, GOODS[g].name.replace('馬尼拉', ''), opt);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const canBorrow = (me) => me.loans < LOAN.max && sum(me.shares) > me.loans;

/** 現在真的能去的地方；去不了的不顯示 */
const places = (s, me) => Object.keys(s.posts).filter((k) => postOpen(s, k) && me.cash >= postCost(s, k) && !(k === 'quiapo' && s.landed) && !(k === 'cover' && s.posts.cover.some((q) => q.by === me.id))
  && !(k === 'binondo' && !Object.keys(GOODS).some((g) => bulk(s, me, g))));
const bulkCost = (s, g) => LOT * Math.max(1, s.prices[g] - 1);
const bulk = (s, me, g) => left(s, g) >= LOT && me.cash >= bulkCost(s, g);
const seatsLeft = (s, me, x) => Object.keys(ROLES).filter((r) => freeSeat(x, r) && me.cash >= seatCost(s, r));

const STEPS = {
  main(s, me) {
    return {
      ask: s.extra ? '可以做兩件事！' : s.free ? '這次不用錢！' : '要做什麼？',
      tiles: [
        tile(ART.paraw, C.red, '上船', { to: { at: 'ship' }, off: !afloat(s).some((x) => seatsLeft(s, me, x).length) }),
        tile(ART.shore, C.teal, '岸上', { to: { at: 'shore' }, off: !places(s, me).length }),
        tile(ART.stocks, C.violet, '股票', { to: { at: 'stocks' } }),
      ],
    };
  },
  more(s, me) {
    const { invest } = s.settings;
    return {
      ask: '還可以做這些',
      tiles: [
        tile(ART.work, C.green, '打工', { sub: plus(ODD_PAY), act: { type: 'odd' } }),
        !s.ate && me.food.length > 0 && tile(FOOD_ART[me.food[0]], C.gold, '點心', { to: { at: 'foods' } }),
        invest && stakable(s, me).length > 0 && tile(ART.stakes, C.red, '合股', { to: { at: 'stakes' } }),
        invest && shops(s, me).length > 0 && tile(ART.shops, C.brown, '開店', { to: { at: 'shops' } }),
        (canBorrow(me) || me.loans > 0) && tile(ART.loan, C.sea, '借錢', { to: { at: 'loan' }, badge: me.loans || null }),
        s.goals.length > 0 && tile(ART.goals, C.violet, '獎盃', { to: { at: 'goals' } }),
      ],
    };
  },

  /* 上船 */
  ship: (s, me) => ({
    ask: '選一艘船！',
    tiles: afloat(s).map((x) => shipTile(s, x, { to: { at: 'seat', ship: x.key }, off: !seatsLeft(s, me, x).length, sub: s.settings.odds && pct(chance(s, x.key)) })),
  }),
  seat(s, me, { ship }) {
    const x = shipOf(s, ship);
    const say = { helm: '舵手', sailor: '水手', porter: '挑夫' };
    return {
      ask: '坐哪裡？',
      info: { ship },
      tiles: Object.keys(ROLES).map((r) => tile(ART[r], GOODS[x.good].color, say[r], {
        off: !freeSeat(x, r) || me.cash < seatCost(s, r), act: { type: 'seat', ship, role: r },
        sub: [minus(seatCost(s, r)), plus(ROLES[r].pay), r === 'porter' && h('img', { class: 'mini', src: ART[x.good], alt: '一張股票', style: { background: GOODS[x.good].color } })],
      })),
    };
  },

  /* 岸上 */
  shore: (s, me) => ({
    ask: '去哪裡？',
    tiles: places(s, me).map((k) => tile(ART[k], BETS[k] === '押成功' ? C.green : BETS[k] ? C.red : C.teal, SHORT[k], { to: { at: 'post', post: k }, sub: minus(postCost(s, k)) })),
  }),
  post(s, me, { post }) {
    const act = { type: 'post', post };
    const eaten = Object.keys(FOODS).filter((f) => !me.food.includes(f));
    const base = { ask: POSTS[post].desc, info: { post } };
    if (post === 'quiapo') return { ...base, ask: `猜哪艘船第一！猜中拿 ${quiapoPay(s.tide)}。`, tiles: afloat(s).map((x) => shipTile(s, x, { act: { ...act, ship: x.key }, sub: s.settings.odds && pct(chance(s, x.key)) })) };
    if (post === 'tug') return { ...base, ask: '拖哪一艘船？', tiles: afloat(s).map((x) => shipTile(s, x, { to: { at: 'tow', ship: x.key } })) };
    if (post === 'binondo') return { ...base, ask: '一次買三張，比較便宜！', tiles: Object.keys(GOODS).map((g) => goodTile(g, { off: !bulk(s, me, g), act: { ...act, good: g }, sub: minus(bulkCost(s, g)) })) };
    if (post === 'divisoria' && eaten.length > 1) return { ...base, ask: '拿回哪一份點心？', tiles: eaten.map((f) => tile(FOOD_ART[f], C.gold, FOODS[f].name, { act: { ...act, food: f }, sub: plus(2) })) };
    return { ...base, tiles: [tile(ART[post], C.green, '好！', { act, sub: minus(postCost(s, post)) })] };
  },
  tow: (s, me, { ship }) => ({
    ask: '往前拉，還是往後拖？',
    tiles: [
      tile(ART.back, C.red, '退 2 格', { act: { type: 'post', post: 'tug', ship, dir: -1 } }),
      tile(ART.sail, C.green, '進 2 格', { act: { type: 'post', post: 'tug', ship, dir: 1 } }),
    ],
  }),

  /* 股票 */
  stocks: (s, me) => ({
    ask: '買賣哪一種？',
    tiles: Object.keys(GOODS).map((g) => {
      const old = s.history[g].at(-2) ?? s.prices[g];
      const d = s.prices[g] - old;
      return goodTile(g, { to: { at: 'good', good: g }, badge: me.shares[g] || null, sub: h('span', { class: 'cost' }, coin(), String(s.prices[g]), d ? h('b', { class: d > 0 ? 'up' : 'down' }, d > 0 ? '▲' : '▼') : null) });
    }),
  }),
  good(s, me, { good: g, n = 1 }, go) {
    const price = s.prices[g];
    return {
      ask: `${GOODS[g].name}，要買還是賣？`,
      info: { good: g },
      top: h('div', { class: 'lotrow' }, spark(s.history[g], GOODS[g].color),
        Array.from({ length: LOT }, (_, k) => h('button', { type: 'button', class: `lot ${n === k + 1 ? 'on' : ''}`, 'aria-label': `${k + 1} 張`, 'aria-pressed': String(n === k + 1), onclick: () => go({ at: 'good', good: g, n: k + 1 }, true) }, String(k + 1)))),
      tiles: [
        tile(ART.buy, C.green, '買', { off: me.cash < price * n || left(s, g) < n, act: { type: 'buy', good: g, n }, sub: minus(price * n) }),
        tile(ART.sell, C.red, '賣', { off: me.shares[g] < n || sum(me.shares) - n < me.loans, act: { type: 'sell', good: g, n }, sub: plus(price * n), badge: me.shares[g] || null }),
      ],
    };
  },

  /* 投資 */
  stakes: (s, me) => ({ ask: '哪艘船會到？到了就賺！', tiles: stakable(s, me).map((x) => shipTile(s, x, { to: { at: 'stake', ship: x.key }, sub: h('span', { class: 'gain' }, `×${oddsOf(s, x.key)}`) })) }),
  stake(s, me, { ship }) {
    const x = shipOf(s, ship);
    return { ask: '要放多少？沒到就沒了喔！', info: { ship }, tiles: STAKES.map((n) => tile(ART.stakes, GOODS[x.good].color, '', { off: me.cash < n, act: { type: 'stake', ship, amount: n }, sub: [minus(n), plus(Math.round(n * oddsOf(s, ship)))] })) };
  },
  shops: (s, me) => ({ ask: '開哪一家店？', tiles: shops(s, me).map((v) => tile(ART[v], C.brown, SHORT[v], { to: { at: 'shop', shop: v }, off: me.cash < ventureCost(s, me.id, v), sub: minus(ventureCost(s, me.id, v)), badge: me.ventures[v] || null })) }),
  shop: (s, me, { shop }) => ({ ask: `${VENTURES[shop].desc}${me.ventures[shop] ? '再蓋大，收兩倍！' : ''}`, info: { shop }, tiles: [tile(ART[shop], C.green, '好！', { act: { type: 'venture', venture: shop }, off: me.cash < ventureCost(s, me.id, shop), sub: minus(ventureCost(s, me.id, shop)) })] }),

  /* 點心、借錢、獎盃 */
  foods: (s, me) => ({ ask: '吃哪一個？', tiles: me.food.map((f) => tile(FOOD_ART[f], C.gold, FOODS[f].name, { to: { at: 'food', food: f } })) }),
  food(s, me, { food }) {
    const act = { type: 'food', food };
    if (food === 'salabat') return { ask: '請哪艘船喝？它會跑更快！', info: { food }, tiles: afloat(s).map((x) => shipTile(s, x, { act: { ...act, ship: x.key }, sub: '+2 格' })) };
    return { ask: FOODS[food].desc, info: { food }, tiles: [tile(FOOD_ART[food], C.green, '吃！', { act })] };
  },
  loan: (s, me) => ({
    ask: `用股票借錢，每季多付 ${LOAN.interest}。`,
    tiles: [
      tile(ART.loan, C.sea, '借', { off: !canBorrow(me), act: { type: 'loan' }, sub: plus(LOAN.cash) }),
      tile(ART.repay, C.green, '還', { off: !me.loans || me.cash < LOAN.cash, act: { type: 'repay' }, sub: minus(LOAN.cash), badge: me.loans || null }),
    ],
  }),
  goals: (s) => ({
    ask: '先做到的人拿獎金！',
    top: h('ul', { class: 'goals' }, s.goals.map(({ key, by }) => h('li', { class: by ? 'done' : '', style: { '--c': playerOf(s, by)?.color ?? 'transparent' } }, h('span', {}, by ? `${playerOf(s, by).name} 做到了` : GOALS[key].desc), plus(GOALS[key].reward)))),
    tiles: [],
  }),
};
const stakable = (s, me) => s.ships.filter((x) => oddsOf(s, x.key) > 0 && !x.stakes.some((q) => q.by === me.id));
const shops = (s, me) => Object.keys(VENTURES).filter((v) => canVenture(s, me.id, v));

/* ---------- 其他時機 ---------- */

const PHASES = {
  bid(s, me) {
    const { high, by, queue } = s.bid;
    const bids = (queue.length === 1 ? [1] : [1, 3]).filter((n) => me.cash >= high + n);
    return {
      ask: by ? `${playerOf(s, by).name}出 ${high}，要搶旗子嗎？` : '要搶旗子嗎？',
      info: { weather: true },
      tiles: [...bids.map((n, k) => tile(ART.flag, k ? C.gold : C.red, '搶！', { act: { type: 'bid', amount: high + n }, sub: minus(high + n) })), tile(ART.skip, C.gray, '不要', { act: { type: 'pass' } })],
    };
  },
  weather: (s) => ({ ask: '選天氣！', info: { weather: true }, tiles: s.forecasts.map((w) => tile(ART[w], WX[w], WEATHER[w].name, { act: { type: 'weather', weather: w }, sub: h('small', {}, WEATHER[w].brief) })) }),
  helm(s) {
    const { ship: key } = s.helm[0];
    const x = shipOf(s, key);
    const n = s.rolls[key];
    const to = advance(s.weather, key, x.pos, n, x.boost);
    return {
      ask: to >= GOAL ? '到得了！出發吧！' : inReach(s, to) ? '會碰到海盜！要重丟嗎？' : `丟到 ${n}，還差 ${GOAL - to} 格。要重丟嗎？`,
      info: { ship: key },
      tiles: [tile(ART.sail, C.green, '出發', { act: { type: 'keep' }, badge: n }), tile(ART.dice, C.gold, '重丟', { act: { type: 'reroll' } })],
    };
  },
  raid(s) {
    const { ship: key } = s.raid[0];
    const { toll, loot, fine } = raidStakes(s);
    return {
      ask: `海盜來了！打輸要付 ${fine}，還會退 ${PIRATE.push} 格。`,
      say: '海盜來了！給他錢，還是打跑他？',
      info: { pirate: true },
      tiles: [tile(ART.pay, C.gray, '給錢', { act: { type: 'toll' }, sub: minus(toll) }), tile(ART.pirate, C.violet, '打跑他', { cls: 'shake', act: { type: 'fight' }, sub: [plus(loot), pct(fightChance(s, key))] })],
    };
  },
  night(s) {
    const { ship: key } = s.night[0];
    return {
      ask: `只差一點！失敗要付 ${NIGHT.fine}。`,
      say: '只差一點！要衝嗎？',
      info: { ship: key },
      tiles: [tile(ART.anchor, C.gray, '休息', { act: { type: 'anchor' }, sub: plus(NIGHT.anchor) }), tile(ART.night, C.night, '衝！', { act: { type: 'dare' }, sub: pct(dareChance(s, key)) })],
    };
  },
};

/** step 只在 act 階段有用；go(下一步, 是否取代目前這步) */
export function view(s, id, step, go) {
  const me = playerOf(s, id);
  const v = s.phase === 'act' ? (STEPS[step.at] ?? STEPS.main)(s, me, step, go) : PHASES[s.phase](s, me);
  return { say: v.ask, ...v, tiles: v.tiles.filter(Boolean) };
}

/* ---------- 演出時跳出的圖 ---------- */

const did = {
  bid: (e) => [ART.flag, C.red, minus(e.amount)],
  pass: () => [ART.skip, C.gray],
  flag: (e) => [ART.flag, C.gold, minus(e.amount)],
  odd: (e) => [ART.work, C.green, plus(e.gain)],
  loan: (e) => [ART.loan, C.sea, plus(e.amount)],
  repay: (e) => [ART.repay, C.green, minus(e.amount)],
  food: (e) => [FOOD_ART[e.food], C.gold],
  venture: (e) => [ART[e.venture], C.brown, minus(e.cost)],
  toll: (e) => [ART.pay, C.gray, minus(e.amount)],
  goal: (e) => [ART.goals, C.violet, plus(e.amount)],
  buy: (e) => [ART[e.good], GOODS[e.good].color, minus(e.cost)],
  sell: (e) => [ART[e.good], GOODS[e.good].color, plus(e.gain)],
  reroll: () => [ART.dice, C.gold],
  fight: (e) => [ART.fight, e.ok ? C.green : C.red, h('b', {}, e.ok ? '贏了！' : '輸了')],
  dare: (e) => [ART.night, e.ok ? C.green : C.night, h('b', {}, e.ok ? '到了！' : '沒到')],
};
/** 這個事件要顯示的圖：[圖, 顏色, 補充]；沒有就回傳 null */
export function picture(e, s) {
  const color = (key) => GOODS[shipOf(s, key).good].color;
  if (e.t === 'seat') return [ART[e.role], color(e.ship), minus(e.cost)];
  if (e.t === 'post') return [ART[e.post], e.ship ? color(e.ship) : e.good ? GOODS[e.good].color : C.teal, e.gain ? plus(e.gain) : minus(e.cost)];
  if (e.t === 'stake') return [ART.stakes, color(e.ship), minus(e.amount)];
  if (e.t === 'arrive') return [ART[e.ship], GOODS[e.good].color, h('b', {}, `第 ${e.rank + 1}`)];
  if (e.t === 'raid' || e.t === 'robbed') return [ART.pirate, C.violet];
  if (e.t === 'weather') return [ART[e.weather], WX[e.weather], h('b', {}, WEATHER[e.weather].name)];
  return did[e.t]?.(e) ?? null;
}
