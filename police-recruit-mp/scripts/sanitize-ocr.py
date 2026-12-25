# -*- coding: utf-8 -*-
"""对已生成的 OCR README 就地应用水印清洗（与 ocr-to-md.py 同一规则，免重跑 OCR）"""
import os
import re
import sys
import importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('ocrmod', os.path.join(HERE, 'ocr-to-md.py'))
m = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(m)

ROOT = r'e:\public\materials'
IDS = sys.argv[1:] or [
    'C10', 'C11', 'C12', 'C13', 'C14', 'C23', 'C24', 'C25', 'C26', 'C27',
    'C30', 'C31', 'C33'
]

for pid in IDS:
    p = os.path.join(ROOT, pid, 'README.md')
    if not os.path.isfile(p):
        print('[skip]', pid)
        continue
    lines = open(p, encoding='utf-8').read().split('\n')
    out = []
    dropped = 0
    for ln in lines:
        if ln.strip() in m.OCR_NOISE_EXACT:
            dropped += 1
            continue
        if m.OCR_HEADER_RE.search(ln) and (m.OCR_HEADER_PREFIX_RE.match(ln.strip()) or len(ln.strip()) <= 40):
            dropped += 1
            continue
        new = ln
        for s in m.OCR_INLINE_STRIP:
            new = new.replace(s, '')
        new = re.sub(r'^OK\s+(?=第)', '', new)
        if new != ln:
            dropped += 1
        if new != ln:
            dropped += 1
            # 收敛粗体标记内的尾部空白，如 **10.ABC ** -> **10.ABC**
            new = re.sub(r'\*\*([^*]+?)\s*\*\*', r'**\1**', new)
        out.append(new)
    text = re.sub(r'\n{3,}', '\n\n', '\n'.join(out))
    open(p, 'w', encoding='utf-8').write(text)
    print(f'[ok] {pid}: 清洗/删除 {dropped} 行')
