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
  plus: '<path d="M32 14v36M14 32h36"/>', minus: '<path d="M14 32h36"/>',
};

const has = (re, s) => re.test(String(s || ''));

/** نوع القسم من اسمه (للعنوان الإنكليزي والرسمة الافتراضية) */
export function catCode(name) {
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
  if (has(/وجب|أطباق|اطباق|غربي|شرقي|أكل|اكل|مأكولات|مقبلات|طبخ|meal|food|dish/i, name)) return 'meal';
  return 'other';
}

export const CAT_EN = {
  hot: 'HOT DRINKS', cold: 'COLD DRINKS', dessert: 'DESSERTS', shisha: 'SHISHA', burger: 'BURGERS',
  sandwich: 'SANDWICHES', pizza: 'PIZZA', pasta: 'PASTA', starters: 'STARTERS', salad: 'SALADS', breakfast: 'BREAKFAST', meal: 'MAIN DISHES', other: 'MENU',
};

/** الرسمة المناسبة للصنف: اسم الصنف أولاً (إذا واضح)، وبعدين نوع القسم */
export function artFor(code, item) {
  // أصناف واضحة من اسمها بأي قسم
  if (has(/بيبسي|سفن|كولا|ميرندا|غازي|pepsi|cola|7up/i, item)) return 'can';
  if (has(/^مياه|^ماء|water/i, item)) return 'water';
  if (has(/متة|مته/, item)) return 'mate';
  if (has(/بيتزا|pizza/i, item)) return 'pizza';
  if (has(/سلطة|salad/i, item)) return 'salad';
  if (has(/شوربة|شوربا|soup/i, item)) return 'soup';
  if (has(/بوظة|آيس كريم|ايس كريم|جيلاتو(?! كافي)/, item)) return 'icecream';
  switch (code) {
    case 'shisha': return 'shisha';
    case 'burger': return 'burger';
    case 'sandwich': return 'sandwich';
    case 'pizza': return 'pizza';
    case 'pasta': return 'pasta';
    case 'starters': return has(/بطاطا|فرايز|ودجز|fries/i, item) ? 'fries' : has(/سلطة|فتوش|تبولة/, item) ? 'salad' : has(/شوربة|شوربا/, item) ? 'soup' : 'dip';
    case 'salad': return 'salad';
    case 'breakfast': return 'breakfast';
    case 'dessert': return has(/بان كيك|وافل|كريب/, item) ? 'pancake' : 'cake';
    case 'cold': return has(/فراب|شيك|ايس|آيس|أيس|سموذي/, item) ? 'frappe' : 'juice';
    case 'meal':
      if (has(/فرايز|بطاطا|fries/i, item)) return 'fries';
      if (has(/برغر|برجر/, item)) return 'burger';
      if (has(/دجاج|تشيكن|زنجر|كريسبي|chicken/i, item)) return 'chicken';
      return 'plate';
    case 'hot':
      if (has(/شاي|زهورات|بابونج|زنجبيل|كمون|ميلو/, item)) return 'tea';
      if (has(/اسبريسو|تركية|ميكاتو/, item)) return 'espresso';
      return 'cup';
    default:
      // قسم ما عرفناه من اسمه: منخمّن من اسم الصنف
      if (has(/برغر|برجر/, item)) return 'burger';
      if (has(/صندويش|ساندويش|شاورما|رول/, item)) return 'sandwich';
      if (has(/فرايز|بطاطا/, item)) return 'fries';
      if (has(/دجاج|تشيكن|زنجر|كريسبي|اسكالوب/, item)) return 'chicken';
      if (has(/عصير|كوكتيل|موهيتو|ليموناضة/, item)) return 'juice';
      if (has(/قهوة|لاتيه|كابتشينو|نسكافيه|اسبريسو/, item)) return 'cup';
      if (has(/شاي/, item)) return 'tea';
      if (has(/كيك|كريب|وافل|حلو|براونيز|تشيز/, item)) return 'cake';
      return 'plate';
  }
}
