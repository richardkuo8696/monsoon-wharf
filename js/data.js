// 遊戲內容：航道、船、貨物、天氣、碼頭上的工作、點心。想調整平衡或文字，從這裡開始。

export const GOAL = 16; // 比農多碼頭
export const BAR = 9; // 帕西格河口的沙洲：到這格以後就算進了河
export const TIDES = 3; // 每個航季有三次漲潮
export const MAX_PLAYERS = 6;
export const PRICE = { start: 5, min: 1, max: 20 };
export const SUPPLY = 9; // 每支股票最多幾張
export const LOT = 3; // 一次最多買賣幾張
export const RISE = [3, 2, 1, 1]; // 依進港名次漲多少
export const ODD_PAY = 2;
export const MAJORITY = 5;

export const GOODS = {
  abaca: { name: '馬尼拉麻', short: '麻', trait: '穩健：跌的時候少跌 1', up: 0, down: -1, div: 1, color: '#d9b25f', from: '比科爾', note: '蕉麻的纖維又韌又耐海水，全世界的船都拿它做纜繩。主要產地在呂宋東南的比科爾和東維薩亞斯。它和蔗糖在 1850 年後輪流當菲律賓第一大出口品。' },
  sugar: { name: '蔗糖', short: '糖', trait: '普通', up: 0, down: 0, div: 1, color: '#e58aa5', from: '內格羅斯', note: '1855 年伊洛伊洛開港後，內格羅斯島成為製糖中心，大批工人從隔壁的班乃島搬過去。' },
  tobacco: { name: '菸葉', short: '菸', trait: '高股息：每張發 2', up: -1, down: 0, div: 2, color: '#8a5a34', from: '卡加延河谷', note: '西班牙政府從 1780 年代初起專賣菸草約一百年，要卡加延和伊羅戈的農民照配額種植，1880 年代初才廢除。' },
  coffee: { name: '咖啡', short: '咖', trait: '成長：進港多漲 1，股息 0', up: 1, down: 0, div: 0, color: '#b5382c', from: '八打雁', note: '利帕鎮的巴拉可咖啡在 1860 年代賣到舊金山。1889 年咖啡鏽病和蟲害幾乎毀掉八打雁所有咖啡樹。' },
  silk: { name: '絲綢', short: '絲', trait: '投機：漲多 2，跌也多 2', up: 2, down: 2, div: 1, color: '#7d4fa8', from: '中國沿海', note: '1565 到 1815 年的馬尼拉大帆船貿易，把中國絲綢、瓷器運到美洲換白銀。華人商船把絲綢載到馬尼拉，再轉上大帆船。' },
  indigo: { name: '靛藍', short: '靛', trait: '普通', up: 0, down: 0, div: 1, color: '#3b5fb5', from: '伊羅戈', note: '用木藍葉子泡製的藍色染料，伊羅戈地區的老產業，從北呂宋沿海運到馬尼拉。' },
};

// 每艘船有自己的骰子，六面數字不同
export const SHIPS = {
  paraw: { name: '帕勞帆船', die: [1, 2, 4, 5, 6, 7], start: 3, sail: true, tag: '忽快忽慢', note: '兩側有竹製平衡桿的帆船，不用沉重的龍骨，又輕又快。現在伊洛伊洛每年還有帕勞帆船賽。' },
  guilalo: { name: '吉拉洛', die: [2, 3, 4, 4, 5, 6], start: 4, sail: true, tag: '速度中等', note: '他加祿人的大型平衡桿船，掛兩面編織大帆。十八、十九世紀常在馬尼拉和甲米地之間載客運貨。' },
  casco: { name: '卡斯科駁船', die: [3, 4, 4, 4, 4, 5], start: 3, flat: true, tag: '平底，不怕沙洲', note: '方頭平底的大駁船，船伕站在兩側平台撐篙。帕西格河和內湖最常見，也幫停在海灣的大船接駁貨物。' },
  steamer: { name: '小蒸汽船', die: [3, 4, 4, 5, 5, 5], start: 3, tag: '不靠風，很穩', note: '十九世紀蒸汽船加入馬尼拉灣，常拖著一長串卡斯科駁船前進。' },
};
export const SHIP_KEYS = Object.keys(SHIPS);

export const ROLES = {
  helm: { name: '舵手', cost: 5, pay: 13, desc: '進港領 13。每個航季可以讓這艘船重擲一次。' },
  sailor: { name: '水手', cost: 3, pay: 8, desc: '進港領 8。' },
  porter: { name: '挑夫', cost: 2, pay: 2, desc: '進港領 2，再拿 1 張這艘船的股票。' },
};
export const RANK_BONUS = [3, 1, 0, 0];

/** bay/river：在海灣或河裡時每次多走幾格；sail 只影響帆船 */
export const WEATHER = {
  amihan: { name: '東北季風', local: 'Amihan', desc: '帆船在海灣每次多走 1 格。', bay: { sail: 1 }, note: '大約十一月到隔年二月，涼爽乾燥的東北風。' },
  habagat: { name: '西南季風', local: 'Habagat', desc: '海灣浪大，每次少走 1 格；河水高漲，進河後每次多走 2 格。', bay: { all: -1 }, river: 2, note: '大約六月到十月，帶來潮濕的風和大雨。' },
  bagyo: { name: '颱風', local: 'Bagyo', desc: '第二次漲潮後，還在海灣的船被吹退 3 格。', storm: 3, note: '每年約有二十個颱風接近菲律賓，七月到十月最危險。' },
  hightide: { name: '大潮', local: 'Taog', desc: '海水蓋過沙洲，每艘船都能直接通過。河裡每次多走 1 格。', nobar: true, river: 1, note: '帕西格河口有沙洲，大帆船進不去，所以當年大船多停在甲米地。' },
  calm: { name: '無風', local: 'Kalma', desc: '帆船在海灣每次少走 1 格。', bay: { sail: -1 }, note: '沒有風的日子，撐篙和燒煤的船反而占便宜。' },
  fiesta: { name: '河上節慶', local: 'Pista', desc: '河面擠滿花船，進河後每次少走 1 格。進港的船員每人多領 2。', river: -1, tip: 2, note: '菲律賓許多城鎮會用船載著聖像在河上遊行，卡斯科常被裝飾成花船。' },
  harvest: { name: '豐收季', local: 'Anihan', desc: '進港的貨價格多漲 1。', rise: 1, note: '1834 年馬尼拉正式開放自由貿易，收成季節總有外國商行等著收貨。' },
  lantern: { name: '滿月夜航', local: 'Kabilugan', desc: '看得清楚水路，擲出 1 或 2 都當作 3。', floor: 3, note: '河口的燈塔 1846 年點亮，當地人叫它 Farola。' },
};

export const POSTS = {
  tug: { name: '拖船碼頭', cost: 3, slots: 1, desc: '選一艘船，下次漲潮多走 2 格，或拖住牠少走 2 格。', note: '十九世紀的蒸汽小船常在馬尼拉灣拖著一長串駁船。這個碼頭是遊戲設定。' },
  cover: { name: '保險行', cost: 2, slots: 6, desc: '季末你有派人的船，每艘沒進港賠你 7。', note: '替自己的船員買個保障。這間商行是遊戲設定。' },
  cove: { name: '海盜灣', cost: 3, slots: 1, from: 2, desc: '第二次漲潮起才能去。之後海盜每攔下一艘船，你分到 4。', note: '投靠海盜，盼別人的船被攔下。這個海灣是遊戲設定。' },
  corregidor: { name: '科雷希多瞭望台', cost: 5, slots: 1, desc: '每次漲潮後，還在海灣的船每艘給你 2。', note: '馬尼拉灣出入口的小島，山頂燈塔 1853 年啟用，引導船隻進灣。' },
  farola: { name: '法羅拉燈塔', cost: 3, slots: 1, desc: '之後每有一艘船開進河口，領 2。', note: '帕西格河北岸堤防上的燈塔，1846 年 9 月 1 日首次點亮。原塔 1992 年拆除重建。' },
  cavite: { name: '甲米地船塢', cost: 3, slots: 1, desc: '航季結束時，每艘沒進港的船給你 5。', note: '十七世紀初就在這裡建造西班牙大帆船。水夠深，所以長期當馬尼拉的外港。' },
  aduana: { name: '王城區海關', cost: 2, slots: 1, desc: '每艘進港的船給你 2。', note: '王城區在河口南岸，1571 年成為首府，城牆從 1590 年開始蓋。Aduana 是西班牙文的海關。' },
  quiapo: { name: '奎阿坡猜船', cost: 3, slots: 6, desc: '猜哪艘船最先進港。越早猜獎金越高：11、8、5。', pays: [11, 8, 5], note: '帕西格河北岸的老鎮，1586 年設立。現在以奎阿坡教堂的黑拿撒勒人像和熱鬧市集聞名。' },
  binondo: { name: '比農多商行', cost: 0, slots: 1, desc: '一次買 3 張同一支股票，每張便宜 1。', note: '1594 年為改信天主教的華人移民設立，隔著河面對王城區，後來成為馬尼拉的商業中心。' },
  divisoria: { name: '迪維索里亞市集', cost: 0, slots: 1, desc: '領 2，再補回一份吃過的點心。沒吃過就改領 4。', note: '名稱是西班牙文的「分界」。靠近河與運河，現在仍是馬尼拉最熱鬧的批發市集。' },
};

export const FOODS = {
  salabat: { name: '薑茶', local: 'Salabat', desc: '請一艘船的船員喝，下次多走 2 格。', note: '用新鮮生薑煮的熱茶，喉嚨不舒服或天冷時常喝。' },
  taho: { name: '豆花', local: 'Taho', desc: '這回合多做一件事。', note: '溫熱的嫩豆花加焦糖漿和西谷米，小販早上挑著兩個桶子沿街叫賣。' },
  pancit: { name: '炒麵', local: 'Pancit', desc: '這回合上船或上工不用付錢。', note: '十九世紀華人小販挑著擔子在馬尼拉街頭賣，1847 年的水彩畫冊就畫過。' },
};

export const TOKENS = {
  salakot: { name: '斗笠' }, carabao: { name: '水牛' }, mango: { name: '芒果' },
  parol: { name: '星燈' }, sampaguita: { name: '茉莉' }, calesa: { name: '馬車' },
};
export const COLORS = ['#d8432f', '#2f7fd0', '#e0a100', '#2f9e5b', '#8d4fc0', '#e0699b'];

export const MODES = {
  kid: { name: '小船長', desc: '不識字也能玩', settings: { rounds: 3, startCash: 24, timer: 0, odds: false, invest: false, kid: true } },
  quick: { name: '快速', desc: '', settings: { rounds: 4, startCash: 24, timer: 60, odds: true } },
  classic: { name: '標準', desc: '5 個航季，大約 30 分鐘', settings: { rounds: 5, startCash: 24, timer: 60, odds: true } },
  long: { name: '長途', desc: '7 季・進階規則', settings: { rounds: 7, startCash: 24, timer: 90, odds: true } },
};

/* ---------- 投資玩法 ---------- */

export const STAKES = [4, 8, 12];
export const LOAN = { cash: 10, interest: 2, max: 2 };
export const NIGHT = { reach: 7, anchor: 3, fine: 4 }; // 離碼頭 7 格內才能闖夜潮

/** 每間產業全場只有一間。擴建後收入加倍，結束時可拿回一半成本 */
export const VENTURES = {
  inn: { name: '石屋旅店', cost: 8, desc: '每季末領 3。', note: '一樓石牆、二樓木造的房子叫 bahay na bato，窗戶常鑲半透明的貝殼片。' },
  rope: { name: '製繩廠', cost: 7, desc: '每艘進港的帆船給你 2。', note: '馬尼拉麻做的纜繩耐海水，是十九世紀航海業的搶手貨。' },
  toll: { name: '河口領航站', cost: 8, desc: '每艘船開進河口給你 1。', note: '河口有沙洲，熟悉水路的人很吃香。' },
  yard: { name: '修船鋪', cost: 8, desc: '季末每艘沒進港的船給你 2。', note: '木船泡在熱帶海水裡容易長蟲，需要常常上岸修補。' },
  bank: { name: '錢莊', cost: 8, desc: '季末每有 8 現金領 1，最多 4。', note: '二次大戰前，比農多的埃斯科爾塔街聚集銀行和商行，被稱為菲律賓的華爾街。' },
  depot: { name: '貨棧', cost: 8, desc: '季末每種持有 3 張以上的股票領 2。', note: '比農多挖了許多小運河通往帕西格河，貨物可以直接送到倉庫門口。' },
};
export const VENTURE_MAX = 3;

/** 商會委託：每局隨機四項，先達成的人拿走 */
export const GOALS = {
  collector: { name: '百貨商人', desc: '六支股票都至少有 1 張', reward: 8 },
  monopoly: { name: '囤貨高手', desc: '同一支股票有 5 張', reward: 6 },
  landlord: { name: '河岸地主', desc: '擁有 2 間產業', reward: 8 },
  fleet: { name: '三船在手', desc: '同一季在 3 艘進港的船上領工錢', reward: 10 },
  bold: { name: '夜潮英雄', desc: '成功闖過夜潮', reward: 8 },
  longshot: { name: '慧眼識船', desc: '合股拿到 2 倍以上的回報', reward: 10 },
  rich: { name: '現金為王', desc: '現金達到 60，而且沒有借款', reward: 6 },
  brave: { name: '打退海盜', desc: '迎戰海盜獲勝', reward: 8 },
  dividend: { name: '股息達人', desc: '累計領到 12 股息', reward: 6 },
  insider: { name: '船訊靈通', desc: '在奎阿坡猜中最先進港的船', reward: 6 },
};

Object.assign(MODES.classic.settings, { invest: true });
Object.assign(MODES.long.settings, { invest: true });
Object.assign(MODES.quick.settings, { invest: false });
MODES.quick.name = '標準';
MODES.quick.desc = '4 季・約 20 分';
MODES.classic.name = '進階';
MODES.classic.desc = '5 季・合股、產業、委託';

/* ---------- 海盜 ---------- */

// 每次漲潮前，海盜船停在海灣裡看得見的位置，守住兩格。船停在那兩格就會被攔下。
export const PIRATE = { from: 8, to: 13, reach: 2, toll: [2, 3, 5], loot: [5, 7, 11], share: 2, fine: [2, 3, 5], push: 3, drift: 1, need: 5 };
export const PIRATE_NOTE = '1574 年，海盜林鳳率領約六十多艘船攻打馬尼拉，燒了教堂後退走。十八、十九世紀，海上劫掠仍讓菲律賓沿海的商船和村鎮提心吊膽。';
for (const m of Object.values(MODES)) m.settings.pirates = true;

/* ---------- 牌面上的短說明 ---------- */

const brief = (table, texts) => { for (const [k, v] of Object.entries(texts)) table[k].brief = v; };
brief(WEATHER, { amihan: '帆船 +1', habagat: '海灣 −1\n河 +2', bagyo: '第 2 潮\n海灣退 3', hightide: '沒有沙洲\n河 +1', calm: '帆船 −1', fiesta: '河 −1\n工錢 +2', harvest: '進港股價 +1', lantern: '擲 1、2\n都算 3' });
brief(POSTS, { corregidor: '每潮，海灣每艘 +2', farola: '每艘進河 +2', cavite: '每艘沒進港 +5', aduana: '每艘進港 +2', quiapo: '猜第一名', binondo: '買 3 張，各 −1', divisoria: '+2，補點心' });
brief(POSTS, { tug: '一艘船 ±2 格', cover: '我的船沒進港 +7', cove: '海盜攔一艘 +4' });
brief(VENTURES, { inn: '每季 +3', rope: '每艘帆船進港 +2', toll: '每艘進河 +1', yard: '每艘沒進港 +2', bank: '每 8 元 +1', depot: '每種滿 3 張 +2' });
brief(FOODS, { salabat: '一艘船 +2 格', taho: '多做一件事', pancit: '這次免費' });
brief(GOODS, { abaca: '跌得少', sugar: '普通', tobacco: '股息 2', coffee: '漲得多・沒股息', silk: '大漲大跌', indigo: '普通' });
/** 岸上工作押的是哪一邊 */
export const BETS = { farola: '押成功', aduana: '押成功', quiapo: '押成功', cavite: '押失敗', corregidor: '押失敗', cover: '押失敗', cove: '押失敗' };
/** 只在進階玩法開放的地方 */
export const EXTRA_POSTS = ['corregidor', 'divisoria'];
