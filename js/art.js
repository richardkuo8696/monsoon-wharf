// 玩家標記和點心的小圖，全部手寫 SVG。

const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`)}`;
const petal = (n, d, fill) => Array.from({ length: n }, (_, i) => `<path d="${d}" fill="${fill}" transform="rotate(${(i * 360) / n} 32 32)"/>`).join('');

export const TOKEN_ART = {
  salakot: svg('<path d="M4 42Q18 34 32 10Q46 34 60 42Q32 54 4 42Z" fill="#e8c274"/><path d="M32 10Q26 34 18 47M32 10Q38 34 46 47M32 10V50" stroke="#a9763a" stroke-width="2" fill="none"/><path d="M4 42Q32 54 60 42" stroke="#8a5a2b" stroke-width="3" fill="none"/><circle cx="32" cy="10" r="4" fill="#d8432f"/>'),
  carabao: svg('<path d="M6 14Q8 34 24 30M58 14Q56 34 40 30" stroke="#d9d3c3" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M20 26Q32 20 44 26L42 44Q40 56 32 56T22 44Z" fill="#59636b"/><ellipse cx="32" cy="49" rx="9" ry="7" fill="#8b949a"/><circle cx="28" cy="49" r="1.8" fill="#333b41"/><circle cx="36" cy="49" r="1.8" fill="#333b41"/><circle cx="26" cy="35" r="2.6" fill="#111"/><circle cx="38" cy="35" r="2.6" fill="#111"/><path d="M12 30l8-2 1 7zM52 30l-8-2-1 7z" fill="#59636b"/>'),
  mango: svg('<path d="M40 10Q58 20 54 38Q48 58 26 56Q8 52 10 38Q14 26 26 22Q34 18 40 10Z" fill="#ffb52e"/><path d="M50 26Q54 42 40 50" stroke="#f08a24" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/><path d="M40 11Q46 2 58 6Q54 16 40 11Z" fill="#3f8f4c"/>'),
  parol: svg('<path d="M32 4L39 22L58 23L43 35L49 53L32 43L15 53L21 35L6 23L25 22Z" fill="#d8432f"/><path d="M32 15L36 27L48 28L39 35L42 46L32 39L22 46L25 35L16 28L28 27Z" fill="#ffd45e"/><circle cx="32" cy="32" r="4.500" fill="#2f9e8f"/><path d="M15 53l-5 8M15 53l0 9M49 53l5 8M49 53l0 9" stroke="#2f9e8f" stroke-width="2.500" stroke-linecap="round"/>'),
  sampaguita: svg(`<circle cx="32" cy="32" r="29" fill="#2f7d5a"/>${petal(7, 'M32 32Q22 18 32 5Q42 18 32 32Z', '#fffdf4')}${petal(7, 'M32 32Q28 24 32 16Q36 24 32 32Z', '#ece4c4')}<circle cx="32" cy="32" r="4" fill="#e6c757"/>`),
  calesa: svg('<path d="M14 34V18Q30 6 42 18V34Z" fill="#a33a28"/><path d="M20 32V21Q29 14 36 21V32Z" fill="#f5edd2"/><path d="M10 34H46Q46 44 34 44H20Q10 44 10 34Z" fill="#ffb52e"/><path d="M44 38L62 30" stroke="#6b3a24" stroke-width="3"/><circle cx="28" cy="46" r="13" fill="none" stroke="#4a2a1a" stroke-width="4"/><path d="M28 33V59M15 46H41M19 37L37 55M37 37L19 55" stroke="#4a2a1a" stroke-width="2"/>'),
};

export const FOOD_ART = {
  salabat: svg('<path d="M12 26H46V40Q46 54 29 54T12 40Z" fill="#f5edd2"/><path d="M46 30Q58 30 56 38T45 44" fill="none" stroke="#f5edd2" stroke-width="5"/><ellipse cx="29" cy="27" rx="17" ry="5" fill="#c97a1f"/><path d="M22 18q-4-5 0-9M32 18q-4-5 0-9" stroke="#8a7a66" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  taho: svg('<path d="M16 18H48L43 58H21Z" fill="#fbfaf3" stroke="#cfc5ae" stroke-width="2"/><path d="M17.500 30H46.500L45 42H19Z" fill="#a5581c"/><circle cx="25" cy="36" r="2.500" fill="#f5edd2"/><circle cx="33" cy="38" r="2.500" fill="#f5edd2"/><circle cx="40" cy="35" r="2.500" fill="#f5edd2"/><path d="M40 6L34 30" stroke="#d8432f" stroke-width="4" stroke-linecap="round"/>'),
  pancit: svg('<path d="M8 32H56Q54 54 32 54T8 32Z" fill="#2f7fd0"/><ellipse cx="32" cy="32" rx="24" ry="8" fill="#e9b64d"/><path d="M14 32q5-7 9 0t9 0 9 0 9 0M18 35q5-6 9 0t9 0 9 0" stroke="#b97a22" stroke-width="2.500" fill="none"/><circle cx="26" cy="28" r="3" fill="#e4573d"/><circle cx="40" cy="30" r="3" fill="#3f8f4c"/><path d="M44 6L34 28M52 8L38 29" stroke="#7a4a2c" stroke-width="3" stroke-linecap="round"/>'),
};

/** 小船長用的大圖 */
export const KID_ART = {
  paraw: svg('<path d="M31 6L10 40H31Z" fill="#fff"/><path d="M35 12L54 40H35Z" fill="#ffd9d2"/><path d="M33 5V46" stroke="#6b3a24" stroke-width="3"/><path d="M5 43H59Q55 57 44 57H18Q9 57 5 43Z" fill="#fff"/><path d="M8 49H56" stroke="#a82a1b" stroke-width="3"/>'),
  casco: svg('<path d="M4 40H60L54 56H10Z" fill="#fff"/><rect x="12" y="25" width="17" height="15" rx="3" fill="#ffe08a"/><rect x="31" y="25" width="17" height="15" rx="3" fill="#ffb52e"/><rect x="22" y="11" width="17" height="14" rx="3" fill="#ffe9b8"/><path d="M8 47H56" stroke="#1c4f97" stroke-width="3"/>'),
  steamer: svg('<path d="M4 38H60Q56 57 44 57H16Q7 57 4 38Z" fill="#fff"/><rect x="14" y="26" width="32" height="12" rx="2" fill="#fff3d1"/><rect x="24" y="10" width="10" height="17" fill="#d8432f"/><rect x="24" y="10" width="10" height="5" fill="#33241c"/><circle cx="42" cy="8" r="5" fill="#fff" opacity=".9"/><circle cx="51" cy="5" r="4" fill="#fff" opacity=".7"/><circle cx="21" cy="32" r="3" fill="#2f74d0"/><circle cx="31" cy="32" r="3" fill="#2f74d0"/><circle cx="41" cy="32" r="3" fill="#2f74d0"/>'),
  dice: svg('<rect x="7" y="7" width="50" height="50" rx="12" fill="#fff"/><g fill="#d8432f"><circle cx="20" cy="20" r="5.500"/><circle cx="44" cy="20" r="5.500"/><circle cx="32" cy="32" r="5.500"/><circle cx="20" cy="44" r="5.500"/><circle cx="44" cy="44" r="5.500"/></g>'),
  pirate: svg('<circle cx="32" cy="36" r="21" fill="#f3c39a"/><path d="M8 26Q32 -8 56 26Q32 18 8 26Z" fill="#26201f"/><circle cx="32" cy="14" r="4.500" fill="#fff"/><path d="M12 31L52 33" stroke="#26201f" stroke-width="2.500"/><ellipse cx="24" cy="35" rx="6.500" ry="6" fill="#26201f"/><circle cx="41" cy="36" r="3.500" fill="#26201f"/><path d="M22 47Q32 54 43 46" stroke="#26201f" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M31 49l1 5 4-1-1-4z" fill="#ffd45e"/>'),
  crown: svg('<path d="M8 50L5 18L20 32L32 10L44 32L59 18L56 50Z" fill="#ffb52e" stroke="#c97f12" stroke-width="3" stroke-linejoin="round"/><circle cx="32" cy="40" r="4" fill="#d8432f"/><circle cx="18" cy="41" r="3" fill="#2f9e8f"/><circle cx="46" cy="41" r="3" fill="#2f9e8f"/>'),
  play: svg('<path d="M18 9Q14 7 14 13V51Q14 57 18 55L53 35Q57 32 53 29Z" fill="#fff"/>'),
  again: svg('<path d="M50 24A21 21 0 1 0 53 36" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M56 8V28H36Z" fill="#fff"/>'),
  home: svg('<path d="M6 32L32 9L58 32" fill="none" stroke="#33241c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 32V55H50V32L32 17Z" fill="#33241c"/><rect x="27" y="38" width="10" height="17" fill="#fff"/>'),
  family: svg('<circle cx="19" cy="20" r="9" fill="#fff"/><circle cx="45" cy="20" r="9" fill="#fff"/><circle cx="32" cy="34" r="7" fill="#ffe08a"/><path d="M4 54Q5 32 19 32Q26 32 27 38Q20 43 20 54ZM60 54Q59 32 45 32Q38 32 37 38Q44 43 44 54Z" fill="#fff"/><path d="M22 57Q22 43 32 43T42 57Z" fill="#ffe08a"/>'),
};
