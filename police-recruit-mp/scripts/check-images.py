# -*- coding: utf-8 -*-
"""检查导出图片的尺寸分布，排查装饰性碎片"""
import os
import struct

ROOT = r'e:\public\materials'

def jpeg_size(path):
    with open(path, 'rb') as f:
        data = f.read()
    i = 2
    while i < len(data) - 9:
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack('>HH', data[i + 5:i + 9])
            return w, h
        seg = struct.unpack('>H', data[i + 2:i + 4])[0]
        i += 2 + seg
    return None

def png_size(path):
    with open(path, 'rb') as f:
        f.read(16)
        w, h = struct.unpack('>II', f.read(8))
    return w, h

for pid in ['A01', 'A02', 'B01', 'C28', 'C29', 'C32', 'C34', 'C35', 'C36']:
    d = os.path.join(ROOT, pid, 'images')
    if not os.path.isdir(d):
        continue
    sizes = []
    for fn in sorted(os.listdir(d)):
        p = os.path.join(d, fn)
        wh = jpeg_size(p) if fn.endswith(('jpeg', 'jpg')) else png_size(p)
        if wh:
            sizes.append((wh, os.path.getsize(p), fn))
    small = [s for s in sizes if s[0][0] < 260 or s[0][1] < 200]
    biggest = sorted(sizes, key=lambda s: -s[1])[:3]
    print(f'{pid}: {len(sizes)} 张, 可疑小图 {len(small)}')
    for wh, sz, fn in small[:5]:
        print(f'   小 {fn} {wh[0]}x{wh[1]} {sz//1024}KB')
    for wh, sz, fn in biggest:
        print(f'   大 {fn} {wh[0]}x{wh[1]} {sz//1024}KB')
