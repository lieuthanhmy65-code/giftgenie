// Bilingual UI copy. English is the default (judges); Chinese is for the
// real users — classmates and friends. Toggle is wired in main.ts and
// persisted in localStorage. Elements opt in with data-i18n (textContent)
// or data-i18n-ph (placeholder attribute).

export type Lang = 'en' | 'zh';

type Dict = Record<string, string>;

export const dict: Record<Lang, Dict> = {
  en: {
    'app.title': 'GiftGenie',
    'app.headline': 'The right gift. The right words.',
    'app.tagline': "Tell us who it's for — AI finds the gift and writes the card.",

    'gift.title': '🎁 Gift Finder',
    'gift.recipient': 'Who is it for?',
    'gift.recipientPh': 'e.g. my roommate Amy',
    'gift.relationship': 'Relationship',
    'gift.budget': 'Budget',
    'gift.interests': 'Their interests',
    'gift.interestsPh': 'e.g. drawing, coffee, K-pop',
    'gift.notes': 'Anything else? (optional)',
    'gift.notesPh': 'e.g. hates socks, loves handmade things',
    'gift.button': 'Find gift ideas',
    'gift.resultsTitle': 'Gift ideas picked for them',
    'gift.makeCard': 'Make a card for this gift',
    'gift.needRecipient': 'Tell us who the gift is for first.',

    'rel.friend': 'Friend',
    'rel.classmate': 'Classmate',
    'rel.roommate': 'Roommate',
    'rel.partner': 'Partner',
    'rel.family': 'Family',
    'rel.teacher': 'Teacher',
    'rel.coworker': 'Coworker',

    'budget.1': 'Under $10',
    'budget.2': '$10 – $20',
    'budget.3': '$20 – $50',
    'budget.4': '$50 – $100',
    'budget.5': 'Over $100',

    'card.title': '💌 Card Maker',
    'card.to': 'To',
    'card.toPh': 'e.g. Amy',
    'card.from': 'From (optional)',
    'card.fromPh': 'e.g. Alex',
    'card.tone': 'Tone',
    'card.theme': 'Card style',
    'card.details': 'Mention something personal (optional)',
    'card.detailsPh': 'e.g. thank her for helping me move dorms; wish her luck on finals',
    'card.button': 'Generate my card',
    'card.regen': 'Write another',
    'card.needTo': 'Who is the card for?',
    'card.dear': 'Dear',
    'card.signoff': 'With love,',

    'tone.warm': 'Warm',
    'tone.funny': 'Funny',
    'tone.romantic': 'Romantic',
    'tone.cute': 'Cute',
    'tone.formal': 'Formal',

    'theme.classic': 'Classic red',
    'theme.night': 'Snowy night',
    'theme.gold': 'Golden glow',

    'share.button': 'Copy share link',
    'share.copied': 'Share link copied! Send it to them 🎄',
    'share.hint':
      'The card travels inside the link — whoever opens it sees this exact card.',

    'shared.kicker': 'Someone made you a Christmas card',
    'shared.makeOwn': 'Make your own card',

    'status.loading': 'AI is thinking…',
    'status.retrying': 'Still trying… (free tier is busy)',
    'status.busy': 'The AI is busy right now (free tier!). Wait a few seconds and try again.',
    'status.error': 'Something went wrong. Check your connection and try again.',

    'footer.note': 'Built for Merry Shipmas 2026 · Dec 12–19 · Free AI gift & card studio',
  },
  zh: {
    'app.title': 'GiftGenie',
    'app.headline': '礼物选得对，祝福写得好。',
    'app.tagline': '告诉我们送给谁，AI 帮你挑礼物、写贺卡。',

    'gift.title': '🎁 礼物推荐',
    'gift.recipient': '送给谁？',
    'gift.recipientPh': '比如：我的室友小艾',
    'gift.relationship': '关系',
    'gift.budget': '预算',
    'gift.interests': 'TA 的喜好',
    'gift.interestsPh': '比如：画画、咖啡、追星',
    'gift.notes': '补充一句？（可选）',
    'gift.notesPh': '比如：不喜欢袜子，喜欢手工小物',
    'gift.button': '帮我挑礼物',
    'gift.resultsTitle': '为 TA 挑的礼物',
    'gift.makeCard': '为这个礼物写张卡',
    'gift.needRecipient': '先告诉我们送给谁吧。',

    'rel.friend': '朋友',
    'rel.classmate': '同学',
    'rel.roommate': '室友',
    'rel.partner': '对象',
    'rel.family': '家人',
    'rel.teacher': '老师',
    'rel.coworker': '同事',

    'budget.1': '50 元以内',
    'budget.2': '50 – 100 元',
    'budget.3': '100 – 200 元',
    'budget.4': '200 – 500 元',
    'budget.5': '500 元以上',

    'card.title': '💌 贺卡生成',
    'card.to': '写给',
    'card.toPh': '比如：小艾',
    'card.from': '落款（可选）',
    'card.fromPh': '比如：阿哲',
    'card.tone': '语气',
    'card.theme': '卡片样式',
    'card.details': '提一句专属的事（可选）',
    'card.detailsPh': '比如：谢谢她帮我搬宿舍，祝她期末顺利',
    'card.button': '生成我的贺卡',
    'card.regen': '换一张',
    'card.needTo': '贺卡写给谁？',
    'card.dear': '亲爱的',
    'card.signoff': '——',

    'tone.warm': '温暖走心',
    'tone.funny': '搞笑活泼',
    'tone.romantic': '甜蜜浪漫',
    'tone.cute': '可爱元气',
    'tone.formal': '正式得体',

    'theme.classic': '经典红',
    'theme.night': '雪夜蓝',
    'theme.gold': '金色暖光',

    'share.button': '复制分享链接',
    'share.copied': '链接已复制！发给 TA 吧 🎄',
    'share.hint': '贺卡就藏在链接里——对方打开看到的正是这一张。',

    'shared.kicker': '有人给你做了一张圣诞贺卡',
    'shared.makeOwn': '我也做一张',

    'status.loading': 'AI 正在想…',
    'status.retrying': '还在努力生成…（免费额度有点挤）',
    'status.busy': 'AI 现在有点忙（免费额度！），等几秒再试一次。',
    'status.error': '出了点问题，检查一下网络再试。',

    'footer.note': '为 Merry Shipmas 2026 而做 · 12 月 12–19 日 · 免费 AI 礼物与贺卡小站',
  },
};

export function getInitialLang(): Lang {
  const saved = localStorage.getItem('giftgenie-lang');
  if (saved === 'zh' || saved === 'en') return saved;
  // First visit: Chinese-speaking classmates get Chinese, everyone else
  // (including hackathon judges) gets English.
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function applyLang(lang: Lang): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && dict[lang][key] !== undefined) el.textContent = dict[lang][key];
  });
  document
    .querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-i18n-ph]')
    .forEach((el) => {
      const key = el.dataset.i18nPh;
      if (key && dict[lang][key] !== undefined) el.placeholder = dict[lang][key];
    });
  const toggle = document.getElementById('lang-toggle');
  if (toggle) toggle.textContent = lang === 'en' ? '中文' : 'EN';
  localStorage.setItem('giftgenie-lang', lang);
}

export function t(key: string, lang: Lang): string {
  return dict[lang][key] ?? key;
}
