// 語音提示：把問題念出來，不識字也能玩。跟著音效的開關。

import { isMuted } from './audio.js';

export function say(text) {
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
