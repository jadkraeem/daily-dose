# -*- coding: utf-8 -*-
"""بناء النسخة المتصلة بالقاعدة الحقيقية من مجلد pro/.

  python -I tools/build.py next    ← مجلد next/ (تجربة قبل الإطلاق، قاعدة حقيقية)
  python -I tools/build.py live    ← المجلد الرئيسي (الموقع الرسمي). النسخة السابقة بتنحفظ بـ old/v1/

المفتاح المستعمل هو المفتاح العام (publishable) فقط، وهو مصمم ليكون ظاهراً بالمتصفح.
"""
import io
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'pro')
URL = 'https://zvwhiqjmydyyswwqmcwy.supabase.co'
AI = 'https://daily-dose-assistant.dailydosecafe.workers.dev'
KEY = 'sb_publishable_w0-bscTi4h8ExH_BQD_3Ig_tGUx7qUX'
PAGES = ['index.html', 'casher.html', 'kitchen.html', 'loyalty.html', 'waiter.html']
DIRS = ['css', 'js', 'icons', 'vendor', 'downloads']
FILES = PAGES + ['sw.js', 'app-menu.webmanifest', 'app-casher.webmanifest', 'app-kitchen.webmanifest', 'app-loyalty.webmanifest', 'app-waiter.webmanifest']


def load(path):
    return io.open(path, encoding='utf-8', newline='').read().replace('\r\n', '\n')


def save(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    io.open(path, 'w', encoding='utf-8', newline='\n').write(text)


def swap(text, old, new, where):
    assert old in text, (where, old[:70])
    return text.replace(old, new)


def main(mode):
    assert mode in ('next', 'live')
    live = mode == 'live'
    dest = ROOT if live else os.path.join(ROOT, 'next')
    if live:
        backup = os.path.join(ROOT, 'old', 'v1')
        if not os.path.exists(backup):   # نسخة واحدة من الموقع السابق للرجوع إليه
            os.makedirs(backup)
            for name in os.listdir(ROOT):
                path = os.path.join(ROOT, name)
                if os.path.isfile(path) and name != '.gitignore':
                    shutil.copy(path, backup)
    for name in DIRS:
        shutil.copytree(os.path.join(SRC, name), os.path.join(dest, name), dirs_exist_ok=True)
    for name in FILES:
        shutil.copy(os.path.join(SRC, name), os.path.join(dest, name))
    os.remove(os.path.join(dest, 'vendor', 'local-backend.js'))
    shutil.copy(os.path.join(ROOT, 'tools', 'supabase-js.js'), os.path.join(dest, 'vendor', 'supabase.js'))

    save(os.path.join(dest, 'js', 'config.js'), f"""// Daily Dose — إعدادات الاتصال. المفتاح هنا عام (publishable) ولا يوجد أي مفتاح سري.
export const SUPABASE_URL = '{URL}';
export const SUPABASE_PUBLISHABLE_KEY = '{KEY}';
export const DB_SCHEMA = 'cafe';
export const LOYALTY_STORE = '{'dd-loyalty-code' if live else 'ddnext-loyalty-code'}';
export const AUTH_STORE = 'dd-cafe-auth';
export const AI_WORKER_URL = '{AI}';
""")
    connect = f"connect-src 'self' {URL} {URL.replace('https://', 'wss://')} {AI};"
    for page in PAGES:
        path = os.path.join(dest, page)
        s = load(path)
        s = swap(s, '<script src="vendor/local-backend.js"></script>', '<script src="vendor/supabase.js"></script>', page)
        s = swap(s, "connect-src 'self';", connect, page)
        if live and page in ('index.html', 'loyalty.html'):
            s = s.replace('<meta name="robots" content="noindex">\n', '')
        save(path, s)
    prefix = 'dailydose-' if live else 'ddnext-'
    sw = load(os.path.join(dest, 'sw.js'))
    version = re.search(r"const CACHE = 'ddpro-v(\d+)';", sw).group(1)
    # رقم النسخة على كل ملف: المتصفح ما بيخلط ملفات نسخة قديمة مع الجديدة
    tag = f'?v={100 + int(version)}'
    for page in PAGES:
        path = os.path.join(dest, page)
        s = re.sub(r'((?:src|href)="(?:js|css|vendor)/[^"?]+\.(?:js|css))"', r'\1' + tag + '"', load(path))
        save(path, s)
    for folder, _, names in os.walk(os.path.join(dest, 'js')):
        for name in names:
            if name.endswith('.js'):
                path = os.path.join(folder, name)
                save(path, re.sub(r"(from\s+'\.{1,2}/[^'?]+\.js)'", r"\1" + tag + "'", load(path)))
    sw = sw.replace(f"const CACHE = 'ddpro-v{version}';", f"const CACHE = '{prefix}{'v' + str(100 + int(version))}';")
    sw = swap(sw, "k.startsWith('ddpro-')", f"k.startsWith('{prefix}')", 'sw.js')
    save(os.path.join(dest, 'sw.js'), sw)
    for name in FILES:
        if name.endswith('.webmanifest'):
            path = os.path.join(dest, name)
            s = load(path).replace('"short_name": "تجريبي · ', '"short_name": "' + ('' if live else 'جديد · '))
            save(path, s)
    print('انبنى:', mode, '←', dest)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '')
