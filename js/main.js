// 進入點：把連線（Session）、語音（Voice）、海灣（HarborScene）和介面接在一起。

import {
  GOODS, SHIPS, SHIP_KEYS, ROLES, POSTS, WEATHER, FOODS, TOKENS, MODES, MAX_PLAYERS, GOAL, BAR, TIDES, ODD_PAY, RANK_BONUS, SUPPLY, MAJORITY,
  STAKES, LOAN, NIGHT, VENTURES, GOALS, PIRATE, PIRATE_NOTE, BETS, LOT,
} from './data.js';
import {
  actor, phase, playerOf, shipOf, seatCost, postCost, postOpen, quiapoPay, left, chance, advance, ranking, score, majority,
  oddsOf, raidStakes, dareChance, fightChance, canVenture, ventureCost, ownerOf, titleOf,
} from './engine.js';
import { Session, lastSession, cleanCode } from './session.js';
import { Voice } from './voice.js';
import { HarborScene } from './scene.js';
import { TOKEN_ART, FOOD_ART } from './art.js';
import { eventMs } from './timing.js';
import { describe } from './log.js';
import { h, fill, icon, money, spark } from './dom.js';
import { advise } from './bot.js';
import { KID_ART } from './art.js';
import { KID_SHIPS } from './kid.js';
import { kidPlayers, kidPanel, kidResult, say, hush } from './kid-ui.js';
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
let tab = 'ship'; // 行動面板目前的分頁
let picking = null; // 還要再選一樣東西的動作，例如猜哪艘船
let pickedShip = null; // 手機上選中的船
let adult = false; // 首頁顯示大人的選單
let lot = 1; // 股市一次買賣幾張
let advice = null; // 軍師建議
let peek = false; // 沒輪到自己時也打開面板看船況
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
  if (!d.open) d.showModal();
  return d;
}
const closeDialog = () => { if ($('dialog').open) $('dialog').close(); };
$('dialog').addEventListener('click', (e) => { if (e.target === $('dialog')) closeDialog(); });

/** 手機：直拿或橫拿都算 */
const isCompact = () => innerWidth <= 700 || innerHeight <= 500;
let compact = isCompact();

function layout() {
  const kid = document.body.dataset.screen === 'game' && !!shown?.kid;
  document.body.classList.toggle('kid', kid);
  const w = innerWidth;
  const was = compact;
  compact = isCompact();
  document.body.classList.toggle('compact', compact);
  document.body.classList.toggle('wide', compact && w > innerHeight);
  if (!scene) return;
  scene.follow = compact;
  if (was !== compact && session?.game && shown) renderAll();
  const at = document.body.dataset.screen;
  if (at !== 'game') scene.setInsets(w > 900 ? { left: w * 0.4, right: 0, top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: innerHeight * 0.55 });
  else if (kid) {
    scene.follow = true;
    scene.setInsets(compact && w > innerHeight ? { left: 0, right: 250, top: 70, bottom: 0 } : { left: 0, right: 0, top: 84, bottom: 220 });
  } else if (compact) {
    const p = $('action').firstElementChild?.offsetHeight ?? 200;
    scene.setInsets(w > innerHeight ? { left: 132, right: Math.min(340, w * 0.46) + 8, top: 50, bottom: 0 } : { left: 0, right: 0, top: 142, bottom: Math.min(p + 12, innerHeight * 0.56) });
  } else if (w > 1020) scene.setInsets({ left: 236, right: 310, top: 62, bottom: Math.min(400, innerHeight * 0.45) });
  else if (w > innerHeight) scene.setInsets({ left: 170, right: 320, top: 44, bottom: 0 });
  else scene.setInsets({ left: 0, right: 0, top: 170, bottom: innerHeight * 0.47 });
}
addEventListener('resize', layout);

/* ---------- 首頁 ---------- */

function savedName() { try { return localStorage.getItem('wharf.name') ?? ''; } catch { return ''; } }

function renderHome() {
  screen('home');
  scene?.sync(null);
  const invited = cleanCode(location.hash.slice(1));
  const last = lastSession();
  const name = h('input', { type: 'text', id: 'name', maxlength: 10, value: savedName(), placeholder: '例如：阿明', 'data-key': 'name' });
  const code = h('input', { type: 'text', id: 'code', maxlength: 5, value: invited, placeholder: '房號', class: 'code', 'aria-label': '房號', autocapitalize: 'characters', autocomplete: 'off' });
  code.addEventListener('input', () => { code.value = cleanCode(code.value); });
  const go = (kind, opt = {}) => {
    const n = name.value.trim() || '船客';
    try { localStorage.setItem('wharf.name', name.value.trim()); } catch { /* 不存也沒關係 */ }
    return begin(kind, { name: n, ...opt });
  };
  // 單機先放兩位電腦，按「開航」就能玩
  const solo = async () => { if (await go('local')) { session.send({ t: 'addbot' }); session.send({ t: 'addbot' }); session.send({ t: 'mode', mode: 'quick' }); } };
  /** 一鍵開始：不用填名字、不用選規則 */
  const kidPlay = async () => { if (await go('local')) { for (let i = 0; i < 2; i++) session.send({ t: 'addbot' }); session.send({ t: 'start' }); } };
  const join = () => {
    if (code.value.length !== 5) { toast('房號是 5 個英文或數字', true); code.focus(); return; }
    go('guest', { code: code.value });
  };
  if (!invited && !adult) {
    fill($('home'), h('div', { class: 'hero kidhome' }, h('h1', {}, '季風碼頭'),
      h('button', { type: 'button', class: 'kidbtn play', 'aria-label': '開始玩', onclick: kidPlay }, h('img', { src: KID_ART.play, alt: '' })),
      h('div', { class: 'row center' },
        h('button', { type: 'button', class: 'kidbtn family', 'aria-label': '和家人一起玩', onclick: () => go('host') }, h('img', { src: KID_ART.family, alt: '' })),
        button('大人', () => { adult = true; renderHome(); renderBar(); }, 'ghost adult'))));
    return;
  }
  fill($('home'),
    h('div', { class: 'hero' },
      h('h1', {}, '季風碼頭'),
      h('p', { class: 'lead' }, '買股票、搶船位、鬥海盜'),
      h('form', { class: 'ticket stack', onsubmit: (e) => { e.preventDefault(); if (invited) join(); else go('host'); } },
        h('label', { for: 'name' }, '你的名字'), name,
        invited
          ? [h('button', { class: 'btn red big', type: 'submit' }, `加入房間 ${invited}`), h('div', { hidden: true }, code)]
          : [h('button', { class: 'btn red big', type: 'submit' }, '開房間，找朋友玩'),
            h('div', { class: 'row' }, code, button('加入', join, 'grow'))],
        button('單機玩', solo, 'ghost'),
        last && !invited && button(last.kind === 'local' ? '繼續上次的單機遊戲' : `回到房間 ${last.code}`, () => resume(last), 'ghost')),
      h('div', { class: 'row links' }, !invited && button('小船長', () => { adult = false; renderHome(); renderBar(); }, 'link'), button('怎麼玩', showRules, 'link'), button('馬尼拉小百科', showBook, 'link'))));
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
  const change = (patch) => session.send({ t: 'mode', mode: v.mode, settings: { ...set, ...patch } });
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

  fill($('lobby'),
    h('div', { class: 'panel stack' },
      h('header', { class: 'row' },
        h('button', { type: 'button', class: 'iconbtn', 'aria-label': '離開', onclick: exit }, icon('back')),
        h('h2', {}, session.online ? '碼頭集合處' : '單機遊戲')),
      session.online && h('div', { class: 'ticket invite' },
        h('div', {}, h('small', {}, '房號'), h('strong', { class: 'roomcode' }, v.code)),
        button([icon('link'), '邀請朋友'], invite, 'red')),
      h('ul', { class: 'seats' }, v.seats.map(seatRow)),
      h('div', { class: 'row wrap' },
        host && button([icon('plus'), '電腦'], () => session.send({ t: 'addbot' }), 'small', { disabled: full }),
        button([icon('plus'), '同機玩家'], () => session.send({ t: 'addlocal', name: `玩家${v.seats.length + 1}` }), 'small', { disabled: full }),
        !v.seats.some((s) => s.owner === session.cid) && button('我要入座', () => session.send({ t: 'sit' }), 'small red', { disabled: full })),
      watchers.length > 0 && h('p', { class: 'hint' }, `觀戰：${watchers.map((m) => m.name).join('、')}`),
      h('h3', {}, '玩法'),
      h('div', { class: 'modes' }, Object.entries(MODES).map(([key, m]) => h('button', {
        type: 'button', class: `mode ${v.mode === key ? 'on' : ''}`, disabled: !host, 'aria-pressed': String(v.mode === key),
        onclick: () => session.send({ t: 'mode', mode: key }),
      }, h('strong', {}, m.name), h('span', {}, m.desc)))),
      !set.kid && h('details', { class: 'rules', open: $('lobby').querySelector('details')?.open }, h('summary', {}, '細部規則'),
        h('div', { class: 'grid2' },
          select('航季數', set.rounds, [2, 3, 4, 5, 6, 7, 8, 10].map((n) => [n, `${n} 個航季`]), (val) => change({ rounds: Number(val) })),
          select('起始資金', set.startCash, [15, 24, 35, 50].map((n) => [n, money(n)]), (val) => change({ startCash: Number(val) })),
          select('思考時間', set.timer, [[0, '不限時'], [30, '30 秒'], [60, '60 秒'], [90, '90 秒']], (val) => change({ timer: Number(val) }))),
        h('div', { class: 'checks' }, toggle('顯示每艘船的進港機率', 'odds'), toggle('海盜', 'pirates'), toggle('進階：合股、產業、夜潮、委託', 'invest'))),
      host
        ? h('div', { class: 'startrow' }, button('開航！', () => session.send({ t: 'start' }), 'red big', { disabled: v.seats.length < 2 }), v.seats.length < 2 && h('p', { class: 'hint' }, '至少要兩位玩家，加一位電腦也可以。'))
        : h('p', { class: 'hint center' }, '等房主按下開航…')));
}

/* ---------- 遊戲畫面 ---------- */

function enterGame() {
  closeDialog();
  picking = null;
  shown = shown ?? queue[0]?.state;
  screen('game');
  scene.sync(shown);
  playMusic(true);
  renderAll();
  if (shown.over) showResult();
}

function renderAll() {
  renderBar();
  renderPlayers();
  renderMarket();
  renderAction();
}

const SFX = { bid: 'card', flag: 'bell', weather: 'card', tide: 'step', food: 'card', seat: 'step', post: 'step', buy: 'buy', sell: 'coin', odd: 'coin', roll: 'dice', reroll: 'dice', move: 'tide', storm: 'storm', arrive: 'bell', gain: 'coin', late: 'pay', stake: 'buy', venture: 'build', loan: 'coin', repay: 'pay', lose: 'pay', raid: 'jail', robbed: 'jail', toll: 'pay', fight: 'dice', night: 'storm', dare: 'dice', goal: 'cheer', over: 'win' };
const LOUD = ['flag', 'weather', 'food', 'seat', 'post', 'buy', 'sell', 'odd', 'reroll', 'storm', 'arrive', 'late', 'prices', 'stake', 'venture', 'loan', 'lose', 'raid', 'robbed', 'toll', 'fight', 'night', 'dare', 'goal'];

/** 依序播放收到的事件，播完才更新成最新狀態 */
async function pump() {
  if (queue[0]?.state.kid) { kidPump(); return; }
  if (playing) return;
  playing = true;
  const mine = session;
  picking = null;
  while (queue.length && session === mine) {
    const { state, events } = queue.shift();
    const rush = document.hidden || queue.length > 2;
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
      if (LOUD.includes(e.t)) announce(e, line, eventMs(e));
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
    renderMarket();
    const now = actor(state);
    if (now && now !== before && isMine(now) && !seatOf(now).auto) sfx('turn');
    if (mineGain >= 12 && !rush) { celebrate(); announce({ t: 'big' }, `大豐收！這一波進帳 ${money(mineGain)}`, 1500); }
    if (state.over) { celebrate(60); showResult(); }
  }
  playing = false;
  if (session !== mine) { if (queue.length) pump(); return; }
  if (session?.game) renderAction();
}

/** 小船長：一步一步慢慢演，配上語音 */
async function kidPump() {
  if (playing) return;
  playing = true;
  const mine = session;
  while (queue.length && session === mine) {
    const { state, events } = queue.shift();
    const rush = document.hidden || queue.length > 2;
    if (shown?.over && !state.over) { closeDialog(); shown = state; layout(); scene.sync(state); renderPlayers(); }
    renderAction();
    const cash = Object.fromEntries((shown ?? state).players.map((p) => [p.id, p.cash]));
    // 一趟結束時，演出要用這一趟的船，不能先跳到下一趟
    for (const e of events) {
      if (session !== mine || !session.game || rush) break;
      sfx({ pick: 'step', boo: 'jail', scared: 'cheer' }[e.t] ?? SFX[e.t]);
      if (e.t === 'boo') say('boo');
      if (e.t === 'scared') say('scared');
      if (e.t === 'arrive') { say(events.some((x) => x.t === 'gain' && isMine(x.id) && x.amount > 1) ? 'win' : 'done'); celebrate(36); }
      if (e.t === 'gain') { cash[e.id] += e.amount; const row = $('players').querySelector(`[data-id="${e.id}"]`); if (row) { row.querySelector('.cash').textContent = cash[e.id]; row.append(h('span', { class: 'delta up', onanimationend: (x) => x.target.remove() }, `+${e.amount}`)); } }
      if (e.t === 'round' && e.round > 1) await wait(700);
      await Promise.all([scene.play(e, state), wait(e.t === 'turn' || e.t === 'over' ? 0 : eventMs(e))]);
    }
    if (session !== mine || !session.game) break;
    shown = state;
    scene.sync(state);
    renderPlayers();
    if (state.over) { say('over'); celebrate(60); showResult(); }
  }
  playing = false;
  if (session !== mine) { if (queue.length) pump(); return; }
  if (session?.game) { renderAction(); prompt(); }
}

/** 輪到小朋友時用說的，太久沒動就再說一次 */
let promptTimer;
function prompt() {
  clearTimeout(promptTimer);
  if (!shown?.kid || shown.over || playing || !session?.game) return;
  const id = actor(shown);
  if (!isMine(id)) return;
  say(shown.phase);
  promptTimer = setTimeout(prompt, 9000);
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
  row.querySelector('.cash').textContent = money(cash[e.id]);
  row.append(h('span', { class: `delta ${n > 0 ? 'up' : 'down'}`, onanimationend: (ev) => ev.target.remove() }, `${n > 0 ? '+' : ''}${n}`));
}

let announceTimer;
function announce(e, text, ms) {
  let body = h('div', { class: `announce ${['goal', 'big'].includes(e.t) || ((e.t === 'dare' || e.t === 'fight') && e.ok) ? 'grand' : ''} ${['raid', 'robbed', 'night'].includes(e.t) || e.ok === false ? 'danger' : ''}` }, text);
  if (e.t === 'weather') body = weatherCard(e.weather, { big: true });
  if (e.t === 'prices') {
    body = h('div', { class: 'announce prices' }, h('strong', {}, '收盤股價'), h('div', { class: 'row wrap center' }, Object.keys(GOODS).map((g) => {
      const d = e.after[g] - e.before[g];
      return h('span', { class: 'pricebox' }, goodDot(g), h('b', {}, `${e.after[g]}`), h('i', { class: d > 0 ? 'up' : d < 0 ? 'down' : '' }, d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '－'));
    })));
  }
  fill($('card'), body);
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => fill($('card')), ms + (e.t === 'prices' ? 1800 : 500));
}

const goodDot = (g) => h('span', { class: 'good', style: { '--g': GOODS[g].color }, title: GOODS[g].name }, GOODS[g].short);

function weatherCard(key, { big = false, onclick } = {}) {
  const w = WEATHER[key];
  return h(onclick ? 'button' : 'div', { ...(onclick ? { type: 'button', onclick } : {}), class: `weather ${key} ${big ? 'big' : ''}` },
    h('strong', {}, w.name), h('span', {}, w.brief));
}

/** 畫面上以誰的角度顯示持有張數：輪到自己時看自己，否則看自己的第一個角色 */
function focusPlayer() {
  const now = actor(shown);
  const seat = now && isMine(now) ? now : session.view.seats.find((s) => s.owner === session.cid)?.id;
  return playerOf(shown, seat);
}

function markTurn(id) {
  for (const el of $('players').querySelectorAll('.player')) el.classList.toggle('turn', el.dataset.id === id);
}

function renderPlayers() {
  if (!shown || !session?.view) return;
  const el = $('players');
  if (shown.kid) { fill(el, kidPlayers(shown, isMine)); return; }
  const v = session.view;
  const turn = actor(shown);
  const watchers = v.members.filter((m) => m.online && !v.seats.some((s) => s.owner === m.cid));
  const keep = el.scrollLeft;
  fill(el,
    h('div', { class: 'status' }, h('strong', {}, `第 ${shown.round}／${shown.settings.rounds} 航季`),
      h('span', {}, shown.tide ? `第 ${shown.tide}／${TIDES} 次漲潮前` : '搶領航旗')),
    shown.players.map((p) => {
      const seat = seatOf(p.id);
      const m = memberOf(seat?.owner);
      const notes = [!seat?.bot && seat?.auto && '託管', !seat?.bot && m && !m.online && '離線', seat?.bot && '電腦'].filter(Boolean);
      return h('button', { type: 'button', class: `player ${p.id === turn ? 'turn' : ''}`, style: { '--c': p.color }, 'data-id': p.id, 'data-cid': seat?.owner ?? '', onclick: () => showPlayer(p.id) },
        pic(p.token),
        h('span', { class: 'info' },
          h('span', { class: 'who' }, h('span', { class: 'name' }, p.name), session.online && m?.mic && icon('mic'), p.id === shown.first && h('b', { class: 'flag', title: '領航旗' }, '旗'), notes.length > 0 && h('small', {}, notes.join('・'))),
          h('span', { class: 'line2' }, h('span', { class: 'cash' }, money(p.cash)),
            h('span', { class: 'hold' }, Object.keys(GOODS).filter((g) => p.shares[g]).map((g) => h('i', { style: { '--g': GOODS[g].color }, title: `${GOODS[g].name} ${p.shares[g]} 張` }, String(p.shares[g])))))));
    }),
    shown.goals.length > 0 && h('div', { class: 'goals' }, h('strong', {}, '商會委託'), shown.goals.map(goalLine)),
    watchers.length > 0 && h('p', { class: 'hint watch' }, `觀戰：${watchers.map((m) => m.name).join('、')}`));
  el.scrollLeft = keep;
  const now = el.querySelector('.turn');
  if (now && el.dataset.turn !== turn && el.scrollWidth > el.clientWidth) el.scrollLeft = now.offsetLeft - (el.clientWidth - now.offsetWidth) / 2;
  el.dataset.turn = turn ?? '';
}

function goalLine({ key, by }) {
  const g = GOALS[key];
  const p = by && playerOf(shown, by);
  return h('div', { class: `goal ${by ? 'done' : ''}`, style: { '--c': p?.color ?? '#888' } }, h('b', {}, g.name), h('span', {}, by ? `${p.name} 達成` : g.desc), h('i', {}, `+${g.reward}`));
}

function renderMarket() {
  if (!shown) return;
  if (shown.kid) { fill($('market')); return; }
  const me = focusPlayer();
  fill($('market'),
    shown.weather && h('button', { type: 'button', class: `wx ${shown.weather}`, onclick: () => showWeather(shown.weather) }, WEATHER[shown.weather].name),
    Object.keys(GOODS).map((g) => h('button', { type: 'button', class: `ware ${me?.shares[g] ? 'own' : ''}`, 'aria-label': `${GOODS[g].name}，價格 ${shown.prices[g]}，持有 ${me?.shares[g] ?? 0} 張`, onclick: () => showGood(g) },
      goodDot(g), h('span', { class: 'gname' }, GOODS[g].name), h('b', {}, money(shown.prices[g])), me && h('small', {}, `${me.shares[g]} 張`))));
}

/* ---------- 行動面板 ---------- */

const send = (id, action) => { picking = null; advice = null; session.send({ t: 'act', seat: id, action }); };
/** 現在輪到自己操作、而且在做事階段，就回傳角色 id */
function myAct() {
  if (playing || !shown || shown.phase !== 'act') return null;
  const id = actor(shown);
  return isMine(id) && !seatOf(id).auto ? id : null;
}

function seatButtons(x) {
  const id = myAct();
  const cash = id ? playerOf(shown, id).cash : 0;
  return h('div', { class: 'seatsrow' }, x.seats.map((q) => {
    const r = ROLES[q.role];
    if (q.by) { const p = playerOf(shown, q.by); return h('span', { class: 'crew', style: { '--c': p.color }, title: `${p.name}（${r.name}）` }, pic(p.token), r.name); }
    const cost = shown.phase === 'act' ? seatCost(shown, q.role) : r.cost;
    return h('button', { type: 'button', class: 'crew open', title: r.desc, disabled: !id || cash < cost || x.rank !== null, onclick: () => { closeDialog(); send(id, { type: 'seat', ship: x.key, role: q.role }); } },
      h('b', {}, r.name), h('span', {}, `${cost} → ${r.pay}${q.role === 'porter' ? '＋股' : ''}`));
  }));
}

/** 一條小航道：船走到哪、沙洲和海盜在哪 */
function track(x) {
  const at = (n) => `${(n / GOAL) * 100}%`;
  const { pirate } = shown;
  return h('div', { class: 'track', role: 'img', 'aria-label': `第 ${x.pos} 格，碼頭在第 ${GOAL} 格${pirate !== null ? `，海盜守第 ${pirate} 到 ${pirate + PIRATE.reach - 1} 格` : ''}` },
    h('i', { class: 'bar', style: { left: at(BAR) } }),
    pirate !== null && h('i', { class: 'pirate', style: { left: at(pirate - 0.5), width: at(PIRATE.reach) } }, '海盜'),
    h('i', { class: 'gone', style: { width: at(x.pos), background: GOODS[x.good].color } }),
    h('i', { class: 'me', style: { left: at(x.pos), background: GOODS[x.good].color } }, x.pos));
}

const oddsTag = (x) => {
  const p = shown.weather && shown.settings.odds && x.rank === null ? Math.round(chance(shown, x.key) * 100) : null;
  return p !== null && h('span', { class: `odds ${p >= 60 ? 'hi' : p < 35 ? 'lo' : ''}`, title: '進港機率' }, `${p}%`);
};
const stakeLine = (x) => x.stakes.length > 0 && h('p', { class: 'hint' }, '合股：', x.stakes.map((q) => `${nameOf(q.by)} ${money(q.amount)}×${q.mult}`).join('、'));
const shipNote = (x) => (x.rank !== null ? `第 ${x.rank + 1} 名` : x.boost ? `下潮 ${x.boost > 0 ? '+' : '−'}${Math.abs(x.boost)}` : '');

function shipPanel(x) {
  return h('div', { class: `shipbox ${x.rank !== null ? 'done' : ''}` },
    h('button', { type: 'button', class: 'shiphead', onclick: () => showShip(x.key) }, goodDot(x.good), h('strong', {}, SHIPS[x.key].name), h('span', { class: 'hint' }, shipNote(x)), oddsTag(x)),
    x.rank === null && track(x), seatButtons(x), stakeLine(x));
}

/** 手機：四艘船一眼看完，點一艘再選位子 */
function shipPicker() {
  const x = shown.ships.find((q) => q.key === pickedShip && q.rank === null) ?? shown.ships.find((q) => q.rank === null) ?? shown.ships[0];
  return h('div', { class: 'picker' },
    h('div', { class: 'minis' }, shown.ships.map((q) => h('button', { type: 'button', class: `mini ${q === x ? 'on' : ''} ${q.rank !== null ? 'done' : ''}`, 'aria-pressed': String(q === x), onclick: () => { pickedShip = q.key; renderAction(); } },
      h('span', { class: 'shiphead' }, goodDot(q.good), h('strong', {}, SHIPS[q.key].name.replace('帆船', '').replace('駁船', '').replace('小', '')), oddsTag(q) || h('span', { class: 'hint odds' }, shipNote(q))),
      q.rank === null && track(q),
      h('span', { class: 'aboard' }, q.seats.filter((k) => k.by).map((k) => h('i', { style: { '--c': playerOf(shown, k.by).color } })))))),
    seatButtons(x), stakeLine(x));
}

function postCard(key) {
  const id = myAct();
  const post = POSTS[key];
  const cost = shown.phase === 'act' ? postCost(shown, key) : post.cost;
  const by = (shown.posts[key] ?? []).map((s) => playerOf(shown, s.by));
  const open = postOpen(shown, key) && !(key === 'quiapo' && shown.landed);
  const cash = id ? playerOf(shown, id).cash : 0;
  return h('button', { type: 'button', class: 'post', title: post.desc, disabled: !id || !open || cash < cost, onclick: () => choosePost(id, key) },
    h('strong', {}, post.name.replace(/(瞭望台|燈塔|船塢|海關|猜船|商行|市集|碼頭)$/, '')), h('span', { class: 'cost' }, cost ? money(cost) : '免費'),
    h('span', { class: 'desc' }, key === 'quiapo' && shown.tide ? `猜第一名 +${quiapoPay(shown.tide)}` : post.brief, BETS[key] && h('em', { class: BETS[key] === '押成功' ? 'win' : 'miss' }, BETS[key])),
    by.length > 0 && h('span', { class: 'by' }, by.map((p) => h('i', { style: { '--c': p.color } }, p.name))));
}

function choosePost(id, key) {
  closeDialog();
  const eaten = Object.keys(FOODS).filter((f) => !playerOf(shown, id).food.includes(f));
  if (key === 'quiapo' || key === 'binondo' || key === 'tug' || (key === 'divisoria' && eaten.length > 1)) { picking = { kind: key, id, eaten }; renderAction(); } else send(id, { type: 'post', post: key });
}

function marketRow(g) {
  const id = myAct();
  const me = focusPlayer();
  const price = shown.prices[g];
  const ship = shown.ships.find((x) => x.good === g);
  const go = (type) => () => { closeDialog(); send(id, { type, good: g, n: lot }); };
  return h('div', { class: 'trade', style: { '--g': GOODS[g].color } },
    h('button', { type: 'button', class: 'tradehead', onclick: () => showGood(g) }, goodDot(g), h('strong', {}, GOODS[g].name), h('b', {}, money(price)), spark(shown.history[g], GOODS[g].color)),
    h('span', { class: 'hint' }, `${me?.shares[g] ?? 0} 張・${ship ? GOODS[g].brief : '沒出航'}`),
    button(`買 ${money(price * lot)}`, go('buy'), 'small', { disabled: !id || me.cash < price * lot || left(shown, g) < lot }),
    button(`賣 ${money(price * lot)}`, go('sell'), 'small ghost', { disabled: !id || me.shares[g] < lot }));
}

const lotPicker = () => h('div', { class: 'row lots' }, Array.from({ length: LOT }, (_, k) => h('button', { type: 'button', class: `chip ${lot === k + 1 ? 'on' : ''}`, style: { '--g': '#6b3f26' }, 'aria-pressed': String(lot === k + 1), onclick: () => { lot = k + 1; renderAction(); } }, `${k + 1} 張`)));

function loanRow() {
  const id = myAct();
  const me = focusPlayer();
  return me && h('div', { class: 'row wrap' }, h('h3', {}, '借錢'), h('span', { class: 'hint' }, `${me.loans}／${LOAN.max} 筆・每季利息 ${LOAN.interest}`),
      button(`借 ${money(LOAN.cash)}`, () => send(id, { type: 'loan' }), 'small', { disabled: !id || me.loans >= LOAN.max || Object.values(me.shares).reduce((a, b) => a + b, 0) <= me.loans }),
      button(`還 ${money(LOAN.cash)}`, () => send(id, { type: 'repay' }), 'small ghost', { disabled: !id || !me.loans || me.cash < LOAN.cash }));
}

function investPanel() {
  const id = myAct();
  const me = focusPlayer();
  const stakes = shown.ships.map((x) => {
    const mult = shown.weather ? oddsOf(shown, x.key) : 0;
    const had = x.stakes.find((q) => q.by === me?.id);
    return h('div', { class: 'stake' }, goodDot(x.good), h('strong', {}, SHIPS[x.key].name), h('span', { class: 'mult' }, had ? `已合股 ×${had.mult}` : mult ? `×${mult}` : '停收'),
      !had && mult > 0 && STAKES.map((n) => button(`${n} → ${Math.round(n * mult)}`, () => send(id, { type: 'stake', ship: x.key, amount: n }), 'small', { disabled: !id || me.cash < n })));
  });
  const ventures = Object.entries(VENTURES).map(([v, it]) => {
    const o = ownerOf(shown, v);
    const cost = me ? ventureCost(shown, me.id, v) : it.cost;
    const ok = me && canVenture(shown, me.id, v);
    return h('button', { type: 'button', class: 'post', disabled: !id || !ok || me.cash < cost, onclick: () => send(id, { type: 'venture', venture: v }) },
      h('strong', {}, it.name), h('span', { class: 'cost' }, o && o !== me ? '' : o?.ventures[v] === 2 ? '已擴建' : `${o ? '擴建' : '買下'} ${money(cost)}`),
      h('span', { class: 'desc' }, it.brief), o && h('span', { class: 'by' }, h('i', { style: { '--c': o.color } }, `${o.name}${o.ventures[v] === 2 ? ' ×2' : ''}`)));
  });
  return h('div', { class: 'stack' },
    h('div', { class: 'invsec' }, h('h3', {}, '合股'), h('p', { class: 'hint' }, '進港就贏，沒進港全賠')),
    h('div', { class: 'grid stakes' }, stakes),
    h('div', { class: 'invsec' }, h('h3', {}, '產業'), h('p', { class: 'hint' }, '每季收錢，最多 3 間')),
    h('div', { class: 'grid posts' }, ventures),
    h('div', { class: 'goals inpanel' }, h('h3', {}, '商會委託'), shown.goals.map(goalLine)));
}

/* ---------- 新手引導和軍師建議 ---------- */

const TIPS = {
  bid: '得標的人挑天氣，並且先行動。',
  weather: '挑對自己有利的天氣。',
  ship: '選船、選位子。左邊付錢，右邊是進港後的工錢。',
  post: '岸上工作不怕某一艘船沒進港。',
  trade: '低買高賣。船進港，股票就漲。',
  invest: '倍率越高越難中，產業比較穩。',
  helm: '點數不好？可以重擲一次。',
  raid: '付錢安全，迎戰有戰利品。',
  night: '穩穩拿錢，還是賭一把？',
};
const readTips = () => { try { return JSON.parse(localStorage.getItem('wharf.tips')) ?? {}; } catch { return {}; } };
function tip(key) {
  const seen = readTips();
  if (!TIPS[key] || seen[key] || seen.off) return null;
  const mark = (k) => { try { localStorage.setItem('wharf.tips', JSON.stringify({ ...readTips(), [k]: 1 })); } catch { /* 不存也沒關係 */ } renderAction(); };
  return h('div', { class: 'tip' }, h('p', {}, TIPS[key]), button('知道了', () => mark(key), 'small'));
}

function adviceText({ action: a }) {
  const pct = (k) => `進港 ${Math.round(chance(shown, k) * 100)}%`;
  switch (a.type) {
    case 'bid': return `喊 ${money(a.amount)}`;
    case 'pass': return '不搶，省錢';
    case 'weather': return `選「${WEATHER[a.weather].name}」`;
    case 'reroll': return '重擲';
    case 'keep': return '照走';
    case 'toll': return '付錢，勝率不高';
    case 'fight': return '迎戰，值得拚';
    case 'dare': return '闖！報酬大於風險';
    case 'anchor': return '下錨，機會太小';
    case 'seat': return `${SHIPS[a.ship].name}${ROLES[a.role].name}・${pct(a.ship)}`;
    case 'post': if (a.post === 'tug') return `把${SHIPS[a.ship].name}${a.dir > 0 ? '往前拖 2 格' : '拖住 2 格'}`;
      return `去${POSTS[a.post].name}${a.ship ? `猜${SHIPS[a.ship].name}` : a.good ? `買${GOODS[a.good].name}` : ''}`;
    case 'buy': return `買 ${a.n} 張${GOODS[a.good].name}，看漲`;
    case 'sell': return `賣 ${a.n} 張${GOODS[a.good].name}`;
    case 'stake': return `合股${SHIPS[a.ship].name} ${money(a.amount)}・${pct(a.ship)}`;
    case 'venture': return `買下${VENTURES[a.venture].name}，${VENTURES[a.venture].brief}`;
    case 'loan': return '先借錢周轉';
    case 'repay': return '還錢，省利息';
    case 'food': return `吃${FOODS[a.food].name}，${FOODS[a.food].brief}`;
    default: return '打零工，穩拿 2';
  }
}
const ask = (id) => button('建議', () => { advice = { id, seq: session.seq, ...advise(shown, id) }; renderAction(); }, 'small ghost');
function adviceBar(id) {
  if (!advice || advice.id !== id || advice.seq !== session.seq) return ask(id);
  return h('div', { class: 'tip advice' }, h('p', {}, adviceText(advice)), button('照做', () => send(id, advice.action), 'small red'));
}

function boardTabs() {
  const tabs = { ship: '上船', post: '岸上', trade: '股市', ...(shown.settings.invest ? { invest: '投資' } : {}) };
  if (!tabs[tab]) tab = 'ship';
  return [
    h('div', { class: 'tabs', role: 'tablist' }, Object.entries(tabs).map(([k, name]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), class: tab === k ? 'on' : '', onclick: () => { tab = k; renderAction(); } }, name)), myAct() && ask(myAct())),
    tab === 'ship' && (compact ? shipPicker() : h('div', { class: 'grid ships' }, shown.ships.map(shipPanel))),
    tab === 'post' && h('div', { class: 'grid posts' }, Object.keys(shown.posts).map(postCard)),
    tab === 'trade' && [lotPicker(), h('div', { class: 'grid trades' }, Object.keys(GOODS).map(marketRow)), loanRow()],
    tab === 'invest' && investPanel(),
  ];
}

function pickPanel(head) {
  const { kind, id, eaten } = picking;
  const go = (a) => () => send(id, a);
  const cancel = button('取消', () => { picking = null; renderAction(); }, 'ghost');
  const afloat = shown.ships.filter((x) => x.rank === null);
  const shipBtn = (x, a) => h('button', { type: 'button', class: 'choice', onclick: go({ ...a, ship: x.key }) }, goodDot(x.good), SHIPS[x.key].name, h('small', {}, `還差 ${GOAL - x.pos} 格`));
  if (kind === 'quiapo') return [head('誰會第一？'), h('div', { class: 'row wrap' }, afloat.map((x) => shipBtn(x, { type: 'post', post: 'quiapo' })), cancel)];
  if (kind === 'tug') return [head('拖哪艘船？'), h('div', { class: 'tugs' }, afloat.map((x) => h('div', { class: 'row' }, goodDot(x.good), h('strong', { class: 'grow' }, SHIPS[x.key].name), button('−2', go({ type: 'post', post: 'tug', ship: x.key, dir: -1 }), 'ghost'), button('+2', go({ type: 'post', post: 'tug', ship: x.key, dir: 1 }), 'red')))), cancel];
  if (kind === 'salabat') return [head('哪艘船 +2 格？'), h('div', { class: 'row wrap' }, afloat.map((x) => shipBtn(x, { type: 'food', food: 'salabat' })), cancel)];
  if (kind === 'binondo') {
    const { cash } = playerOf(shown, id);
    return [head('買哪支？一次 3 張'), h('div', { class: 'row wrap' }, Object.keys(GOODS).map((g) => {
      const cost = Math.max(1, shown.prices[g] - 1) * LOT;
      return h('button', { type: 'button', class: 'choice', disabled: cash < cost || left(shown, g) < LOT, onclick: go({ type: 'post', post: 'binondo', good: g }) }, goodDot(g), GOODS[g].name, h('small', {}, `共 ${money(cost)}`));
    }), cancel)];
  }
  return [head('要補回哪一份點心？'), h('div', { class: 'row wrap' }, eaten.map((f) => h('button', { type: 'button', class: 'choice', onclick: go({ type: 'post', post: 'divisoria', food: f }) }, h('img', { src: FOOD_ART[f], alt: '' }), FOODS[f].name)), cancel)];
}

function renderAction() {
  const el = $('action');
  if (!session?.game || !shown) return;
  if (shown.kid) {
    el.classList.remove('wait');
    const id = actor(shown);
    fill(el, shown.over ? h('div', { class: 'kidpanel' }) : kidPanel(shown, { mine: isMine(id), busy: playing, send: (seat, action) => { clearTimeout(promptTimer); hush(); fill(el, h('div', { class: 'kidpanel' })); send(seat, action); } }));
    return;
  }
  if (playing) { el.classList.add('wait'); el.querySelectorAll('button').forEach((b) => { b.disabled = true; }); return; }
  el.classList.remove('wait');
  const s = shown;
  const ph = phase(s);
  if (ph === 'over') {
    fill(el, h('div', { class: 'panel' }, h('p', {}, '這一局結束了'), h('div', { class: 'row' }, button('看結果', showResult, 'red'))));
    return;
  }
  const id = actor(s);
  const me = playerOf(s, id);
  const seat = seatOf(id);
  const head = (text) => h('div', { class: 'head', style: { '--c': me.color } }, pic(me.token), h('strong', {}, me.name), h('span', {}, text));
  const timer = h('i', { class: 'timer', id: 'timer' });

  if (!isMine(id) || seat.auto) {
    const doing = { bid: '考慮要不要搶旗子', weather: '看天氣', act: '安排人手', helm: '決定要不要重擲', raid: '面對海盜', night: '考慮要不要闖夜潮' }[ph];
    const mineAuto = session.view.seats.some((x) => x.owner === session.cid && x.auto);
    fill(el, h('div', { class: 'panel' }, timer, head(`${doing}…`),
      h('div', { class: 'row' }, button(peek ? '收起' : '看牌桌', () => { peek = !peek; renderAction(); }, 'small ghost'),
        mineAuto && button('我回來了', () => session.view.seats.filter((x) => x.owner === session.cid && x.auto).forEach((x) => session.send({ t: 'auto', seat: x.id, on: false })), 'small red')),
      peek && boardTabs()));
    return;
  }

  const go = (text, action, cls = 'red', extra) => button(text, () => send(id, action), cls, extra);
  let body;
  if (ph === 'bid') {
    const { high, by } = s.bid;
    const lastOne = s.bid.queue.length === 1;
    body = [head(by ? `${nameOf(by)} 喊 ${money(high)}` : '搶領航旗'),
      h('div', { class: 'wxrow' }, s.forecasts.map((w) => weatherCard(w))),
      h('div', { class: 'row wrap' }, [1, 3].filter((n) => me.cash >= high + n && !(lastOne && n > 1)).map((n, k) => go(`喊 ${money(high + n)}`, { type: 'bid', amount: high + n }, k ? '' : 'red')), go('不搶', { type: 'pass' }, 'ghost'))];
  } else if (ph === 'weather') {
    body = [head('選這個航季的天氣'), h('div', { class: 'cargoes' }, s.ships.map((x) => h('span', {}, goodDot(x.good), SHIPS[x.key].name)), null),
      h('div', { class: 'wxrow' }, s.forecasts.map((w) => weatherCard(w, { onclick: () => send(id, { type: 'weather', weather: w }) })))];
  } else if (ph === 'helm') {
    const { ship: key } = s.helm[0];
    const x = shipOf(s, key);
    const to = advance(s.weather, key, x.pos, s.rolls[key], x.boost);
    body = [head(`${SHIPS[key].name}擲出 ${s.rolls[key]}`),
      h('p', { class: 'hint' }, to >= GOAL ? '進港！' : `到第 ${to} 格・還差 ${GOAL - to}${s.pirate !== null && to >= s.pirate && to < s.pirate + PIRATE.reach ? '・遇上海盜！' : ''}${s.tide === TIDES ? '・最後一潮' : ''}`),
      h('div', { class: 'row wrap' }, h('span', { class: 'faces' }, SHIPS[key].die.map((n) => h('i', { class: n === s.rolls[key] ? 'on' : '' }, String(n)))),
        go('照走', { type: 'keep' }, to >= GOAL ? 'red big' : 'big'), go('重擲', { type: 'reroll' }, to >= GOAL ? '' : 'red big'))];
  } else if (ph === 'raid') {
    const { ship: key } = s.raid[0];
    const win = Math.round(fightChance(s, key) * 100);
    body = [head(`${SHIPS[key].name}遇上海盜！`),
      h('p', { class: 'hint' }, `贏：+${raidStakes(s).loot}　輸：−${raidStakes(s).fine}，退 ${PIRATE.push} 格`),
      h('div', { class: 'row wrap center' }, go(`付錢 −${raidStakes(s).toll}`, { type: 'toll' }, 'big'), go(`迎戰 ${win}%`, { type: 'fight' }, 'red big'))];
  } else if (ph === 'night') {
    const { ship: key } = s.night[0];
    const x = shipOf(s, key);
    const win = Math.round(dareChance(s, key) * 100);
    body = [head(`${SHIPS[key].name}只差 ${GOAL - x.pos} 格`),
      h('p', { class: 'hint' }, `闖：進港照領工錢　失敗：−${NIGHT.fine}`),
      h('div', { class: 'row wrap center' }, go(`下錨 +${NIGHT.anchor}`, { type: 'anchor' }, 'big'), go(`闖！${win}%`, { type: 'dare' }, 'red big'))];
  } else if (picking) body = pickPanel(head);
  else {
    const foods = me.food.map((f) => h('button', { type: 'button', class: 'food', title: FOODS[f].desc, disabled: s.ate, onclick: () => showFood(id, f) }, h('img', { src: FOOD_ART[f], alt: '' }), h('span', {}, FOODS[f].name)));
    body = [h('div', { class: 'acthead' }, head([s.extra ? '選兩件事' : '選一件事', s.free ? '・免費' : '']),
      h('div', { class: 'row' }, foods, go(`打零工 +${money(ODD_PAY)}`, { type: 'odd' }, 'small'))), boardTabs()];
  }
  if (!picking) {
    const bar = h('div', { class: 'helpbar' }, tip(ph === 'act' ? tab : ph), ph === 'act' && !(advice?.id === id && advice.seq === session.seq) ? null : adviceBar(id));
    if (bar.childElementCount) body.splice(1, 0, bar);
  }
  fill(el, h('div', { class: `panel mine ph-${ph}` }, timer, body));
  document.body.classList.toggle('focus', ph !== 'act');
  if (compact) layout();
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

function showFood(id, f) {
  const it = FOODS[f];
  dialog(h('div', { class: 'stack' }, h('div', { class: 'row' }, h('img', { class: 'token big', src: FOOD_ART[f], alt: '' }), h('div', {}, h('h2', {}, it.name), h('p', { class: 'hint', lang: 'tl' }, it.local))),
    h('p', {}, it.desc), h('p', { class: 'note' }, it.note), h('p', { class: 'hint' }, '每份點心只能吃一次，去迪維索里亞市集可以補回來。'),
    h('div', { class: 'row end' }, button('吃掉', () => {
      closeDialog();
      if (f === 'salabat') { picking = { kind: 'salabat', id }; renderAction(); } else send(id, { type: 'food', food: f });
    }, 'red', { disabled: myAct() !== id || shown.ate }))));
}

function showShip(key) {
  const x = shipOf(shown, key);
  const s = SHIPS[key];
  dialog(h('div', { class: 'stack' }, h('div', {}, h('h2', {}, s.name), h('p', { class: 'hint' }, s.tag)),
    h('div', { class: 'row wrap' }, '骰子', h('span', { class: 'faces' }, s.die.map((n) => h('i', {}, String(n))))),
    h('p', {}, goodDot(x.good), ` 載著${GOODS[x.good].from}來的${GOODS[x.good].name}，`, x.rank !== null ? `第 ${x.rank + 1} 個進港。` : `在第 ${x.pos} 格，${x.pos < BAR ? '還在海灣' : '已經進河'}。`),
    x.rank === null && seatButtons(x),
    h('p', { class: 'hint' }, `越晚上船越貴。第一個進港的船員每人多領 ${RANK_BONUS[0]}，第二個多領 ${RANK_BONUS[1]}。`),
    h('p', { class: 'note' }, s.note)));
}

function showPost(key) {
  const p = POSTS[key];
  dialog(h('div', { class: 'stack' }, h('h2', {}, p.name), h('p', {}, p.desc), postCard(key), h('p', { class: 'note' }, p.note)));
}

function showGood(g) {
  const x = shown.ships.find((q) => q.good === g);
  dialog(h('div', { class: 'stack' }, h('h2', {}, goodDot(g), ' ', GOODS[g].name), h('p', { class: 'hint' }, `產地：${GOODS[g].from}・現價 ${money(shown.prices[g])}`),
    h('div', { class: 'bigspark' }, spark(shown.history[g], GOODS[g].color, 300, 90)),
    h('p', {}, h('b', {}, GOODS[g].trait), `・每張股息 ${GOODS[g].div}`),
    h('p', {}, x ? `這季由${SHIPS[x.key].name}載運，進港會漲，沒趕上會跌。` : '這季沒有船載，季末會漲 1。'),
    marketRow(g), h('p', { class: 'note' }, GOODS[g].note),
    h('p', {}, '持有：', shown.players.map((p) => `${p.name} ${p.shares[g]}`).join('、'))));
}

function showPirate() {
  dialog(h('div', { class: 'stack' }, h('h2', {}, '海盜'), h('p', {}, '漲潮後停在紅圈那兩格的船會被攔下，由船上職位最高的人決定付錢或迎戰。空船會被趕退 1 格。每次漲潮後海盜會換位置，颱風天不出海。'), h('p', { class: 'note' }, PIRATE_NOTE)));
}

function showWeather(w) {
  dialog(h('div', { class: 'stack' }, weatherCard(w, { big: true }), h('p', { class: 'note' }, WEATHER[w].note)));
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
  if (s.kid) {
    dialog(kidResult(s, { host: isHost(), again: () => { closeDialog(); session.send({ t: 'again' }); }, home: exit }));
    $('dialog').classList.add('kiddialog');
    return;
  }
  dialog(h('div', { class: 'stack result' },
    h('h2', {}, `${winners.map(nameOf).join('、')} 獲勝！`),
    h('ol', {}, ranking(s).map((r) => {
      const p = playerOf(s, r.id);
      return h('li', { class: winners.includes(p.id) ? 'on' : '', style: { '--c': p.color } }, pic(p.token), h('span', { class: 'who' }, p.name, h('em', { class: 'title' }, titleOf(s, p.id)), h('small', {}, `現金 ${r.cash}・股票 ${r.goods + r.bonus}${r.estate ? `・產業 ${r.estate}` : ''}${r.debt ? `・借款 -${r.debt}` : ''}`)), h('b', {}, money(r.total)));
    })),
    h('div', { class: 'row center wrap' }, button('看看海灣', closeDialog, 'ghost'),
      isHost() ? button('再來一局', () => session.send({ t: 'lobby' }), 'red') : h('span', { class: 'hint' }, '等房主開下一局'))));
}

function showRules() {
  dialog(h('div', { class: 'stack prose' },
    h('h2', {}, '怎麼玩'),
    h('div', { class: 'row' }, button('重看提示', () => { try { localStorage.removeItem('wharf.tips'); } catch { /* 沒存過 */ } toast('遊戲中會再一步步提示你'); if (shown) renderAction(); }, 'small')),
    h('ol', { class: 'steps' }, h('li', {}, h('b', {}, '搶旗'), '得標的人挑天氣、先行動'), h('li', {}, h('b', {}, '選一件事'), '上船、上岸或買股票'), h('li', {}, h('b', {}, '漲潮'), '船擲骰前進，小心海盜'), h('li', {}, h('b', {}, '三次漲潮後'), '進港的船發工錢，股票漲'), h('li', {}, h('b', {}, '最後'), '錢加股票最多的人贏')),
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
    h('h3', {}, '進階玩法'),
    h('ul', {}, h('li', {}, h('b', {}, '合股：'), '出錢投資一艘船，倍率在投資當下鎖定，進港拿回倍數獎金，沒進港全賠。'),
      h('li', {}, h('b', {}, '產業：'), '每間全場只有一間，每季收錢。擴建後收入加倍，結束時拿回一半成本。'),
      h('li', {}, h('b', {}, '夜潮：'), `三次漲潮後，離碼頭 ${NIGHT.reach} 格內的船可以再冒險擲一次，或下錨拿 ${NIGHT.anchor}。`),
      h('li', {}, h('b', {}, '商會委託：'), '每局四項，第一個達成的人拿獎金。')),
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
    h('p', {}, '點海灣裡的船和建築可以看說明，也能直接派人過去。按右上角的麥克風就能講話，快捷鍵是 M。斷線的人回到同一個網址就能接著玩，離線時由電腦代打；房主離線時，其他人可以接手主持。'))), { wide: true });
}

function showBook() {
  const list = (title, items) => [h('h3', {}, title), h('dl', {}, items.map((x) => [h('dt', {}, x.name, x.local && h('em', { lang: 'tl' }, ` ${x.local}`)), h('dd', {}, x.note)]))];
  dialog(h('div', { class: 'stack prose' }, h('h2', {}, '馬尼拉小百科'),
    h('p', {}, '遊戲的舞台是十九世紀後半的馬尼拉。1834 年港口正式開放自由貿易，各省的農產沿海運來，再由小船送進帕西格河。'),
    list('地方', Object.values(POSTS)), list('船', Object.values(SHIPS)), list('貨物', Object.values(GOODS)), list('風和水', Object.values(WEATHER)), list('點心', Object.values(FOODS)), list('產業', Object.values(VENTURES)), h('h3', {}, '海盜'), h('p', {}, PIRATE_NOTE),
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
    at === 'game' && !shown?.kid && ib('chat', '紀錄和聊天', toggleSide, 'sidebtn', unread ? h('b', { class: 'badge' }, String(Math.min(unread, 99))) : []),
    at === 'game' && (compact || shown?.kid) && ib('menu', '選單', showMenu),
    ...(at === 'game' && (compact || shown?.kid) ? [] : [at === 'game' && ib('camera', '鏡頭回到原位', () => scene.reframe(), 'opt'),
    ib('music', isMusicOn() ? '關閉音樂' : '打開音樂', () => { setMusic(!isMusicOn()); renderBar(); }, isMusicOn() ? 'on opt' : 'opt'),
    ib('book', '馬尼拉小百科', showBook, 'opt'),
    ib(isMuted() ? 'mute' : 'sound', isMuted() ? '打開音效' : '關閉音效', () => { setMuted(!isMuted()); renderBar(); }),
    (at !== 'home' || adult || !!cleanCode(location.hash.slice(1))) && ib('help', '怎麼玩', showRules),
    at === 'game' && ib('exit', '離開', leaveMenu)]));
}

function showMenu() {
  const it = (ic, text, fn) => button([icon(ic), text], () => { closeDialog(); fn(); }, 'ghost');
  dialog(h('div', { class: 'stack menu' }, h('h2', {}, '選單'),
    !shown?.kid && [it('help', '怎麼玩', showRules), it('book', '小百科', showBook)],
    it('music', isMusicOn() ? '關音樂' : '開音樂', () => setMusic(!isMusicOn())),
    it(isMuted() ? 'mute' : 'sound', isMuted() ? '開音效' : '關音效', () => setMuted(!isMuted())),
    it('camera', '鏡頭歸位', () => scene.reframe()), it('exit', '離開', leaveMenu)));
}

function leaveMenu() {
  dialog(h('div', { class: 'stack' }, h('h2', {}, '要離開嗎？'),
    h('p', {}, session.online ? (isHost() ? '你是房主。離開後，其他人可以按「由我接手」繼續玩。' : '離開後由電腦接手你的角色。') : '離開後這局就不會保留。'),
    h('div', { class: 'row end wrap' }, button('繼續玩', closeDialog, 'ghost'),
      isHost() && button('結束這局，回集合處', () => { closeDialog(); session.send({ t: 'lobby' }); }),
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
  if (e.key === 'Escape' && picking) { picking = null; renderAction(); }
  if (e.key === ' ' && document.body.dataset.screen === 'game' && !$('dialog').open && !e.target.closest?.('button')) {
    e.preventDefault();
    $('action').querySelector('.btn.big:not(:disabled)')?.click();
  }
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
  if (document.body.dataset.screen === 'game' && getComputedStyle($('side')).visibility === 'visible') return;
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
    if (shown.kid) {
      if (playing || shown.over || !isMine(actor(shown))) return;
      if (shown.phase === 'pick' && Object.hasOwn(KID_SHIPS, p.ship)) $('action').querySelectorAll('.kidbtn')[Object.keys(KID_SHIPS).indexOf(p.ship)]?.click();
      if (shown.phase === 'boo') $('action').querySelector('.kidbtn')?.click();
      return;
    }
    if (p.ship && compact && myAct()) { pickedShip = p.ship; tab = 'ship'; picking = null; renderAction(); return; }
    if (p.ship) showShip(p.ship); else if (p.pirate) showPirate(); else showPost(p.post);
  };
  renderHome();
  renderBar();
  speakingLoop();
  const last = lastSession();
  const invited = cleanCode(location.hash.slice(1));
  if (last?.sameTab && (!invited || invited === last.code)) resume(last);
}
addEventListener('hashchange', () => { if (!session) renderHome(); });
boot();
