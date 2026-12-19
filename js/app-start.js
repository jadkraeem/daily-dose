// =========================================================
// Daily Dose — بداية تطبيق أندرويد: دخول واحد للجميع، ثم الانتقال إلى شاشة كل دور
// =========================================================
import { $, staffGate } from './common.js?v=192';
import { pinPad } from './pin-pad.js?v=192';

const PAGE = { manager: 'casher.html', cashier: 'casher.html', kitchen: 'kitchen.html', waiter: 'waiter.html', shisha: 'waiter.html' };

staffGate({
  root: $('#app'),
  allowed: Object.keys(PAGE),
  title: 'تسجيل الدخول',
  login: (el) => pinPad(el, { title: 'تسجيل الدخول', emailLink: true }),
  onReady: (profile) => location.replace(`${PAGE[profile.role]}?s=main`),
});
