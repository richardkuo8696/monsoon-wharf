// 把事件翻成一句人話，給航海日誌使用。回傳 null 表示不用記。

import { GOODS, SHIPS, ROLES, POSTS, WEATHER, FOODS, VENTURES, GOALS } from './data.js';
import { money } from './dom.js';

const ships = (l) => l.map((k) => SHIPS[k].name).join('、');
const WHY = { farola: '燈塔費', corregidor: '瞭望費', cavite: '修船費', aduana: '關稅', cover: '保險金', cove: '海盜分贓', quiapo: '猜中頭名', stake: '合股分紅', loot: '戰利品', anchor: '下錨費', ...Object.fromEntries(Object.entries(VENTURES).map(([k, v]) => [k, `${v.name}收入`])) };

export function describe(e, name) {
  switch (e.t) {
    case 'round': return `第 ${e.round} 航季`;
    case 'bid': return `${name(e.id)} 喊 ${money(e.amount)} 要旗子`;
    case 'flag': return `${name(e.id)} 花 ${money(e.amount)} 拿下領航旗`;
    case 'weather': return `${WEATHER[e.weather].name}：${WEATHER[e.weather].desc}`;
    case 'tide': return `第 ${e.tide} 次漲潮前`;
    case 'food': return `${name(e.id)} 吃了${FOODS[e.food].name}${e.ship ? `，請${SHIPS[e.ship].name}的船員喝` : ''}`;
    case 'seat': return `${name(e.id)} 到${SHIPS[e.ship].name}當${ROLES[e.role].name}`;
    case 'post':
      if (e.post === 'quiapo') return `${name(e.id)} 猜${SHIPS[e.ship].name}最先進港`;
      if (e.post === 'tug') return `${name(e.id)} 把${SHIPS[e.ship].name}${e.dir > 0 ? '往前拖' : '拖住'}`;
      if (e.post === 'cover') return `${name(e.id)} 買了保險`;
      if (e.post === 'cove') return `${name(e.id)} 投靠海盜！`;
      if (e.post === 'binondo') return `${name(e.id)} 在比農多買了 3 張${GOODS[e.good].name}股票`;
      if (e.post === 'divisoria') return `${name(e.id)} 逛市集領 ${money(e.gain)}${e.food ? `，補回${FOODS[e.food].name}` : ''}`;
      return `${name(e.id)} 去${POSTS[e.post].name}`;
    case 'buy': return `${name(e.id)} 花 ${money(e.cost)} 買 ${e.n} 張${GOODS[e.good].name}股票`;
    case 'sell': return `${name(e.id)} 賣 ${e.n} 張${GOODS[e.good].name}股票，得 ${money(e.gain)}`;
    case 'odd': return `${name(e.id)} 打零工賺 ${money(e.gain)}`;
    case 'roll': return `漲潮！${Object.entries(e.rolls).map(([k, n]) => `${SHIPS[k].name} ${n}`).join('、')}`;
    case 'reroll': return `${name(e.id)} 重擲${SHIPS[e.ship].name}：${e.from} → ${e.n}`;
    case 'storm': return `颱風把${ships(e.moves.map((m) => m.ship))}吹退了`;
    case 'arrive': return `${SHIPS[e.ship].name}載著${GOODS[e.good].name}第 ${e.rank + 1} 個進港`;
    case 'raid': return `海盜攔下了${ships(e.ships)}！`;
    case 'robbed': return `海盜把空的${SHIPS[e.ship].name}趕回去`;
    case 'toll': return `${name(e.id)} 付保護費，${SHIPS[e.ship].name}平安通過`;
    case 'fight': return `${name(e.id)} 迎戰海盜：骰 ${e.n}＋船員 ${e.crew}，${e.ok ? '打贏了！' : '打輸了'}`;
    case 'gain': if (e.why === 'dividend') return `${name(e.id)} 領${GOODS[e.good].name}股息 ${money(e.amount)}`;
      return `${name(e.id)} 領${e.why === 'crew' ? `${ROLES[e.role].name}工錢` : WHY[e.why]} ${money(e.amount)}${e.good ? `和 1 張${GOODS[e.good].name}股票` : ''}`;
    case 'stake': return `${name(e.id)} 拿 ${money(e.amount)} 合股${SHIPS[e.ship].name}，進港拿回 ${e.mult} 倍`;
    case 'venture': return e.level > 1 ? `${name(e.id)} 擴建${VENTURES[e.venture].name}` : `${name(e.id)} 花 ${money(e.cost)} 買下${VENTURES[e.venture].name}`;
    case 'loan': return `${name(e.id)} 借了 ${money(e.amount)}`;
    case 'repay': return `${name(e.id)} 還清一筆 ${money(e.amount)}`;
    case 'lose': return e.why === 'interest' ? `${name(e.id)} 付利息 ${money(e.amount)}` : e.why === 'pirate' ? `${name(e.id)} 被海盜搶走 ${money(e.amount)}` : `${name(e.id)} 的船擱淺，賠 ${money(e.amount)}`;
    case 'night': return `入夜了，${ships(e.ships)}還差一點`;
    case 'dare': return `${name(e.id)} 帶${SHIPS[e.ship].name}闖夜潮，擲出 ${e.n}，${e.ok ? '衝進碼頭！' : '沒有成功'}`;
    case 'goal': return `${name(e.id)} 達成委託「${GOALS[e.goal].name}」，得 ${money(e.amount)}`;
    case 'late': return `${ships(e.ships)}沒趕上這個航季`;
    case 'prices': return `股價：${Object.keys(GOODS).filter((g) => e.after[g] !== e.before[g]).map((g) => `${GOODS[g].name} ${e.before[g]}→${e.after[g]}`).join('、')}`;
    case 'over': return `${e.winners.map(name).join('、')} 獲勝！`;
    default: return null;
  }
}
