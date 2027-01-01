// 進入點：把連線（Session）、語音（Voice）、海灣（HarborScene）和介面接在一起。

import {
  GOODS, SHIPS, ROLES, POSTS, WEATHER, FOODS, TOKENS, MAX_PLAYERS, BAR, RANK_BONUS, SUPPLY, MAJORITY, LOAN, NIGHT, VENTURES, PIRATE_NOTE, LOT,
} from './data.js';
import { actor, playerOf, shipOf, quiapoPay, chance, ranking, score, majority, titleOf } from './engine.js';
import { Session, lastSession, cleanCode, invitedCode } from './session.js';
import { Voice } from './voice.js';
import { HarborScene } from './scene.js';
import { TOKEN_ART, FOOD_ART, ART } from './art.js';
import { eventMs } from './timing.js';
import { describe } from './log.js';
import { h, fill, icon, money, spark } from './dom.js';
import { decide } from './bot.js';
import { view, picture } from './steps.js';
import { say, hush } from './say.js';
import { sfx, isMuted, setMuted, isMusicOn, setMusic, playMusic } from './audio.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const QUICK = ['哈哈哈', '快點啦～', '風來啊！', '別搶我的船', '拜託別進港', '太神了吧'];

let scene;
let session = null;
let voice = null;
let shown = null; // 目前畫面上的遊戲狀態（動畫播完才會追上最新狀態）
let queue = [];
let playing = false;
let steps = [{ at: 'main' }]; // 輪到自己時走到哪一步，最後一個是現在這步
let unread = 0;
let deadline = 0;
let busy = false;

/* ---------- 共用 ---------- */

const button = (label, onclick, cls = '', extra = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...extra }, label);
const nameOf = (id) => playerOf(shown ?? session.game, id)?.name ?? '';
const memberOf = (cid) => session?.view?.members.find((m) => m.cid === cid);
const seatOf = (id) => session?.view?.seats.find((s) => s.id === id);
const isMine = (id) => seatOf(id)?.owner === session?.cid;
const isHost = () => session?.view?.host === session?.cid;
const screen = (name) => {
  document.body.dataset.screen = name;
  // 手機的返回鍵先問要不要離開，不會直接關掉遊戲
  if (name === 'game' && !history.state?.game) history.pushState({ game: 1 }, '');
  keepAwake();
  layout();
};
/** 遊戲中不讓手機自動關螢幕，房主關螢幕大家都會斷線 */
let awake = null;
async function keepAwake() {
  try {
    if (document.body.dataset.screen === 'home') { await awake?.release(); awake = null; } else if (!document.hidden && (!awake || awake.released)) awake = await navigator.wakeLock?.request('screen');
  } catch { /* 省電模式會拒絕，不影響遊戲 */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });
addEventListener('popstate', () => {
  if (document.body.dataset.screen !== 'game') return;
  history.pushState({ game: 1 }, '');
  if ($('dialog').open) closeDialog(); else if (document.body.classList.contains('sideopen')) toggleSide(); else leaveMenu();
});
const pic = (token, cls = 'token') => h('img', { class: cls, src: TOKEN_ART[token] ?? '', alt: TOKENS[token]?.name ?? '' });

function toast(text, bad = false) {
  const el = h('div', { class: `toast ${bad ? 'bad' : ''}` }, text);
  $('toasts').append(el);
  setTimeout(() => el.remove(), 4200);
}

function dialog(content, { wide = false, onclose } = {}) {
  const d = $('dialog');
  d.className = wide ? 'wide' : '';
  d.onclose = () => { if (d.open) return; // 關掉後馬上又開了新視窗
    d.replaceChildren(); d.dataset.kind = ''; onclose?.(); };
  fill(d, h('button', { type: 'button', class: 'x', 'aria-label': '關閉', onclick: () => d.close() }, icon('close')), content);
  if (!d.open) { d.showModal(); d.focus(); }
  return d;
}
const closeDialog = () => { if ($('dialog').open) $('dialog').close(); };
$('dialog').addEventListener('click', (e) => { if (e.target === $('dialog')) closeDialog(); });

/** 手機：直拿或橫拿都算 */
const isCompact = () => innerWidth <= 700 || innerHeight <= 500;
let compact = isCompact();

function layout() {
  const w = innerWidth;
  const side = w > innerHeight;
  compact = isCompact();
  document.body.classList.toggle('compact', compact);
  document.body.classList.toggle('wide', compact && side);
  if (!scene) return;
  const game = document.body.dataset.screen === 'game';
  scene.follow = game;
  if (!game) scene.setInsets(w > 900 ? { left: w * 0.4, right: 0, top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: innerHeight * 0.55 });
  else if (compact && side) scene.setInsets({ left: 0, right: 330, top: 64, bottom: 0 });
  else scene.setInsets({ left: 0, right: 0, top: 84, bottom: Math.min(Math.max(210, ($('action').firstElementChild?.offsetHeight ?? 0) + 24), innerHeight * 0.55) });
}
addEventListener('resize', layout);

/* ---------- 首頁 ---------- */

function savedName() { try { return localStorage.getItem('wharf.name') ?? ''; } catch { return ''; } }

function renderHome() {
  screen('home');
  scene?.sync(null);
  renderBar();
  const invited = invitedCode(location.hash);
  const last = lastSession();
  const name = h('input', { type: 'text', id: 'name', maxlength: 10, value: savedName(), placeholder: '你的名字', 'aria-label': '你的名字', 'data-key': 'name' });
  const code = h('input', { type: 'text', id: 'code', inputmode: 'numeric', maxlength: 4, value: invited, placeholder: '4 位數房號', class: 'code', 'aria-label': '4 位數房號', autocomplete: 'off' });
  code.addEventListener('input', () => { code.value = cleanCode(code.value); if (code.value.length === 4) join(); });
  const go = (kind, opt = {}) => {
    const n = name.value.trim() || '船客';
    try { localStorage.setItem('wharf.name', name.value.trim()); } catch { /* 不存也沒關係 */ }
    return begin(kind, { name: n, ...opt });
  };
  /** 一鍵開始：不用填名字，兩位電腦陪玩 */
  const play = async () => { if (await go('local')) { for (let i = 0; i < 2; i++) session.send({ t: 'addbot' }); session.send({ t: 'start' }); } };
  const join = () => {
    if (code.value.length !== 4) { toast('房號是 4 位數字', true); code.focus(); return; }
    closeDialog();
    go('guest', { code: code.value });
  };
  const askCode = () => dialog(h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); join(); } }, h('h2', {}, '輸入房號'), code, h('button', { type: 'submit', class: 'btn red big' }, '進去')));
  const pad = (cls, art, label, onclick) => h('button', { type: 'button', class: `kidbtn ${cls}`, 'aria-label': label, onclick }, h('img', { src: art, alt: '' }));
  fill($('home'), h('div', { class: 'hero' }, h('h1', {}, '季風碼頭'),
    invited && h('div', { class: 'namebox' }, name),
    pad('play', ART.play, invited ? `加入房間 ${invited}` : '開始玩', invited ? join : play),
    !invited && h('div', { class: 'row center' },
      last && pad('small', ART.again, last.kind === 'local' ? '繼續上次的遊戲' : `回到房間 ${last.code}`, () => resume(last)),
      pad('small family', ART.family, '開房間，和家人一起玩', () => go('host')),
      pad('small code', ART.key, '輸入房號', askCode))));
}

async function begin(kind, opt) {
  if (busy) return;
  busy = true;
  document.body.classList.add('busy');
  const s = new Session();
  session = s;
  shown = null;
  queue = [];
  bind(s);
  try {
    await s.open(kind, opt);
    if (s.online) history.replaceState(null, '', `#${s.code}`);
  } catch (e) {
    voice?.close();
    voice = null;
    session = null;
    toast(e.message, true);
    if (document.body.dataset.screen !== 'home') renderHome();
    return false;
  } finally {
    busy = false;
    document.body.classList.remove('busy');
  }
  return true;
}

/** 重新整理後回到原本的房間 */
async function resume(last) {
  const opt = { code: last.code, name: last.name, secret: last.secret };
  if (last.kind !== 'host') return begin(last.kind, opt);
  // 剛關掉的房號要幾秒才會釋出；一直被佔用代表有人接手了，就用來賓身分回去
  for (let k = 0; k < 4; k++) {
    if (await begin('host', opt)) return true;
    if (k < 3) await wait(1500);
  }
  return begin('guest', opt);
}

function bind(s) {
  const only = (fn) => (d) => { if (session === s) fn(d); };
  voice = null;
  s.on('peer', only(() => {
    if (!voice) {
      voice = new Voice(s);
      voice.addEventListener('change', () => { renderPlayers(); renderBar(); if (document.body.dataset.screen === 'lobby') renderLobby(); });
    }
    renderBar();
  }));
  s.on('welcome', only(() => {
    clock();
    fill($('log'));
    s.chat.forEach(addChat);
    queue = [];
    shown = s.game;
    if (s.game) enterGame(); else renderLobby();
  }));
  s.on('room', only(() => {
    clock();
    if (s.game) { renderPlayers(); if (!playing) renderAction(); } else renderLobby();
  }));
  s.on('game', only((d) => {
    clock();
    queue.push(d);
    if (document.body.dataset.screen !== 'game') enterGame();
    pump();
  }));
  s.on('chat', only((e) => { addChat(e); if (e.cid !== s.cid) notifyChat(e); }));
  s.on('lobby', only(() => { queue = []; shown = null; closeDialog(); renderLobby(); }));
  s.on('error', only((t) => { toast(t, true); renderAction(); }));
  s.on('status', only(renderLost));
  s.on('kicked', only(() => { exit(); toast('房主請你離開了房間', true); }));
}

function exit() {
  const s = session;
  session = null;
  shown = null;
  queue = [];
  hush();
  clearTimeout(promptTimer);
  document.body.classList.remove('sideopen');
  voice?.close();
  voice = null;
  s?.leave();
  playMusic(false);
  closeDialog();
  $('lost').hidden = true;
  history.replaceState(null, '', location.pathname + location.search);
  renderHome();
}

function clock() {
  const v = session.view;
  deadline = v.timed ? Date.now() + v.timeLeft : 0;
}

/* ---------- 大廳 ---------- */

function inviteLink() { return `${location.origin}${location.pathname}#${session.code}`; }

async function invite() {
  const url = inviteLink();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: '季風碼頭', text: `來玩季風碼頭，房號 ${session.code}`, url }); } catch { /* 使用者取消 */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('邀請網址已複製，貼給朋友就能加入');
  } catch {
    dialog(h('div', { class: 'stack' }, h('h2', {}, '邀請網址'), h('input', { type: 'text', readonly: true, value: url, onfocus: (e) => e.target.select() })));
  }
}

function pickToken(seat) {
  dialog(h('div', { class: 'stack' }, h('h2', {}, '選標記'),
    h('div', { class: 'tokens' }, Object.entries(TOKENS).map(([key, t]) => {
      const user = session.view.seats.find((s) => s.token === key && s.id !== seat.id);
      return h('button', { type: 'button', class: `pick ${seat.token === key ? 'on' : ''}`, disabled: !!user && !user.bot, onclick: () => { session.send({ t: 'seat', id: seat.id, token: key }); closeDialog(); } },
        pic(key), t.name);
    }))));
}

function renderLobby() {
  if (!session?.view) return;
  if (document.body.dataset.screen !== 'lobby') { screen('lobby'); scene.sync(null); renderBar(); }
  const v = session.view;
  const host = isHost();
  const full = v.seats.length >= MAX_PLAYERS;
  const set = v.settings;
  const change = (patch) => session.send({ t: 'rules', settings: { ...set, ...patch } });
  const watchers = v.members.filter((m) => !v.seats.some((s) => s.owner === m.cid));

  const seatRow = (s) => {
    const m = memberOf(s.owner);
    const canEdit = s.owner === session.cid || (host && s.bot);
    return h('li', { class: 'seat', style: { '--c': s.color }, 'data-cid': s.owner ?? '' },
      h('button', { type: 'button', class: 'pickbtn', disabled: !canEdit, 'aria-label': `${s.name} 的標記：${TOKENS[s.token].name}`, onclick: () => pickToken(s) }, pic(s.token)),
      canEdit
        ? h('input', { type: 'text', value: s.name, maxlength: 10, 'data-key': `n${s.id}`, 'aria-label': '玩家名字', onchange: (e) => session.send({ t: 'seat', id: s.id, name: e.target.value }) })
        : h('span', { class: 'who' }, s.name),
      h('span', { class: 'tag' }, s.bot ? '電腦' : s.owner === v.host ? (session.online ? '房主' : '') : m?.online ? (m.mic ? '開麥中' : '') : '離線'),
      (host || s.owner === session.cid) && h('button', { type: 'button', class: 'x', 'aria-label': `移除 ${s.name}`, onclick: () => (s.owner && s.owner !== session.cid && v.seats.filter((o) => o.owner === s.owner).length === 1
        ? session.send({ t: 'kick', cid: s.owner }) : session.send({ t: 'unseat', id: s.id })) }, icon('close')));
  };

  const select = (label, value, options, on) => h('label', { class: 'field' }, label,
    h('select', { disabled: !host, 'data-key': label, onchange: (e) => on(e.target.value) }, options.map(([val, text]) => h('option', { value: String(val), selected: String(val) === String(value) }, text))));
  const toggle = (label, key) => h('label', { class: 'check' }, h('input', { type: 'checkbox', disabled: !host, checked: set[key], 'data-key': key, onchange: (e) => change({ [key]: e.target.checked }) }), label);

  const add = (art, label, onclick) => h('button', { type: 'button', class: 'addbtn', 'aria-label': label, title: label, disabled: full, onclick }, h('b', {}, '＋'), h('img', { src: art, alt: '' }));
  fill($('lobby'),
    h('div', { class: 'panel stack' },
      h('header', { class: 'row' },
        h('button', { type: 'button', class: 'iconbtn', 'aria-label': '離開', onclick: exit }, icon('back')),
        h('h2', {}, session.online ? '等大家來' : '準備好了嗎')),
      session.online && h('div', { class: 'ticket invite' },
        h('div', {}, h('small', {}, '房號'), h('strong', { class: 'roomcode' }, v.code)),
        button([icon('link'), '邀請'], invite, 'red')),
      h('ul', { class: 'seats' }, v.seats.map(seatRow)),
      watchers.length > 0 && h('p', { class: 'hint' }, `觀戰：${watchers.map((m) => m.name).join('、')}`),
      h('div', { class: 'row' },
        host && add(ART.robot, '加一位電腦', () => session.send({ t: 'addbot' })),
        add(ART.person, '加一位用這支手機的玩家', () => session.send({ t: 'addlocal', name: `玩家${v.seats.length + 1}` })),
        !v.seats.some((s) => s.owner === session.cid) && button('我要玩', () => session.send({ t: 'sit' }), 'red', { disabled: full })),
      host
        ? h('div', { class: 'startrow' }, h('button', { type: 'button', class: 'kidbtn play', 'aria-label': '開始玩', disabled: v.seats.length < 2, onclick: () => session.send({ t: 'start' }) }, h('img', { src: ART.play, alt: '' })))
        : h('div', { class: 'startrow' }, h('div', { class: 'thinking' }, pic(v.seats.find((x) => x.owner === v.host)?.token, 'face big'), dots())),
      h('details', { class: 'rules', open: $('lobby').querySelector('details')?.open }, h('summary', {}, '調整'),
        h('div', { class: 'grid2' },
          select('玩幾季', set.rounds, [2, 3, 4, 5, 6, 7, 8, 10].map((n) => [n, `${n} 季`]), (val) => change({ rounds: Number(val) })),
          select('一開始的錢', set.startCash, [15, 24, 35, 50].map((n) => [n, money(n)]), (val) => change({ startCash: Number(val) })),
          select('思考時間', set.timer, [[0, '不限時'], [30, '30 秒'], [60, '60 秒'], [90, '90 秒']], (val) => change({ timer: Number(val) }))),
        h('div', { class: 'checks' }, toggle('顯示進港機率', 'odds'), toggle('海盜', 'pirates'), toggle('合股、開店、夜潮、獎盃', 'invest')))));
}

/* ---------- 遊戲畫面 ---------- */

function enterGame() {
  closeDialog();
  steps = [{ at: 'main' }];
  shown = shown ?? queue[0]?.state;
  screen('game');
  scene.sync(shown);
  playMusic(true);
  renderAll();
  if (shown.over) showResult(); else prompt();
}

function renderAll() {
  renderBar();
  renderPlayers();
  renderAction();
}

const SFX = { bid: 'card', flag: 'bell', weather: 'card', tide: 'step', food: 'card', seat: 'step', post: 'step', buy: 'buy', sell: 'coin', odd: 'coin', roll: 'dice', reroll: 'dice', move: 'tide', storm: 'storm', arrive: 'bell', gain: 'coin', late: 'pay', stake: 'buy', venture: 'build', loan: 'coin', repay: 'pay', lose: 'pay', raid: 'jail', robbed: 'jail', toll: 'pay', fight: 'dice', night: 'storm', dare: 'dice', goal: 'cheer', over: 'win' };
/** 依序播放收到的事件，播完才更新成最新狀態 */
async function pump() {
  if (playing) return;
  playing = true;
  clearTimeout(promptTimer);
  const mine = session;
  while (queue.length && session === mine) {
    const { state, events } = queue.shift();
    const rush = document.hidden || queue.length > 2;
    if (shown?.over && !state.over) { closeDialog(); shown = state; scene.sync(state); renderPlayers(); } // 再玩一局
    if (!shown || actor(shown) !== actor(state) || shown.phase !== state.phase || events.some((e) => e.t === 'turn' || ['food', 'loan', 'repay'].includes(e.t))) steps = [{ at: 'main' }];
    renderAction();
    let mineGain = 0;
    const cash = Object.fromEntries((shown ?? state).players.map((p) => [p.id, p.cash]));
    for (const e of events) {
      if (session !== mine || !session.game) break;
      const line = describe(e, (id) => playerOf(state, id)?.name ?? '');
      if (line) addLog(line, e);
      if (e.t === 'turn') markTurn(e.id);
      if (e.t === 'gain' && isMine(e.id)) mineGain += e.amount;
      if (rush) continue;
      sfx(e.t === 'weather' && e.weather === 'bagyo' ? 'storm' : SFX[e.t]);
      bumpCash(e, cash);
      show(e, state);
      speak(e, events);
      const anim = scene.play(e, state);
      if ((e.t === 'goal' || (['dare', 'fight'].includes(e.t) && e.ok)) && isMine(e.id)) wait(e.t === 'goal' ? 0 : eventMs(e) - 200).then(() => { if (session === mine) celebrate(); });
      await Promise.all([anim, wait(e.t === 'turn' || e.t === 'over' ? 0 : eventMs(e))]);
    }
    if (session !== mine || !session.game) break;
    const before = shown && actor(shown);
    shown = state;
    // 舵手還在決定時，骰子要留在船上
    if (state.phase !== 'helm' || rush) scene.sync(state);
    renderPlayers();
    const now = actor(state);
    if (now && now !== before && isMine(now) && !seatOf(now).auto) sfx('turn');
    if (mineGain >= 12 && !rush) celebrate();
    if (state.over) { say('玩完了！好棒！'); celebrate(60); showResult(); }
  }
  playing = false;
  if (session !== mine) { if (queue.length) pump(); return; }
  if (session?.game) { renderAction(); prompt(); }
}

/** 大事用說的，不識字也知道發生什麼 */
function speak(e, events) {
  if (e.t === 'weather') say(`${WEATHER[e.weather].name}！`);
  if (e.t === 'raid') say('海盜來了！');
  if (e.t === 'arrive') say(events.some((x) => x.t === 'gain' && isMine(x.id) && x.ship === e.ship) ? '到了！好多金幣！' : '到了！');
  if (e.t === 'goal' && isMine(e.id)) say('你拿到獎盃了！');
}

/** 輪到自己時念出問題，太久沒動再提醒，最多三次 */
let promptTimer;
function prompt(times = 3) {
  clearTimeout(promptTimer);
  const id = myTurn();
  if (!id || !times) return;
  say(view(shown, id, steps.at(-1), () => {}).say);
  promptTimer = setTimeout(prompt, 12000, times - 1);
}

/** 灑金幣慶祝 */
function celebrate(n = 28) {
  sfx('cheer');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = h('div', { class: 'coins', 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('i', { style: { '--x': `${Math.random() * 100}vw`, '--d': `${Math.random() * 0.6}s`, '--r': `${Math.random() * 720 - 360}deg`, '--s': `${0.6 + Math.random() * 0.8}` } })));
  document.body.append(box);
  setTimeout(() => box.remove(), 3200);
}

function bumpCash(e, cash) {
  const n = { flag: -e.amount, gain: e.amount, seat: -e.cost, buy: -e.cost, sell: e.gain, odd: e.gain, post: (e.gain ?? 0) - (e.cost ?? 0), stake: -e.amount, venture: -e.cost, loan: e.amount, repay: -e.amount, lose: -e.amount, toll: -Math.min(cash[e.id] ?? 0, e.amount), goal: e.amount }[e.t];
  if (!n) return;
  cash[e.id] += n;
  const row = $('players').querySelector(`[data-id="${e.id}"]`);
  if (!row) return;
  row.querySelector('.cash').textContent = cash[e.id];
  row.append(h('span', { class: `delta ${n > 0 ? 'up' : 'down'}`, onanimationend: (ev) => ev.target.remove() }, `${n > 0 ? '+' : ''}${n}`));
}

let cardTimer;
/** 畫面中間跳出一張圖：誰、做了什麼、多少錢 */
function show(e, state) {
  let body = null;
  if (e.t === 'prices') {
    body = h('div', { class: 'did prices' }, Object.keys(GOODS).map((g) => {
      const d = e.after[g] - e.before[g];
      return h('span', { style: { '--c': GOODS[g].color } }, h('img', { src: ART[g], alt: GOODS[g].name }), h('b', {}, String(e.after[g])), h('i', { class: d > 0 ? 'up' : d < 0 ? 'down' : '' }, d > 0 ? '▲' : d < 0 ? '▼' : '－'));
    }));
  } else {
    const it = picture(e, state);
    if (!it) return;
    const p = e.id && playerOf(state, e.id);
    body = h('div', { class: `did ${['goal', 'arrive', 'weather'].includes(e.t) || e.ok ? 'grand' : ''}` }, p && face(p), h('span', { class: 'what', style: { '--c': it[1] } }, h('img', { src: it[0], alt: '' })), it[2]);
  }
  fill($('card'), body);
  clearTimeout(cardTimer);
  cardTimer = setTimeout(() => fill($('card')), eventMs(e) + (e.t === 'prices' ? 1800 : 350));
}

const goodDot = (g) => h('span', { class: 'good', style: { '--g': GOODS[g].color }, title: GOODS[g].name }, GOODS[g].short);

const face = (p, cls = '') => h('img', { class: `face ${cls}`, src: TOKEN_ART[p.token], alt: p.name, style: { '--c': p.color } });
const dots = () => h('span', { class: 'dots', role: 'img', 'aria-label': '等一下' }, h('i'), h('i'), h('i'));

function weatherCard(key) {
  const w = WEATHER[key];
  return h('div', { class: 'fact' }, h('img', { src: ART[key], alt: '' }), h('div', {}, h('strong', {}, w.name), h('p', {}, w.desc)));
}

function markTurn(id) {
  for (const el of $('players').querySelectorAll('.kidp')) el.classList.toggle('turn', el.dataset.id === id);
}

function renderPlayers() {
  if (!shown || !session?.view) return;
  const turn = actor(shown);
  const list = [...shown.players].sort((a, b) => isMine(b.id) - isMine(a.id)); // 自己排第一個
  fill($('players'), list.map((p) => {
    const seat = seatOf(p.id);
    const m = memberOf(seat?.owner);
    const away = !seat?.bot && (seat?.auto || (m && !m.online));
    return h('button', { type: 'button', class: `kidp ${p.id === turn ? 'turn' : ''} ${isMine(p.id) ? 'me' : ''} ${away ? 'away' : ''}`, 'data-id': p.id, 'data-cid': seat?.owner ?? '', 'aria-label': `${p.name}，${p.cash} 元${away ? '，不在' : ''}`, onclick: () => showPlayer(p.id) },
      face(p), p.id === shown.first && shown.weather && h('img', { class: 'first', src: ART.flag, alt: '先手' }), h('span', { class: 'purse' }, h('i', { class: 'gold' }), h('b', { class: 'cash' }, String(p.cash))));
  }), h('div', { class: 'when', role: 'img', 'aria-label': `第 ${shown.round} 季，共 ${shown.settings.rounds} 季，第 ${shown.tide} 次漲潮前` },
    shown.weather && h('img', { src: ART[shown.weather], alt: '' }), Array.from({ length: shown.settings.rounds }, (_, k) => h('i', { class: k + 1 < shown.round ? 'past' : k + 1 === shown.round ? 'now' : '' }))));
}

/* ---------- 下方：一次一件事 ---------- */

const send = (id, action) => { clearTimeout(promptTimer); hush(); session.send({ t: 'act', seat: id, action }); };

/** 現在輪到自己操作，就回傳角色 id */
function myTurn() {
  if (playing || !shown || shown.over || !session?.game) return null;
  const id = actor(shown);
  return isMine(id) && !seatOf(id).auto ? id : null;
}
/** 走到下一步；swap 代表留在同一層，例如改張數 */
function go(step, swap = false) {
  if (swap) steps.pop();
  steps.push(step);
  renderAction();
  if (!swap) prompt();
}
function back() {
  steps.pop();
  if (!steps.length) steps = [{ at: 'main' }];
  renderAction();
  prompt();
}

function renderAction() {
  const el = $('action');
  if (!session?.game || !shown) return;
  if (playing) { fill(el); return; }
  const timer = h('i', { class: 'timer', id: 'timer' });
  const id = myTurn();
  if (shown.over) {
    fill(el, h('div', { class: 'ask' }, h('button', { type: 'button', class: 'kidbtn small', 'aria-label': '看結果', onclick: showResult }, h('img', { src: ART.crown, alt: '' }))));
  } else if (!id) {
    const mine = session.view.seats.filter((x) => x.owner === session.cid && x.auto);
    fill(el, h('div', { class: 'ask' }, timer, mine.length > 0
      ? h('button', { type: 'button', class: 'kidbtn small', 'aria-label': '我回來了', onclick: () => mine.forEach((x) => session.send({ t: 'auto', seat: x.id, on: false })) }, h('img', { src: ART.hand, alt: '' }))
      : h('div', { class: 'thinking' }, face(playerOf(shown, actor(shown)), 'big'), dots())));
  } else {
    const main = shown.phase === 'act' && steps.length === 1;
    const v = view(shown, id, steps.at(-1), go);
    const pal = session.view.seats.filter((x) => x.owner === session.cid).length > 1 && face(playerOf(shown, id)); // 同機輪流時提醒換誰
    const n = v.tiles.length;
    fill(el, h('div', { class: 'ask mine', 'data-step': shown.phase === 'act' ? steps.at(-1).at : shown.phase }, timer,
      h('header', {},
        main && h('button', { type: 'button', class: 'round', 'aria-label': '更多', onclick: () => go({ at: 'more' }) }, h('span', { class: 'plus' }, '＋')),
        shown.phase === 'act' && !main && h('button', { type: 'button', class: 'round', 'aria-label': '回上一步', onclick: back }, icon('back')),
        h('button', { type: 'button', class: 'question', onclick: () => explain(v.info) }, pal, h('span', {}, v.ask)),
        h('button', { type: 'button', class: 'round star', 'aria-label': '幫我選', title: '幫我選', onclick: () => { fill(el); send(id, decide(shown, id)); } }, h('img', { src: ART.star, alt: '' }))),
      v.top,
      n > 0 && h('div', { class: `tiles ${n > 4 ? 'many' : ''}`, style: { '--n': n > 6 ? 4 : n > 4 ? 3 : n } }, v.tiles.map((t) => h('button', {
        type: 'button', class: `tile ${t.cls ?? ''}`, disabled: !!t.off, 'aria-label': t.cap || v.ask, style: { '--c': t.color },
        onclick: () => { if (t.to) go(t.to); else { fill(el); send(id, t.act); } },
      }, h('img', { class: 'pic', src: t.art, alt: '' }), t.cap && h('strong', {}, t.cap), t.sub && h('span', { class: 'sub' }, t.sub), t.badge && h('b', { class: 'count' }, String(t.badge)))))));
  }
  layout();
}

/** 點問題那一行，看這一步的說明 */
function explain(info = {}) {
  if (info.ship) showShip(info.ship);
  else if (info.good) showGood(info.good);
  else if (info.post) showPost(info.post);
  else if (info.shop) dialog(h('div', { class: 'stack' }, h('h2', {}, VENTURES[info.shop].name), h('p', {}, VENTURES[info.shop].desc), h('p', { class: 'note' }, VENTURES[info.shop].note)));
  else if (info.food) dialog(h('div', { class: 'stack' }, h('h2', {}, FOODS[info.food].name), h('p', {}, FOODS[info.food].desc), h('p', { class: 'note' }, FOODS[info.food].note)));
  else if (info.pirate) showPirate();
  else if (info.weather) dialog(h('div', { class: 'stack' }, h('h2', {}, '這季的天氣'), h('p', {}, '搶到旗子的人從這三種選一種，而且先行動。'), shown.forecasts.map(weatherCard)));
  else showRules();
}

setInterval(() => {
  const t = $('timer');
  if (!t || !session?.view) return;
  const rest = deadline - Date.now();
  const total = (session.view.settings.timer || 1) * 1000;
  t.style.width = deadline ? `${Math.max(0, Math.min(100, (rest / total) * 100))}%` : '0';
  t.classList.toggle('hurry', rest < 10000);
}, 250);

/* ---------- 視窗：船、地點、貨物、玩家、結果 ---------- */

function showShip(key) {
  const x = shipOf(shown, key);
  const s = SHIPS[key];
  dialog(h('div', { class: 'stack' }, h('div', {}, h('h2', {}, s.name), h('p', { class: 'hint' }, s.tag)),
    h('div', { class: 'row wrap' }, '骰子', h('span', { class: 'faces' }, s.die.map((n) => h('i', {}, String(n))))),
    h('p', {}, goodDot(x.good), ` 載著${GOODS[x.good].from}來的${GOODS[x.good].name}，`, x.rank !== null ? `第 ${x.rank + 1} 個進港。` : `在第 ${x.pos} 格，${x.pos < BAR ? '還在海灣' : '已經進河'}。`),
    x.rank === null && shown.weather && shown.settings.odds && h('p', {}, `進港機率 ${Math.round(chance(shown, key) * 100)}%`),
    x.stakes.length > 0 && h('p', { class: 'hint' }, '合股：', x.stakes.map((q) => `${nameOf(q.by)} ${money(q.amount)}×${q.mult}`).join('、')),
    h('p', { class: 'hint' }, `越晚上船越貴。第一個進港的船員每人多領 ${RANK_BONUS[0]}，第二個多領 ${RANK_BONUS[1]}。`),
    h('p', { class: 'note' }, s.note)));
}

function showPost(key) {
  const p = POSTS[key];
  dialog(h('div', { class: 'stack' }, h('h2', {}, p.name), h('p', {}, p.desc), key === 'quiapo' && shown.tide > 0 && h('p', {}, `現在猜中拿 ${money(quiapoPay(shown.tide))}`),
    shown.posts[key]?.length > 0 && h('p', { class: 'hint' }, `已經在這裡：${shown.posts[key].map((q) => nameOf(q.by)).join('、')}`), h('p', { class: 'note' }, p.note)));
}

function showGood(g) {
  const x = shown.ships.find((q) => q.good === g);
  dialog(h('div', { class: 'stack' }, h('h2', {}, goodDot(g), ' ', GOODS[g].name), h('p', { class: 'hint' }, `產地：${GOODS[g].from}・現價 ${money(shown.prices[g])}`),
    h('div', { class: 'bigspark' }, spark(shown.history[g], GOODS[g].color, 300, 90)),
    h('p', {}, h('b', {}, GOODS[g].trait), `・每張股息 ${GOODS[g].div}`),
    h('p', {}, x ? `這季由${SHIPS[x.key].name}載運，進港會漲，沒趕上會跌。` : '這季沒有船載，季末會漲 1。'),
    h('p', { class: 'note' }, GOODS[g].note),
    h('p', {}, '持有：', shown.players.map((p) => `${p.name} ${p.shares[g]}`).join('、'))));
}

function showPirate() {
  dialog(h('div', { class: 'stack' }, h('h2', {}, '海盜'), h('p', {}, '漲潮後停在紅圈那兩格的船會被攔下，由船上職位最高的人決定付錢或迎戰。空船會被趕退 1 格。每次漲潮後海盜會換位置，颱風天不出海。'), h('p', { class: 'note' }, PIRATE_NOTE)));
}

function showPlayer(id) {
  const p = playerOf(shown, id);
  const cid = seatOf(id)?.owner;
  const r = score(shown, id);
  const pref = voice && cid && cid !== session.cid ? voice.pref(cid) : null;
  dialog(h('div', { class: 'stack' },
    h('div', { class: 'row' }, pic(p.token, 'token big'), h('div', {}, h('h2', {}, p.name), h('p', { class: 'hint' }, `現金 ${money(r.cash)}・股票 ${money(r.goods)}・大股東 ${money(r.bonus)}${r.estate ? `・產業 ${money(r.estate)}` : ''}${r.debt ? `・借款 -${money(r.debt)}` : ''}`))),
    h('p', {}, h('b', {}, `目前總資產 ${money(r.total)}`)),
    h('div', { class: 'row wrap' }, Object.keys(GOODS).map((g) => h('span', { class: 'pricebox' }, goodDot(g), h('b', {}, `${p.shares[g]} 張`), majority(shown, g).includes(id) && h('i', { class: 'up' }, '最多')))),
    Object.keys(p.ventures).length > 0 && h('p', {}, '開的店：', Object.entries(p.ventures).map(([k, n]) => `${VENTURES[k].name}${n > 1 ? '（大）' : ''}`).join('、')),
    h('div', { class: 'row wrap' }, p.food.length ? p.food.map((f) => h('span', { class: 'food' }, h('img', { src: FOOD_ART[f], alt: '' }), FOODS[f].name)) : h('span', { class: 'hint' }, '點心都吃完了')),
    pref && h('div', { class: 'voicepref' },
      h('label', { class: 'field' }, `對方的音量${voice.connected(cid) ? '' : '（語音連接中）'}`,
        h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: pref.volume, oninput: (e) => voice.setPref(cid, { volume: Number(e.target.value) }) })),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: pref.muted, onchange: (e) => voice.setPref(cid, { muted: e.target.checked }) }), '不聽這個人'))));
}

function showResult() {
  const s = shown;
  if (!s?.over) return;
  const { winners } = s.over;
  const list = ranking(s);
  const top = Math.max(1, list[0].total);
  const pad = (cls, art, label, onclick) => h('button', { type: 'button', class: `kidbtn ${cls}`, 'aria-label': label, onclick }, h('img', { src: art, alt: '' }));
  dialog(h('div', { class: 'result' },
    h('div', { class: 'podium' }, list.map((r) => {
      const p = playerOf(s, r.id);
      return h('div', { class: winners.includes(p.id) ? 'win' : '' }, winners.includes(p.id) && h('img', { class: 'crown', src: ART.crown, alt: '第一名' }), face(p, 'big'),
        h('div', { class: 'pile', 'aria-hidden': 'true' }, Array.from({ length: Math.max(1, Math.round((r.total / top) * 10)) }, () => h('i', { class: 'gold' }))), h('b', {}, String(r.total)));
    })),
    h('div', { class: 'row center' }, pad('small home', ART.home, '回首頁', exit), isHost() && pad('again', ART.again, '再玩一次', () => { closeDialog(); session.send({ t: 'again' }); })),
    h('details', {}, h('summary', {}, '明細'), h('ol', {}, list.map((r) => h('li', { style: { '--c': playerOf(s, r.id).color } }, h('b', {}, nameOf(r.id)), ` ${titleOf(s, r.id)}`,
      h('small', {}, `現金 ${r.cash}・股票 ${r.goods + r.bonus}${r.estate ? `・店 ${r.estate}` : ''}${r.debt ? `・借款 −${r.debt}` : ''}`)))))));
}

function showRules() {
  dialog(h('div', { class: 'stack prose' },
    h('h2', {}, '怎麼玩'),
    h('ol', { class: 'steps' }, h('li', {}, '選一艘船坐上去，或去岸上、買股票。'), h('li', {}, '船自己擲骰子往前跑，小心海盜！'), h('li', {}, '船到碼頭就拿金幣，股票也會漲。'), h('li', {}, '錢加股票最多的人贏。')),
    h('div', { class: 'fact' }, h('img', { src: ART.star, alt: '', style: { background: 'var(--yellow)' } }), h('p', {}, '不知道選什麼，就按星星，它會幫你選。')),
    h('div', { class: 'fact' }, h('b', { class: 'plus' }, '＋'), h('p', {}, '點心、合股、開店、借錢、打工和獎盃都在這裡。')),
    h('details', {}, h('summary', {}, '完整規則'),
    h('p', {}, '每個航季有四艘船載著不同的貨，從馬尼拉灣口出發，要在三次漲潮內開進帕西格河，抵達比農多碼頭。你靠買股票、船員工錢、岸上工作和投資賺錢，最後總資產最高的人獲勝。'),
    h('h3', {}, '一個航季'),
    h('ol', {},
      h('li', {}, h('b', {}, '搶領航旗：'), '每人喊價一次。得標的人付錢，從三張天氣選一張，這季也先行動。'),
      h('li', {}, h('b', {}, '安排人手：'), '每次漲潮前，每人輪流做一件事：上船、去岸上工作、買賣一張股票，或打零工。'),
      h('li', {}, h('b', {}, '漲潮：'), '每艘船擲自己的骰子前進。船上的舵手看完點數，可以重擲，每季一次。'),
      h('li', {}, h('b', {}, '結算：'), '三次漲潮後，照進港順序，股價漲 3、2、1、1。沒進港跌 2，沒有船載的貨漲 1。有些股票個性不同，漲跌會多一點或少一點。')),
    h('h3', {}, '股票'),
    h('p', {}, `六種貨各有一支股票，一次可以買賣 1 到 ${LOT} 張。貨船進港時，每張股票馬上發股息。`),
    h('p', {}, '缺錢可以拿股票抵押借錢：', `一筆 ${LOAN.cash}，每季利息 ${LOAN.interest}，最多 ${LOAN.max} 筆，計分時扣掉。每筆要抵押 1 張股票，還錢前不能賣。`),
    h('ul', {}, Object.values(GOODS).map((g) => h('li', {}, h('b', {}, g.name), `：${g.trait}`))),
    h('h3', {}, '海盜'),
    h('p', {}, '第二次漲潮開始，海盜守住紅圈裡的兩格。漲潮後停在那裡的船會被攔下，船上職位最高的人選擇付保護費或迎戰。船員越多勝率越高。每次漲潮，海盜要的錢和戰利品都會變多。'),
    h('h3', {}, '投資'),
    h('ul', {}, h('li', {}, h('b', {}, '合股：'), '出錢投資一艘船，倍率在投資當下鎖定，進港拿回倍數獎金，沒進港全賠。'),
      h('li', {}, h('b', {}, '開店：'), '每間全場只有一間，每季收錢。擴建後收入加倍，結束時拿回一半成本。'),
      h('li', {}, h('b', {}, '夜潮：'), `三次漲潮後，離碼頭 ${NIGHT.reach} 格內的船可以再冒險擲一次，或下錨拿 ${NIGHT.anchor}。`),
      h('li', {}, h('b', {}, '獎盃：'), '每局四項，第一個達成的人拿獎金。')),
    h('h3', {}, '船員'),
    h('ul', {}, Object.values(ROLES).map((r) => h('li', {}, h('b', {}, `${r.name}（${money(r.cost)}）`), `：${r.desc}`))),
    h('p', {}, `每過一次漲潮，上船要多付 1。船沒進港就領不到錢。頭兩艘進港的船員每人多領 ${RANK_BONUS[0]} 和 ${RANK_BONUS[1]}。`),
    h('h3', {}, '河口的沙洲'),
    h('p', {}, '船第一次開進河口會被沙洲擋掉 1 格，只有平底的卡斯科駁船不受影響。'),
    h('h3', {}, '岸上'),
    h('ul', {}, Object.values(POSTS).map((p) => h('li', {}, h('b', {}, `${p.name}（${p.cost ? money(p.cost) : '免費'}）`), `：${p.desc}`))),
    h('h3', {}, '點心'),
    h('p', {}, '每人有三份點心，各能用一次。吃點心不算一件事，一回合限一份。'),
    h('ul', {}, Object.values(FOODS).map((f) => h('li', {}, h('b', {}, f.name), `：${f.desc}`))),
    h('h3', {}, '最後計分'),
    h('p', {}, `現金加上股票市值。每種股票持有最多的人再領 ${MAJORITY}，平手就平分。每種股票只有 ${SUPPLY} 張。`),
    h('h3', {}, '一起玩'),
    h('p', {}, '點海灣裡的船和建築，可以直接派人過去。按右上角的麥克風就能講話，快捷鍵是 M。斷線的人回到同一個網址就能接著玩，離線時由電腦代打；房主離線時，其他人可以接手主持。'))), { wide: true });
}

function showBook() {
  const list = (title, items) => [h('h3', {}, title), h('dl', {}, items.map((x) => [h('dt', {}, x.name, x.local && h('em', { lang: 'tl' }, ` ${x.local}`)), h('dd', {}, x.note)]))];
  dialog(h('div', { class: 'stack prose' }, h('h2', {}, '馬尼拉小百科'),
    h('p', {}, '遊戲的舞台是十九世紀後半的馬尼拉。1834 年港口正式開放自由貿易，各省的農產沿海運來，再由小船送進帕西格河。'),
    list('地方', Object.values(POSTS)), list('船', Object.values(SHIPS)), list('貨物', Object.values(GOODS)), list('風和水', Object.values(WEATHER)), list('點心', Object.values(FOODS)), list('店', Object.values(VENTURES)), h('h3', {}, '海盜'), h('p', {}, PIRATE_NOTE),
    h('p', { class: 'hint' }, '河上的西班牙橋連接王城區和比農多，最早的橋 1630 年啟用，1914 年洪水沖壞後拆除，由旁邊的瓊斯橋取代。'),
    h('p', { class: 'hint' }, '規則、數值和航季都是遊戲設計，不是史實。資料來源列在專案的 docs/sources.md。')), { wide: true });
}

/* ---------- 工具列與語音 ---------- */

async function toggleMic() {
  if (!voice) return;
  try { await voice.setMic(!voice.micOn); } catch (e) { toast(e.message, true); }
}

function renderBar() {
  const at = document.body.dataset.screen;
  const ib = (name, label, onclick, cls = '', extra = []) => h('button', { type: 'button', class: `iconbtn ${cls}`, 'aria-label': label, title: label, onclick }, icon(name), extra);
  fill($('bar'),
    voice && session?.online && at !== 'home' && h('button', { type: 'button', id: 'mic', class: `mic ${voice.micOn ? 'on' : ''}`, 'aria-pressed': String(voice.micOn), title: '快捷鍵 M', onclick: toggleMic }, icon(voice.micOn ? 'mic' : 'micoff'), h('span', {}, voice.micOn ? '說話中' : '開麥克風')),
    at === 'game'
      ? ib('menu', '選單', showMenu, '', unread ? h('b', { class: 'badge' }, String(Math.min(unread, 99))) : [])
      : [ib(isMuted() ? 'mute' : 'sound', isMuted() ? '打開音效' : '關閉音效', () => { setMuted(!isMuted()); hush(); renderBar(); }), ib('help', '怎麼玩', showRules)]);
}

function showMenu() {
  const it = (ic, text, fn) => button([icon(ic), text], () => { closeDialog(); fn(); }, 'ghost');
  dialog(h('div', { class: 'stack menu' },
    it('help', '怎麼玩', showRules), it('chat', `紀錄和聊天${unread ? `（${unread}）` : ''}`, toggleSide), it('book', '小百科', showBook),
    it('music', isMusicOn() ? '關音樂' : '開音樂', () => setMusic(!isMusicOn())),
    it(isMuted() ? 'mute' : 'sound', isMuted() ? '開聲音' : '關聲音', () => { setMuted(!isMuted()); hush(); }),
    it('camera', '鏡頭歸位', () => scene.reframe()), it('exit', '離開', leaveMenu)));
}

function leaveMenu() {
  dialog(h('div', { class: 'stack' }, h('h2', {}, '要離開嗎？'),
    h('p', {}, session.online ? (isHost() ? '你是房主。離開後，其他人可以按「由我接手」繼續玩。' : '離開後由電腦接手你的角色。') : '離開後這局就不會保留。'),
    h('div', { class: 'row end wrap' }, button('繼續玩', closeDialog, 'ghost'),
      isHost() && button('重新開始', () => { closeDialog(); session.send({ t: 'lobby' }); }),
      button('離開', exit, 'red'))));
}

function speakingLoop() {
  if (voice && session?.view) {
    for (const el of document.querySelectorAll('[data-cid]')) {
      const { cid } = el.dataset;
      const loud = cid ? voice.level(cid) : 0;
      el.classList.toggle('talking', loud > 0.08);
    }
    $('mic')?.style.setProperty('--level', voice.level(session.cid).toFixed(2));
  }
  setTimeout(speakingLoop, 120);
}

addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.key === 'm' || e.key === 'M') toggleMic();
  if (e.key === 'Escape' && steps.length > 1 && !$('dialog').open && myTurn()) back();
});

/* ---------- 紀錄和聊天 ---------- */

function pushLine(el) {
  const log = $('log');
  const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  log.append(el);
  while (log.children.length > 200) log.firstChild.remove();
  if (stick) log.scrollTop = log.scrollHeight;
}

function addLog(text, e) {
  if (e.t === 'round') pushLine(h('div', { class: 'line round' }, text));
  else pushLine(h('div', { class: 'line' }, text));
}

function addChat(e) {
  pushLine(h('div', { class: 'line say', style: { '--c': e.color ?? '#6b8a90' } }, h('b', {}, e.name), e.text));
}

function notifyChat(e) {
  sfx('chat');
  if (document.body.classList.contains('sideopen')) return;
  if (document.body.dataset.screen === 'game') { unread++; renderBar(); }
  toast(`${e.name}：${e.text}`);
}

function toggleSide() {
  document.body.classList.toggle('sideopen');
  unread = 0;
  renderBar();
  $('log').scrollTop = $('log').scrollHeight;
}

$('chat').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('chat-input').value.trim();
  if (!text || !session) return;
  session.send({ t: 'chat', text });
  $('chat-input').value = '';
});
fill($('quick'), QUICK.map((q) => h('button', { type: 'button', class: 'chip', onclick: () => session?.send({ t: 'chat', text: q }) }, q)));
$('side-x').addEventListener('click', toggleSide);

/* ---------- 斷線 ---------- */

function renderLost() {
  const lost = session?.status === 'lost' && !!session.view;
  $('lost').hidden = !lost;
  if (!lost) return;
  const take = button('由我接手當房主', async () => {
    take.disabled = true;
    try {
      await session.takeover();
      toast('你現在是房主，其他人會自動連回來');
    } catch (e) {
      toast(e.message, true);
      renderLost();
    }
  }, 'red');
  fill($('lost'), h('div', { class: 'panel stack' }, h('h2', {}, '和房主失去連線'),
    h('p', {}, '正在自動重新連線。如果房主不會回來了，可以由你接手，遊戲會從現在的進度繼續。'),
    h('div', { class: 'row wrap' }, take, button('離開', exit, 'ghost'))));
}

/* ---------- 啟動 ---------- */

async function boot() {
  // 3D 牌子上的字畫一次就定了，所以先等字型，最多等兩秒
  const words = [...Object.values(POSTS), ...Object.values(GOODS)].map((x) => x.name + (x.short ?? '')).join('') + '進港0123456789/ ';
  await Promise.race([document.fonts?.load('64px "Cactus Classical Serif"', words).catch(() => {}), wait(2000)]);
  try {
    scene = new HarborScene($('board'));
  } catch (e) {
    console.error(e);
    screen('home');
    fill($('home'), h('div', { class: 'hero' }, h('h1', {}, '季風碼頭'), h('p', { class: 'lead' }, '這個瀏覽器沒有開啟 3D 繪圖（WebGL），所以不能顯示海灣。請更新瀏覽器，或在設定裡打開硬體加速後再試一次。')));
    return;
  }
  scene.onPick = (p) => {
    if (!shown || document.body.dataset.screen !== 'game') return;
    // 輪到自己安排時，點船或建築就直接走到那一步
    if (myTurn() && shown.phase === 'act') {
      const ok = (at) => view(shown, actor(shown), { at }, go).tiles.find((t) => !t.off && (t.to?.ship ?? t.to?.post) === (p.ship ?? p.post));
      const t = (p.ship && ok('ship')) || (p.post && ok('shore'));
      if (t) { steps = [{ at: 'main' }]; go(t.to); return; }
    }
    if (p.ship) showShip(p.ship); else if (p.pirate) showPirate(); else showPost(p.post);
  };
  renderHome();
  speakingLoop();
  const last = lastSession();
  const invited = invitedCode(location.hash);
  if (last?.sameTab && (!invited || invited === last.code)) resume(last);
}
addEventListener('hashchange', () => { if (!session) renderHome(); });
boot();
