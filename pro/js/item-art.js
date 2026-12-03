// رسمات الأصناف: رسمة خطية لكل صنف، بتنختار من اسم القسم واسم الصنف
// (نصوص SVG ثابتة منّا، مو من القاعدة). أي قسم جديد بياخد رسمة مناسبة لحاله.

export const ART = {
  cup: '<path d="M14 24h30v12a14 14 0 0 1-14 14h-2a14 14 0 0 1-14-14z"/><path d="M44 28h4a6 6 0 0 1 0 12h-4"/><path d="M12 54h38"/><path d="M24 12c-2 3 2 5 0 8M31 12c-2 3 2 5 0 8"/>',
  espresso: '<path d="M20 30h20v8a10 10 0 0 1-10 10 10 10 0 0 1-10-10z"/><path d="M40 33h3a4 4 0 0 1 0 8h-3"/><path d="M14 52h34"/><path d="M27 20c-1.5 2 1.5 4 0 6M33 20c-1.5 2 1.5 4 0 6"/>',
  tea: '<path d="M16 26h26v10a13 13 0 0 1-26 0z"/><path d="M42 29h3a5 5 0 0 1 0 10h-3"/><path d="M29 26V14"/><rect x="25" y="9" width="8" height="6" rx="1"/>',
  mate: '<path d="M21 24h22"/><path d="M24 24c-6 6-8 14-5 22 2 6 7 10 13 10s11-4 13-10c3-8 1-16-5-22"/><path d="M22 37c6 2 14 2 20 0"/><path d="M35 24l8-18"/><path d="M41 6h5"/>',
  frappe: '<path d="M18 22h28l-3 34a3 3 0 0 1-3 3H24a3 3 0 0 1-3-3z"/><path d="M16 17h32v5H16z"/><path d="M36 17l4-11"/><path d="M21 30c6 3 16 3 22 0"/>',
  juice: '<path d="M20 18h24l-4 40H24z"/><path d="M21 28h22"/><path d="M36 18l6-12"/><circle cx="46" cy="19" r="6"/><path d="M46 13v12M40 19h12"/>',
  can: '<rect x="20" y="13" width="24" height="43" rx="5"/><path d="M20 21h24M20 48h24"/><path d="M27 9h10"/><path d="M27 31c3-3 7-3 10 0"/>',
  water: '<path d="M27 6h10v6l4 6v34a4 4 0 0 1-4 4H27a4 4 0 0 1-4-4V18l4-6z"/><path d="M23 27h18M23 43h18"/><path d="M30 33c0 3 4 3 4 0l-2-3z"/>',
  cake: '<path d="M10 50h44"/><path d="M14 50V36l36-10v24"/><path d="M14 36l36-10"/><path d="M14 43c8-3 20-6 36-10"/>',
  pancake: '<path d="M12 46c0 3 9 6 20 6s20-3 20-6"/><path d="M12 46v-5c0-3 9-5 20-5s20 2 20 5v5"/><path d="M14 36c0-3 8-5 18-5s18 2 18 5"/><path d="M24 31c0-5 4-9 8-9s8 4 8 9"/>',
  icecream: '<path d="M22 30l10 28 10-28"/><path d="M20 30a12 12 0 0 1 24 0z"/><path d="M26 18a6 6 0 0 1 12 0"/><path d="M27 38l8 6M25 46l6 4"/>',
  shisha: '<path d="M24 58h16"/><path d="M26 58c-6-4-6-14 6-16 12 2 12 12 6 16"/><path d="M32 42V22"/><path d="M25 22h14l-2-6H27z"/><path d="M30 11h4"/><path d="M32 32c10 0 17 5 18 14"/>',
  burger: '<path d="M11 29c0-9 9-15 21-15s21 6 21 15z"/><path d="M24 21h.01M32 19h.01M40 21h.01"/><path d="M10 35c4 3 7-2 11 0s7-2 11 0 7-2 11 0 7-2 11 0"/><rect x="11" y="39" width="42" height="6" rx="3"/><path d="M12 49h40c0 4-3 7-7 7H19c-4 0-7-3-7-7z"/>',
  sandwich: '<path d="M8 33c0-6 5-10 11-10h26c6 0 11 4 11 10z"/><path d="M17 27l2-2M27 26l2-2M37 26l2-2M46 27l2-2"/><path d="M8 37c4 3 8-2 12 0s8-2 12 0 8-2 12 0 8-2 12 0"/><path d="M8 41h48v3c0 5-4 9-10 9H18c-6 0-10-4-10-9z"/>',
  plate: '<circle cx="34" cy="34" r="16"/><circle cx="34" cy="34" r="10"/><path d="M8 16v10a4 4 0 0 0 8 0V16M12 16v40"/><path d="M58 16c-4 2-6 8-6 15h6v25"/>',
  chicken: '<path d="M30 39c-8-6-8-19 1-25s21-3 23 7-4 21-14 20z"/><path d="M30 39l-12 12"/><circle cx="14" cy="50" r="4"/><circle cx="19" cy="55" r="4"/><path d="M38 20c4 0 7 3 8 7"/>',
  fries: '<path d="M18 30h28l-4 26H22z"/><path d="M22 30l-2-16M28 30l-1-18M34 30V12M40 30l1-17M46 30l2-14"/><path d="M25 41c3 3 11 3 14 0"/>',
  pizza: '<path d="M32 57L10 17c14-8 30-8 44 0z"/><path d="M14 23c12-6 24-6 36 0"/><circle cx="27" cy="31" r="3"/><circle cx="38" cy="36" r="3"/><circle cx="31" cy="45" r="2.5"/>',
  salad: '<path d="M9 32h46a23 23 0 0 1-46 0z"/><path d="M20 32c-2-8 4-14 11-12 2-6 13-6 15 2 5 0 7 6 5 10"/><path d="M26 26c2 2 4 4 4 6"/>',
  soup: '<path d="M9 30h46c0 13-10 22-23 22S9 43 9 30z"/><path d="M14 56h36"/><path d="M24 22c-2-3 2-5 0-8M32 22c-2-3 2-5 0-8M40 22c-2-3 2-5 0-8"/>',
  breakfast: '<path d="M13 35c-2-10 8-18 18-16 6-6 19 0 19 8 6 6 2 18-8 18-6 6-19 4-23-2-6 0-8-4-6-8z"/><circle cx="32" cy="34" r="7"/><path d="M29 32a3 3 0 0 1 3-3"/>',
  pasta: '<path d="M9 34h46c0 11-10 19-23 19S9 45 9 34z"/><path d="M18 34c0-6 6-9 12-6s12 1 13-4M24 34c2-4 8-5 12-2s9 0 10-3"/><path d="M44 8l-6 26M50 10l-8 24"/>',
  dip: '<path d="M10 36h44c0 9-10 15-22 15S10 45 10 36z"/><path d="M17 36c3-7 9-10 15-10s12 3 15 10"/><path d="M24 36c2-4 5-6 8-6s6 2 8 6"/>',
  waffle: '<rect x="12" y="12" width="40" height="40" rx="10"/><path d="M12 25h40M12 38h40M25 12v40M38 12v40"/>',
  crepe: '<path d="M8 20c16-7 32-7 48 0L32 54z"/><path d="M11 23c13 5 29 5 42 0"/><path d="M20 32c8 3 16 3 24 0"/><path d="M26 42c4 1 8 1 12 0"/>',
  brownie: '<path d="M10 28l22-10 22 10v16L32 54 10 44z"/><path d="M10 28l22 10 22-10M32 38v16"/><path d="M18 26c2 2 6 2 8 0M36 22c2 2 6 2 8 0"/>',
  fruitbowl: '<path d="M8 34h48a24 24 0 0 1-48 0z"/><circle cx="22" cy="28" r="6"/><circle cx="34" cy="24" r="7"/><path d="M42 33c0-7 5-11 10-11"/><path d="M34 17v-5"/>',
  mojito: '<path d="M18 16h28l-4 40H22z"/><path d="M19 27h26"/><circle cx="42" cy="15" r="6"/><path d="M42 9v12M36 15h12"/><path d="M25 42c2-6 9-7 10-2-3 4-7 5-10 2z"/><path d="M31 50c3-5 9-5 9-1-3 3-6 4-9 1z"/><path d="M28 16l-5-9"/>',
  energy: '<rect x="20" y="10" width="24" height="46" rx="5"/><path d="M27 7h10"/><path d="M35 19l-8 13h9l-8 14"/>',
  steak: '<path d="M10 31c2-12 22-18 34-10 10 7 8 22-4 28-14 6-32-2-30-18z"/><path d="M20 30c5-4 11-4 15 0M19 38c6 3 13 2 18-2"/><path d="M44 22l11-10"/><circle cx="56" cy="10" r="3"/>',
  cards: '<rect x="9" y="14" width="26" height="36" rx="4" transform="rotate(-10 22 32)"/><rect x="27" y="12" width="26" height="36" rx="4" transform="rotate(10 40 30)"/><path d="M40 24c-3-4-9 0-4 5l4 4 4-4c5-5-1-9-4-5z"/>',
  chess: '<path d="M18 56h30"/><path d="M21 56l2-8h20l2 8"/><path d="M25 48c0-8 9-11 8-19l-8 4-4-6 10-13c9-3 19 4 19 17 0 7-2 12-4 17"/><circle cx="35" cy="21" r="1.5"/>',
  dice: '<rect x="8" y="24" width="22" height="22" rx="5"/><rect x="33" y="16" width="22" height="22" rx="5" transform="rotate(12 44 27)"/><circle cx="14" cy="30" r="1.8"/><circle cx="19" cy="35" r="1.8"/><circle cx="24" cy="40" r="1.8"/><circle cx="40" cy="22" r="1.8"/><circle cx="47" cy="32" r="1.8"/>',
  boardgame: '<rect x="10" y="10" width="44" height="44" rx="8"/><path d="M32 16v32M16 32h32"/><circle cx="20" cy="20" r="3"/><circle cx="44" cy="20" r="3"/><circle cx="20" cy="44" r="3"/><circle cx="44" cy="44" r="3"/><circle cx="32" cy="32" r="4"/>',
  controller: '<path d="M18 22h28c6 0 10 6 10 14l-2 10c-1 5-7 6-10 2l-5-6H25l-5 6c-3 4-9 3-10-2L8 36c0-8 4-14 10-14z"/><path d="M20 30v8M16 34h8"/><circle cx="42" cy="31" r="1.8"/><circle cx="47" cy="36" r="1.8"/>',
  star: '<path d="M32 10l6 14 15 1-11 10 4 15-14-8-14 8 4-15-11-10 15-1z"/>',
  plus: '<path d="M32 14v36M14 32h36"/>', minus: '<path d="M14 32h36"/>',
};

const has = (re, s) => re.test(String(s || ''));

/** نوع القسم من اسمه (للعنوان الإنكليزي والرسمة الافتراضية) */
export function catCode(name) {
  if (has(/العاب|ألعاب|تسالي|تسلية|games?/i, name)) return 'games';
  if (has(/أراكيل|أركيلة|اركيلة|شيشة/, name)) return 'shisha';
  if (has(/برغر|برجر|بيرغر|burger/i, name)) return 'burger';
  if (has(/صندويش|ساندويش|سندويش|سندويشات|شاورما|sandwich/i, name)) return 'sandwich';
  if (has(/بيتزا|pizza/i, name)) return 'pizza';
  if (has(/باستا|معكرونة|معكرونه|pasta/i, name)) return 'pasta';
  if (has(/مقبلات|مقبّلات|starter|appetizer/i, name)) return 'starters';
  if (has(/سلط|salad/i, name)) return 'salad';
  if (has(/فطور|ترويقة|breakfast/i, name)) return 'breakfast';
  if (has(/حلو|حلويات|dessert/i, name)) return 'dessert';
  if (has(/بارد|عصائر|عصير|ميلك|cold|juice/i, name)) return 'cold';
  if (has(/ساخن|قهوة|شاي|مشروب|hot|coffee|drink/i, name)) return 'hot';
  if (has(/وجب|أطباق|اطباق|غربي|شرقي|أكل|اكل|مأكولات|طبخ|meal|food|dish/i, name)) return 'meal';
  return 'other';
}

export const CAT_EN = {
  hot: 'HOT DRINKS', cold: 'COLD DRINKS', dessert: 'DESSERTS', shisha: 'SHISHA', burger: 'BURGERS', games: 'GAMES',
  sandwich: 'SANDWICHES', pizza: 'PIZZA', pasta: 'PASTA', starters: 'STARTERS', salad: 'SALADS', breakfast: 'BREAKFAST', meal: 'MAIN DISHES', other: 'MENU',
};

// قاموس: كلمات باسم الصنف ← رسمته. بيتجرّب بالترتيب (الأدق أولاً) بأي قسم.
const WORDS = [
  // ألعاب وتسالي
  [/شدة|شده|ورق|كوتشين|بلوت|تركس|ليخة|كونكان|uno|اونو|cards?/i, 'cards'],
  [/شطرنج|chess/i, 'chess'],
  [/^طاولة$|^طاولي|طاولة زهر|نرد|زهر|backgammon|dice/i, 'dice'],
  [/جكارو|جاكارو|ليدو|لودو|مونوبولي|سكرابل|دومينو|ludo|monopoly|domino/i, 'boardgame'],
  [/بلايستيشن|بلاي ستيشن|ps\d|playstation|فيفا|fifa|اكس بوكس|xbox/i, 'controller'],
  // مشروبات واضحة
  [/بيبسي|سفن|(^|\s)كولا|كوكا|ميرندا|فانتا|غازي|pepsi|(^|\s)cola|coca|7up|sprite/i, 'can'],   // «كولا» ككلمة لحالها (مو «بيناكولادا»)
  [/اينيرجي|انرجي|انيرجي|ريد ?بول|جاك ويستر|مونستر|باور هورس|energy|red ?bull|monster/i, 'energy'],
  [/^مياه|^ماء|^مي$|water/i, 'water'],
  [/متة|مته|mate/i, 'mate'],
  [/موهيتو|mojito|mohito/i, 'mojito'],
  [/بوظة|آيس كريم|ايس كريم|ايسكريم|جيلاتو(?! كافي)|ice ?cream/i, 'icecream'],
  // حلويات
  [/وافل|waffle/i, 'waffle'],
  [/كريب|crepe/i, 'crepe'],
  [/بان ?كيك|pancake/i, 'pancake'],
  [/براونيز|براوني|brownie/i, 'brownie'],
  [/سلطة فواكه|فروت سلاد|fruit salad/i, 'fruitbowl'],
  [/كيك|كيكة|تشيز ?كيك|كنافة|بقلاوة|cake|cheesecake/i, 'cake'],
  // أكل
  [/بيتزا|pizza/i, 'pizza'],
  [/شوربة|شوربا|soup/i, 'soup'],
  [/سلطة|فتوش|تبولة|سيزر|salad/i, 'salad'],
  [/باستا|معكرونة|الفريدو|اربياتا|سباغيتي|بيني|pasta|alfredo/i, 'pasta'],
  [/توموهوك|ستيك|انتركوت|فيليه|ريب ?اي|steak|tomahawk/i, 'steak'],
  [/فرايز|بطاطا|ودجز|fries|wedges/i, 'fries'],
  [/برغر|برجر|burger/i, 'burger'],
  [/حمص|متبل|بابا غنوج|محمرة|لبنة|hummus/i, 'dip'],
  [/بيض|عجة|فطور|breakfast|omelet/i, 'breakfast'],
];
const wordArt = (item) => (WORDS.find(([re]) => has(re, item)) || [])[1];

/** الرسمة المناسبة للصنف: اسم الصنف أولاً (إذا واضح)، وبعدين نوع القسم */
export function artFor(code, item) {
  // ألعاب: اسم اللعبة أو نرد
  if (code === 'games') return wordArt(item) && ['cards', 'chess', 'dice', 'boardgame', 'controller'].includes(wordArt(item)) ? wordArt(item) : 'dice';
  // بقسم الصندويش والبرغر: الشكل حسب القسم (حتى لو اسمه «بطاطا قشقوان» أو «كريسبي»)
  if (code === 'sandwich') return 'sandwich';
  if (code === 'burger') return 'burger';
  if (code === 'shisha') return 'shisha';
  const w = wordArt(item);
  if (w && !(code !== 'games' && ['cards', 'chess', 'dice', 'boardgame', 'controller'].includes(w))) return w;
  switch (code) {
    case 'pizza': return 'pizza';
    case 'pasta': return 'pasta';
    case 'starters': return 'dip';
    case 'salad': return 'salad';
    case 'breakfast': return 'breakfast';
    case 'dessert': return 'cake';
    case 'cold': return has(/فراب|شيك|ايس|آيس|أيس|سموذي|frappe|shake|smoothie|iced/i, item) && !has(/تي|tea/i, item) ? 'frappe' : 'juice';
    case 'meal': return has(/دجاج|تشيكن|زنجر|كريسبي|كرسبي|اسكالوب|كوردون|شيش|بيكاتا|كرانشي|chicken/i, item) ? 'chicken' : 'plate';
    case 'hot':
      if (has(/شاي|زهورات|بابونج|زنجبيل|كمون|ميلو|tea/i, item)) return 'tea';
      if (has(/اسبريسو|تركية|ميكاتو|espresso|macchiato/i, item)) return 'espresso';
      return 'cup';
    default:
      // قسم ما عرفناه من اسمه: منخمّن من اسم الصنف، وإذا ما عرفنا نجمة (مو صحن أكل)
      if (has(/دجاج|تشيكن|زنجر|كريسبي|اسكالوب/, item)) return 'chicken';
      if (has(/عصير|كوكتيل|ليموناضة|juice/i, item)) return 'juice';
      if (has(/قهوة|لاتيه|كابتشينو|نسكافيه|اسبريسو|coffee|latte/i, item)) return 'cup';
      if (has(/شاي|tea/i, item)) return 'tea';
      if (has(/صندويش|ساندويش|شاورما|رول|wrap/i, item)) return 'sandwich';
      return 'star';
  }
}

// ---------- النكهات: شارات صغيرة جنب الرسمة حسب اسم الصنف (لحد اتنين) ----------
// مثلاً «أركيلة مسكه ونعنع» = أركيلة + نقطة مسكة + ورقة نعنع، «ميلك شيك فريز» = كاسة + فريز
export const FLAVORS = {
  mint: '<path d="M30 60C28 42 32 24 44 6"/><path d="M31 42c-13-3-22 4-24 15 11 2 22-3 24-15z"/><path d="M35 27c11-9 22-7 26 2-9 7-20 7-26-2z"/><path d="M40 15c-7-8-5-14 0-14 5 2 5 8 0 14z"/><path d="M14 52c6-3 11-6 16-9M44 28c5 0 9 0 13 1"/>',
  musk: '<rect x="8" y="18" width="28" height="18" rx="8" transform="rotate(-14 22 27)"/><rect x="28" y="32" width="28" height="18" rx="8" transform="rotate(10 42 41)"/><path d="M14 24c3-2 8-3 12-2M34 38c4-1 8-1 12 1"/>',
  grapes: '<circle cx="24" cy="26" r="7"/><circle cx="40" cy="26" r="7"/><circle cx="32" cy="38" r="7"/><circle cx="20" cy="40" r="6"/><circle cx="44" cy="40" r="6"/><circle cx="32" cy="52" r="6"/><path d="M32 19V8M32 12c6-4 12-2 14 2"/>',
  berries: '<circle cx="22" cy="40" r="10"/><circle cx="42" cy="40" r="10"/><circle cx="32" cy="23" r="10"/><path d="M32 13c2-4 6-6 10-6"/>',
  strawberry: '<path d="M32 56C18 46 12 34 14 26c2-6 10-8 18-6 8-2 16 0 18 6 2 8-4 20-18 30z"/><path d="M22 18l10 6 10-6M32 24V10"/><path d="M24 32h.01M32 38h.01M40 32h.01M28 45h.01M36 45h.01"/>',
  lemon: '<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="16"/><path d="M32 16v32M16 32h32M21 21l22 22M43 21L21 43"/>',
  orange: '<circle cx="32" cy="36" r="20"/><path d="M32 16c0-6 6-8 12-6-2 6-6 8-12 6z"/><path d="M25 30h.01M38 33h.01M30 44h.01M41 43h.01"/>',
  mango: '<path d="M18 44c-6-14 6-30 22-30 10 0 14 10 10 20-4 12-24 24-32 10z"/><path d="M40 14c2-4 6-6 10-6"/>',
  pineapple: '<path d="M20 40c0-10 6-16 12-16s12 6 12 16-6 18-12 18-12-8-12-18z"/><path d="M22 34l20 16M42 34L22 50"/><path d="M32 24l-7-14M32 24l7-14M32 24V8"/>',
  kiwi: '<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="8"/><path d="M32 17v3M32 44v3M17 32h3M44 32h3M22 22l2 2M40 40l2 2M42 22l-2 2M22 42l2-2"/>',
  banana: '<path d="M12 22c4 22 24 34 44 26-16-2-30-10-36-28z"/><path d="M12 22l-2-6"/>',
  peach: '<path d="M32 54c-14 0-22-10-20-22 2-10 10-16 20-14 10-2 18 4 20 14 2 12-6 22-20 22z"/><path d="M32 18c-2 10-2 24 0 36"/><path d="M32 18c4-6 10-8 16-6-2 6-8 8-16 6z"/>',
  biscuit: '<rect x="10" y="16" width="44" height="32" rx="6"/><path d="M18 24h28M18 32h28M18 40h28"/>',
  cookie: '<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="14"/><path d="M26 28h.01M38 28h.01M32 38h.01"/>',
  chocolate: '<rect x="14" y="10" width="36" height="44" rx="4"/><path d="M14 24h36M14 38h36M32 10v44"/>',
  caramel: '<path d="M10 18h44v10c-4 0-4 8-8 8s-4-6-8-6-4 12-8 12-4-10-8-10-4 6-8 6-4-10-4-10z"/>',
  hazelnut: '<path d="M32 56c-12 0-18-10-18-20 0-8 8-14 18-14s18 6 18 14c0 10-6 20-18 20z"/><path d="M16 26c4-10 28-10 32 0"/><path d="M32 22V10"/>',
  pistachio: '<path d="M18 46c-8-14 2-34 18-34 12 0 16 14 10 26-6 14-22 20-28 8z"/><path d="M26 40c2-10 8-18 16-20"/>',
  vanilla: '<circle cx="32" cy="32" r="6"/><path d="M32 26c-6-8 0-16 0-16s6 8 0 16M38 32c8-6 16 0 16 0s-8 6-16 0M32 38c6 8 0 16 0 16s-6-8 0-16M26 32c-8 6-16 0-16 0s8-6 16 0"/>',
  cinnamon: '<path d="M14 48L44 18M22 54L52 24"/><circle cx="46" cy="17" r="5"/><circle cx="53" cy="25" r="5"/>',
  honey: '<path d="M32 10l18 10v22L32 52 14 42V20z"/><path d="M32 22l8 5v10l-8 5-8-5V27z"/>',
  heart: '<path d="M32 52S10 38 10 24a11 11 0 0 1 22-4 11 11 0 0 1 22 4c0 14-22 28-22 28z"/>',
  candy: '<circle cx="32" cy="32" r="12"/><path d="M20 32l-12-8v16zM44 32l12-8v16z"/><path d="M26 26l12 12"/>',
  palm: '<path d="M32 58V28"/><path d="M32 28C26 18 14 16 8 20M32 28c6-10 18-12 24-8M32 28c-8-2-18 4-20 12M32 28c8-2 18 4 20 12M32 28c0-8 4-16 10-20"/>',
  crown: '<path d="M10 48l4-26 12 12 6-18 6 18 12-12 4 26z"/><path d="M10 54h44"/>',
  ring: '<circle cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="8"/>',
  chili: '<path d="M48 14c-6 2-8 8-8 8-10 6-22 18-28 30 18-2 32-14 34-28"/><path d="M40 22c2-4 8-6 12-4"/>',
  cheese: '<path d="M8 40l40-20 8 6v20H8z"/><path d="M8 40h48"/><circle cx="22" cy="46" r="2"/><circle cx="40" cy="34" r="2"/>',
  mushroom: '<path d="M10 32a22 16 0 0 1 44 0z"/><path d="M26 32v16a6 6 0 0 0 12 0V32"/>',
  flame: '<path d="M32 56c-12 0-18-8-18-18 0-10 8-14 10-24 6 4 8 10 8 14 2-4 6-6 6-10 8 6 12 14 12 20 0 10-6 18-18 18z"/>',
  ginger: '<path d="M14 40c0-8 8-10 12-6 2-8 12-10 14-2 6-4 14 0 12 8-2 6-10 8-14 6-4 6-14 8-20 2-4-2-4-6-4-8z"/><path d="M24 26l-4-10M40 30l4-12"/>',
  coconut: '<circle cx="32" cy="34" r="20"/><path d="M20 26c4-4 8-4 12 0M30 26c4-4 8-4 12 0"/><circle cx="26" cy="20" r="2"/><circle cx="38" cy="20" r="2"/>',
  blue: '<path d="M32 8c10 16 18 24 18 34a18 18 0 0 1-36 0c0-10 8-18 18-34z"/><path d="M22 40h20M24 47h16"/>',
  fruits: '<path d="M22 30c-8 0-12 6-12 13s5 13 12 13 12-6 12-13-4-13-12-13z"/><path d="M22 30c0-6 4-10 10-10"/><path d="M38 56c-2-12 4-24 16-28-1 12-6 22-16 28z"/><path d="M42 18c4-6 10-7 14-3-4 6-10 6-14 3z"/>',
  sparkle: '<path d="M32 8l5 19 19 5-19 5-5 19-5-19-19-5 19-5z"/>',
};

// كلمة باسم الصنف ← نكهة (بالترتيب: أول تطابقين بيطلعوا)
const FLAVOR_WORDS = [
  [/نعنع|نعناع|مينت|mint/i, 'mint'],
  [/مسكه|مسكة|مستكة|musk/i, 'musk'],
  [/عنب|grape/i, 'grapes'],
  [/بلو ?بيري|بلوبيري|blueberry|بلاك ?بيري|blackberry|ميكس ?بيري|ميك ?بيري|توت|(^|\s)بيري|berries/i, 'berries'],   // مو «ستروبيري»
  [/فريز|فراولة|فراوله|ستروبيري|strawberry/i, 'strawberry'],
  [/ليمون|ليمونادة|lemon/i, 'lemon'],
  [/برتقال|orange/i, 'orange'],
  [/مانغا|منغا|مانجا|مانجو|mango/i, 'mango'],
  [/أناناس|اناناس|pineapple/i, 'pineapple'],
  [/كيوي|kiwi/i, 'kiwi'],
  [/(^|\s)موز(\s|$)|banana/i, 'banana'],   // «موز» ككلمة (مو «موزاريلا»)
  [/دراق|خوخ|peach/i, 'peach'],
  [/جوز الهند|كوكونت|coconut/i, 'coconut'],
  [/لوتس|lotus/i, 'biscuit'],
  [/أوريو|اوريو|oreo/i, 'cookie'],
  [/نوتيلا|شوكولا|شوكلا|شوكلت|شوكليت|شوكولاته|موكا|براونيز|سنيكرز|nutella|choco|mocha|snickers/i, 'chocolate'],
  [/كراميل|caramel/i, 'caramel'],
  [/بندق|hazelnut/i, 'hazelnut'],
  [/بستاشيو|بيستاشيو|فستق|pistachio/i, 'pistachio'],
  [/فانيلا|vanilla/i, 'vanilla'],
  [/قرفه|قرفة|cinnamon/i, 'cinnamon'],
  [/عسل|honey/i, 'honey'],
  [/زنجبيل|ginger/i, 'ginger'],
  [/(^|\s)لوف|love|حب/i, 'heart'],
  [/كاندي|candy|حلاو/i, 'candy'],
  [/نخله|نخلة|palm/i, 'palm'],
  [/فاخر|ملكي|رويال|royal|premium/i, 'crown'],
  [/بولو|polo/i, 'ring'],
  [/سبايسي|حار|فاير|هلبينو|اربياتا|ماكسيكانو|مكسيكي|spicy|hot sauce|jalape|arrabbiata/i, 'chili'],
  [/جبنة|جبن|تشيز|قشقوان|موزاريلا|مونزريلا|شيدر|cheese/i, 'cheese'],
  [/ماشروم|فطر|mushroom/i, 'mushroom'],
  [/باربكيو|مدخن|مدخّن|مشوي|bbq|barbecue|smoked/i, 'flame'],
  [/(^|\s)بلو(\s|$)|هاشتاق بلو|blue/i, 'blue'],
  [/فواكه|فروت|fruits?/i, 'fruits'],
  [/دوز|ديلي دوز|dose/i, 'sparkle'],
];

/** نكهات الصنف من اسمه (لحد اتنين، بلا تكرار) */
export function flavorsOf(item) {
  const name = String(item || '');
  const hits = [];
  FLAVOR_WORDS.forEach(([re, f]) => {
    const m = name.match(re);
    if (m && !hits.some((h) => h.f === f)) hits.push({ f, at: m.index });
  });
  // «بلو بيري» توت، مو لون أزرق
  const list = hits.some((h) => h.f === 'berries') ? hits.filter((h) => h.f !== 'blue') : hits;
  return list.sort((a, b) => a.at - b.at).slice(0, 2).map((h) => h.f);   // بترتيبها بالاسم
}

// وين بتنحط النكهة متل زينة على المنتج: [x, y, حجم] للنكهة الأولى والتانية
const GARNISH = {
  shisha: [[30, 30, 0.5], [2, 28, 0.55]],          // ملفوفة حوالي قاعدة الأركيلة (الأولى يمين متل الاسم)
  cup: [[34, 0, 0.44], [0, 30, 0.42]], tea: [[34, 0, 0.44], [0, 30, 0.42]], espresso: [[34, 4, 0.42], [0, 30, 0.4]],
  frappe: [[36, 0, 0.42], [0, 30, 0.42]], juice: [[36, 0, 0.42], [0, 32, 0.42]], mojito: [[0, 6, 0.42], [0, 32, 0.42]],
  can: [[36, 18, 0.42], [0, 18, 0.42]], energy: [[36, 18, 0.42], [0, 18, 0.42]], mate: [[36, 0, 0.42], [0, 32, 0.42]],
  // حلويات: الإضافة فوق الحلو
  pancake: [[22, -4, 0.42], [40, 14, 0.36]], waffle: [[34, -6, 0.44], [-4, 34, 0.4]], crepe: [[36, -6, 0.42], [-2, -6, 0.38]],
  brownie: [[36, -8, 0.42], [-2, -4, 0.38]], cake: [[34, -2, 0.42], [-2, 8, 0.36]], icecream: [[36, 0, 0.42], [0, 8, 0.38]],
  // أكل: الإضافة جنب الطبق أو فوقه
  burger: [[36, 30, 0.44], [-2, 30, 0.42]], sandwich: [[22, -8, 0.44], [40, 34, 0.38]], chicken: [[-2, 30, 0.44], [36, 34, 0.4]],
  plate: [[22, 20, 0.36], [38, -4, 0.36]], fries: [[38, 30, 0.42], [-4, 30, 0.4]], pasta: [[36, -6, 0.42], [-2, -4, 0.38]],
  salad: [[36, -6, 0.42], [-2, -4, 0.38]], pizza: [[38, 30, 0.4], [-2, 30, 0.38]], steak: [[36, 30, 0.42], [-2, 34, 0.4]],
  soup: [[38, 0, 0.4], [-2, 0, 0.38]], dip: [[36, -2, 0.42], [-2, -2, 0.38]], breakfast: [[38, 30, 0.4], [-2, 30, 0.38]],
};

/** الرسمة كاملة: النكهة ملفوفة على المنتج متل الزينة (نفس اللون، أفتح، بلا دواير)، والمنتج قدّام بحجمه الكامل */
export function artSvg(code, item) {
  const kind = artFor(code, item);
  const base = ART[kind] || ART.star;
  const fl = ['fruitbowl'].includes(kind) ? [] : flavorsOf(item);
  if (!fl.length) return base;
  const spots = GARNISH[kind] || [[34, 0, 0.44], [0, 32, 0.42]];
  const back = fl.map((f, i) => { const [x, y, k] = spots[i]; return `<g transform="translate(${x} ${y}) scale(${k})">${FLAVORS[f]}</g>`; }).join('');
  return `<g class="fl-back">${back}</g>${base}`;
}
