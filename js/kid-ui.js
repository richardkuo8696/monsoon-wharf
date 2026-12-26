// 小船長的畫面：一次一件事，用大圖和語音，不靠文字。

import { h } from './dom.js';
import { TOKEN_ART, KID_ART } from './art.js';
import { isMuted } from './audio.js';
import { KID_SHIPS, kidActor } from './kid.js';

const face = (p, cls = '') => h('img', { class: `face ${cls}`, src: TOKEN_ART[p.token], alt: p.name, style: { '--c': p.color } });

/* ---------- 語音 ---------- */

const LINES = {
  pick: '選一艘船！', roll: '丟骰子！', boo: '海盜來了！快點他！', scared: '海盜跑掉了！', win: '到了！好多金幣！', done: '到了！拿金幣！', over: '玩完了！好棒！', wait: '',
};
export function say(key) {
  const text = LINES[key];
  if (!text || isMuted() || document.hidden || !window.speechSynthesis) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-TW';
    u.rate = 0.95;
    u.pitch = 1.25;
    const voices = speechSynthesis.getVoices();
    u.voice = voices.find((v) => /zh[-_]TW/i.test(v.lang)) ?? voices.find((v) => /^zh/i.test(v.lang)) ?? null;
    speechSynthesis.speak(u);
  } catch { /* 沒有語音也能玩 */ }
}
export function hush() { try { window.speechSynthesis?.cancel(); } catch { /* 沒有語音 */ } }

/* ---------- 上方：頭像和金幣 ---------- */

export function kidPlayers(s, isMine) {
  const now = kidActor(s);
  const list = [...s.players].sort((a, b) => isMine(b.id) - isMine(a.id)); // 自己排第一個
  return list.map((p) => h('div', { class: `kidp ${p.id === now ? 'turn' : ''} ${isMine(p.id) ? 'me' : ''}`, 'data-id': p.id, style: { '--c': p.color } },
    face(p), h('span', { class: 'purse' }, h('i', { class: 'gold' }), h('b', { class: 'cash' }, String(p.cash)))));
}

/* ---------- 下方：只有一件事 ---------- */

export function kidPanel(s, { mine, busy, send }) {
  if (busy) return h('div', { class: 'kidpanel' });
  const id = kidActor(s);
  if (!mine) return h('div', { class: 'kidpanel' }, h('div', { class: 'thinking' }, face(s.players.find((p) => p.id === id), 'big'), h('span', { class: 'dots', role: 'img', 'aria-label': '等一下' }, h('i'), h('i'), h('i'))));
  const big = (cls, art, label, action, style) => h('button', { type: 'button', class: `kidbtn ${cls}`, 'aria-label': label, style, onclick: () => send(id, action) }, h('img', { src: art, alt: '' }));
  if (s.phase === 'pick') return h('div', { class: 'kidpanel three' }, Object.entries(KID_SHIPS).map(([key, { color }]) => big('boat', KID_ART[key], `選${{ paraw: '紅', casco: '藍', steamer: '黃' }[key]}船`, { type: 'pick', ship: key }, { '--c': color })));
  if (s.phase === 'boo') return h('div', { class: 'kidpanel' }, big('boo', KID_ART.pirate, '嚇跑海盜', { type: 'boo' }));
  return h('div', { class: 'kidpanel' }, big('dice', KID_ART.dice, '擲骰子', { type: 'roll' }));
}

/* ---------- 結束 ---------- */

export function kidResult(s, { host, again, home }) {
  const list = [...s.players].sort((a, b) => b.cash - a.cash);
  return h('div', { class: 'kidend' },
    h('div', { class: 'podium' }, list.map((p) => h('div', { class: s.over.winners.includes(p.id) ? 'win' : '' },
      s.over.winners.includes(p.id) && h('img', { class: 'crown', src: KID_ART.crown, alt: '最多金幣' }), face(p, 'big'),
      h('div', { class: 'pile', role: 'img', 'aria-label': `${p.name} 有 ${p.cash} 個金幣` }, Array.from({ length: p.cash }, () => h('i', { class: 'gold' })))))),
    h('div', { class: 'row center' },
      h('button', { type: 'button', class: 'kidbtn home', 'aria-label': '回首頁', onclick: home }, h('img', { src: KID_ART.home, alt: '' })),
      host && h('button', { type: 'button', class: 'kidbtn again', 'aria-label': '再玩一次', onclick: again }, h('img', { src: KID_ART.again, alt: '' }))));
}
