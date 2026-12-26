// 音效：全部用 Web Audio 即時合成，不需要音檔。

let ctx;
let muted = localStorage.getItem('wharf.muted') === '1';

export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  play();
  try { localStorage.setItem('wharf.muted', v ? '1' : '0'); } catch { /* 不存也沒關係 */ }
}

function out() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, at, len, vol = 0.12, type = 'triangle', slide = 0) {
  const c = out();
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

function knock(at, vol, freq) {
  const c = out();
  const t = c.currentTime + at;
  const len = 0.05;
  const buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(c.destination);
  s.start(t);
}

const SOUNDS = {
  dice() { [0, 0.09, 0.2, 0.55, 0.64, 0.95].forEach((t, i) => knock(t, 0.9 - i * 0.1, 1500 + (i % 3) * 500)); },
  step() { tone(520, 0, 0.07, 0.05, 'sine', 1.3); },
  coin() { tone(988, 0, 0.09, 0.07, 'square'); tone(1319, 0.08, 0.28, 0.07, 'square'); },
  pay() { tone(440, 0, 0.12, 0.09); tone(330, 0.1, 0.22, 0.09); },
  buy() { knock(0, 1.2, 380); tone(523, 0.05, 0.15); tone(784, 0.14, 0.3); },
  build() { [0, 0.13, 0.26].forEach((t) => knock(t, 1.2, 900)); tone(659, 0.36, 0.25); },
  jail() { tone(311, 0, 0.28, 0.09, 'sawtooth'); tone(294, 0.32, 0.4, 0.09, 'sawtooth'); },
  card() { tone(587, 0, 0.1, 0.08, 'sine'); tone(880, 0.09, 0.2, 0.08, 'sine'); },
  turn() { [659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.25, 0.09, 'sine')); },
  chat() { tone(1175, 0, 0.08, 0.05, 'sine'); },
  tide() { [0, 0.25, 0.55].forEach((x, i) => { tone(150 + i * 30, x, 0.5, 0.08, 'sine', 1.6); knock(x, 0.5, 500); }); },
  bell() { [0, 0.35].forEach((x) => { tone(932, x, 0.7, 0.08, 'sine'); tone(1865, x, 0.4, 0.03, 'sine'); }); },
  storm() { [0, 0.2, 0.45, 0.8].forEach((x) => knock(x, 1.6, 160)); tone(90, 0, 1.2, 0.12, 'sawtooth', 0.6); },
  cheer() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { tone(f, i * 0.07, 0.4, 0.09); tone(f * 1.5, i * 0.07 + 0.03, 0.3, 0.04, 'sine'); }); [0.5, 0.6, 0.72, 0.8].forEach((x) => tone(1976, x, 0.12, 0.04, 'square')); },
  bust() { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.3, 0.1)); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.13, 0.35, 0.11)); },
};

export function sfx(name) {
  if (muted || document.hidden) return;
  try { SOUNDS[name]?.(); } catch { /* 沒有聲音也能玩 */ }
}

/* ---------- 背景音樂 ---------- */
// 自己寫的小曲：仿菲律賓撥弦樂團（rondalla），哈巴內拉節奏，全部即時撥弦合成。

const STEP = 0.21;
const CHORDS = [[196, 247, 294], [147, 220, 262], [147, 185, 262], [196, 247, 294], [165, 196, 247], [131, 196, 262], [147, 220, 262], [196, 247, 294]];
const TUNE = [ // 每小節八格，0 是休止；數字是 G 大調的第幾個音
  [5, 0, 0, 6, 5, 0, 3, 0], [2, 0, 0, 3, 4, 0, 2, 0], [1, 0, 2, 0, 4, 0, 7, 0], [5, 0, 0, 0, 3, 0, 1, 0],
  [8, 0, 0, 7, 6, 0, 5, 0], [6, 0, 4, 0, 1, 0, 4, 0], [5, 0, 4, 3, 2, 0, 7, 0], [8, 0, 0, 0, 5, 0, 0, 0],
];
const SCALE = [0, 392, 440, 494, 523, 587, 659, 740, 784];
let music = localStorage.getItem('wharf.music') !== '0';
let wanted = false;
let timer = null;
let at = 0;
let bar = 0;

export const isMusicOn = () => music;
export function setMusic(on) {
  music = on;
  try { localStorage.setItem('wharf.music', on ? '1' : '0'); } catch { /* 不存也沒關係 */ }
  play();
}
/** 進出遊戲時呼叫 */
export function playMusic(on) { wanted = on; play(); }

function pluck(freq, t, len, vol) {
  for (const [k, v] of [[1, 1], [2.003, 0.35], [3.01, 0.12]]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = freq * k;
    g.gain.setValueAtTime(vol * v, t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + len / k);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + len);
  }
}

function play() {
  const on = wanted && music && !muted;
  if (!on) { clearInterval(timer); timer = null; return; }
  if (timer) return;
  try { out(); } catch { return; }
  at = ctx.currentTime + 0.2;
  timer = setInterval(() => {
    if (document.hidden || ctx.state !== 'running') { at = ctx.currentTime + 0.2; return; }
    while (at < ctx.currentTime + 1.2) {
      const chord = CHORDS[bar % 8];
      pluck(chord[0] / 2, at, 0.9, 0.034);
      for (const k of [3, 4, 6]) chord.forEach((f, i) => pluck(f, at + k * STEP + i * 0.012, 0.35, 0.011));
      if (bar % 16 < 12) {
        TUNE[bar % 8].forEach((n, k) => {
          if (!n) return;
          pluck(SCALE[n], at + k * STEP, 0.6, 0.026);
          if (k === 0) for (let r = 1; r < 5; r++) pluck(SCALE[n], at + r * STEP * 0.4, 0.25, 0.01); // 輪撥
        });
      }
      at += STEP * 8;
      bar++;
    }
  }, 300);
}
