# -*- coding: utf-8 -*-
"""扫描 materials 下所有 PDF：页数、文字层、图片数，判断文字型/扫描型"""
import os
import sys
import fitz

ROOT = r'e:\public\materials'

def main():
    rows = []
    for name in sorted(os.listdir(ROOT)):
        p = os.path.join(ROOT, name, 'document.pdf')
        if not os.path.isfile(p):
            continue
        d = fitz.open(p)
        pg = d.page_count
        # 抽样最多前 6 页判断
        sample = min(6, pg)
        txt_len = 0
        img_cnt = 0
        for i in range(sample):
            txt_len += len(d[i].get_text().strip())
            img_cnt += len(d[i].get_images())
        kind = '扫描/图片型' if txt_len < 100 else '文字型'
        rows.append((name, pg, txt_len, img_cnt, sample, kind))
    print(f"{'编号':<6}{'页数':>5}{'抽样文字':>9}{'抽样图':>7}  类型")
    for r in rows:
        print(f"{r[0]:<7}{r[1]:>5}{r[2]:>9}{r[3]:>7}  {r[5]}")
    text_n = sum(1 for r in rows if r[5] == '文字型')
    scan_n = len(rows) - text_n
    print(f"\n合计 {len(rows)} 个：文字型 {text_n}，扫描型 {scan_n}")

if __name__ == '__main__':
    main()
