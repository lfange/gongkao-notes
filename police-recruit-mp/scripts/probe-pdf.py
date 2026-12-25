# -*- coding: utf-8 -*-
"""探查 PDF 文本结构：字号分布、图片块数量，输出首页文本样例"""
import sys
import collections
import fitz

def probe(path):
    d = fitz.open(path)
    sizes = collections.Counter()
    img_blocks = 0
    text_blocks = 0
    for pno in range(min(d.page_count, 10)):
        pg = d[pno]
        dd = pg.get_text('dict')
        for b in dd['blocks']:
            if b['type'] == 1:
                img_blocks += 1
                continue
            text_blocks += 1
            for line in b['lines']:
                for sp in line['spans']:
                    t = sp['text'].strip()
                    if t:
                        sizes[round(sp['size'], 1)] += len(t)
    print(f'--- {path}  共{d.page_count}页')
    print('字号(字符数):', sorted(sizes.items(), key=lambda x: -x[1])[:6])
    print(f'前10页 文本块{text_blocks} 图片块{img_blocks}')
    # 首页前 8 个非空行：文字 + 字号 + 粗体
    shown = 0
    for b in d[0].get_text('dict')['blocks']:
        if b['type'] != 0:
            continue
        for line in b['lines']:
            line_text = ''.join(sp['text'] for sp in line['spans']).strip()
            if not line_text:
                continue
            sp0 = line['spans'][0]
            bold = bool(sp0['flags'] & 16)
            print(f'  [{sp0["size"]:.1f}{"/B" if bold else ""}] {line_text[:48]}')
            shown += 1
            if shown >= 8:
                return

if __name__ == '__main__':
    for pid in sys.argv[1:]:
        probe(rf'e:\public\materials\{pid}\document.pdf')
