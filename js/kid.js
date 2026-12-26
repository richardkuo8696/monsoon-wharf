// 小船長：不識字也能玩的規則。選一艘船、一起擲骰子、先到碼頭拿最多金幣，沒有人會扣錢。
// 棋局的形狀和標準玩法相同，3D 場景可以直接畫。

import { GOAL, SHIPS } from './data.js';

export const KID_SHIPS = { paraw: { good: 'coffee', color: '#e2412e' }, casco: { good: 'indigo', color: '#2f74d0' }, steamer: { good: 'abaca', color: '#f2ab1d' } };
export const KID_PAY = { first: 3, other: 1, brave: 1 };
const START = 3;

export function newKidGame({ players, settings }) {
  const s = {
    kid: true, settings, round: 0, phase: 'pick', tide: 0, weather: null, posts: {}, goals: [], pirate: null, over: null, boo: null, booed: false, turn: 0,
    players: players.map(({ id, name, color, token }) => ({ id, name, color, token, cash: 0, ship: null })),
  };
  sailOut(s);
  return s;
}

function sailOut(s) {
  s.round++;
  s.phase = 'pick';
  s.pirate = null;
  s.booed = false;
  s.ships = Object.entries(KID_SHIPS).map(([key, { good }]) => ({ key, good, pos: START, rank: null, boost: 0, seats: [], stakes: [] }));
  s.players.forEach((p) => { p.ship = null; });
  s.turn = (s.round - 1) % s.players.length; // 每趟換人先選
}

export const kidActor = (s) => (s.over ? null : s.phase === 'boo' ? s.boo.by : s.players[s.turn].id);

/** 規則不符時丟出 fail 的錯誤 */
export function kidAct(s, id, a, rng, fail) {
  if (s.over) fail('這一局結束了');
  if (kidActor(s) !== id) fail('還沒輪到你');
  const p = s.players.find((x) => x.id === id);
  const ev = [];
  const next = () => { s.turn = (s.turn + 1) % s.players.length; };

  if (s.phase === 'pick') {
    const ship = s.ships.find((x) => x.key === a?.ship);
    if (a?.type !== 'pick' || !ship) fail('請選一艘船');
    p.ship = ship.key;
    ship.seats.push({ role: 'sailor', by: id });
    ev.push({ t: 'pick', id, ship: ship.key });
    next();
    if (s.players.every((x) => x.ship)) s.phase = 'roll';
  } else if (s.phase === 'boo') {
    if (a?.type !== 'boo') fail('把海盜嚇跑');
    p.cash += KID_PAY.brave;
    s.pirate = null;
    s.boo = null;
    s.phase = 'roll';
    ev.push({ t: 'scared', id }, { t: 'gain', id, amount: KID_PAY.brave, why: 'loot' });
  } else {
    if (a?.type !== 'roll') fail('擲骰子');
    const rolls = Object.fromEntries(s.ships.map((x) => [x.key, SHIPS[x.key].die[Math.floor(rng() * 6)]]));
    const moves = s.ships.map((x) => ({ ship: x.key, from: x.pos, to: Math.min(GOAL, x.pos + rolls[x.key]) }));
    s.ships.forEach((x, i) => { x.pos = moves[i].to; });
    ev.push({ t: 'roll', rolls }, { t: 'move', moves });
    next();
    const home = s.ships.filter((x) => x.pos >= GOAL);
    if (home.length) {
      home.forEach((x) => { x.rank = 0; });
      home.forEach((x) => ev.push({ t: 'arrive', ship: x.key, good: x.good, rank: 0 }));
      for (const x of s.players) {
        const amount = home.some((q) => q.key === x.ship) ? KID_PAY.first : KID_PAY.other;
        x.cash += amount;
        ev.push({ t: 'gain', id: x.id, amount, why: 'crew' });
      }
      if (s.round >= s.settings.rounds) {
        const top = Math.max(...s.players.map((x) => x.cash));
        s.phase = 'over';
        s.over = { winners: s.players.filter((x) => x.cash === top).map((x) => x.id) };
        ev.push({ t: 'over', winners: s.over.winners });
      } else {
        sailOut(s);
        ev.push({ t: 'round', round: s.round });
      }
    } else if (!s.booed && s.settings.pirates) {
      // 每趟海盜來一次，找一艘有人坐的船
      const target = s.ships.filter((x) => x.seats.length);
      const ship = target[Math.floor(rng() * target.length)];
      s.booed = true;
      s.boo = { ship: ship.key, by: ship.seats[Math.floor(rng() * ship.seats.length)].by };
      s.pirate = ship.pos;
      s.phase = 'boo';
      ev.push({ t: 'boo', ship: ship.key, by: s.boo.by, pirate: s.pirate });
    }
  }
  const id2 = kidActor(s);
  if (id2) ev.push({ t: 'turn', id: id2 });
  return ev;
}

export function kidDecide(s, rng = Math.random) {
  if (s.phase === 'pick') { const keys = Object.keys(KID_SHIPS); return { type: 'pick', ship: keys[Math.floor(rng() * keys.length)] }; }
  return { type: s.phase === 'boo' ? 'boo' : 'roll' };
}
