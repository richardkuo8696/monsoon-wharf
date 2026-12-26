// 每個事件的動畫長度（毫秒）。房主用它決定電腦何時出手，畫面用它播放動畫，兩邊才會同步。

const FIXED = {
  pick: 700, boo: 900, scared: 900, start: 300, round: 1300, bid: 550, pass: 350, flag: 700, weather: 1500, tide: 500, turn: 60, food: 900, seat: 550, post: 650, buy: 500, sell: 500, odd: 450,
  roll: 1500, reroll: 1200, keep: 350, move: 1700, storm: 1500, arrive: 800, gain: 380, late: 700, stake: 650, venture: 800, loan: 400, repay: 400, lose: 450, night: 900, dare: 1500, goal: 1300, raid: 900, robbed: 900, toll: 600, fight: 1600, prices: 1600, over: 0,
};
export const eventMs = (e) => FIXED[e.t] ?? 200;
export const eventsMs = (events) => events.reduce((n, e) => n + eventMs(e), 0);
