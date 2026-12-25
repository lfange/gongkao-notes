# -*- coding: utf-8 -*-
"""校验转换产物：README 齐全、图片引用无断链、无残留水印"""
import os
import re

ROOT = r'e:\public\materials'
IDS = ['A01', 'A02', 'B01', 'C09', 'C28', 'C29', 'C32', 'C34', 'C35', 'C36']
WM = ['金盾招警', '专注公安', '半月谈', '关注公众号']

bad = 0
for pid in IDS:
    rp = os.path.join(ROOT, pid, 'README.md')
    if not os.path.isfile(rp):
        print(f'[FAIL] {pid} 缺 README.md')
        bad += 1
        continue
    text = open(rp, encoding='utf-8').read()
    # 图片引用断链
    imgs = re.findall(r'<img src="materials/' + pid + r'/images/([^"]+)"', text)
    missing = [f for f in imgs if not os.path.isfile(os.path.join(ROOT, pid, 'images', f))]
    orphan = []
    idir = os.path.join(ROOT, pid, 'images')
    if os.path.isdir(idir):
        used = set(imgs)
        orphan = [f for f in os.listdir(idir) if f not in used]
    wm = [w for w in WM if w in text]
    status = 'OK'
    if missing or wm:
        status = 'FAIL'
        bad += 1
    print(f'[{status}] {pid}: {len(text)}字, 引用图{len(imgs)}(断链{len(missing)}), '
          f'未引用图{len(orphan)}, 水印{wm}')
print('\n' + ('全部通过' if not bad else f'{bad} 个文档有问题'))
