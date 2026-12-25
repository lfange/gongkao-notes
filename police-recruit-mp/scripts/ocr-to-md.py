# -*- coding: utf-8 -*-
"""扫描型 PDF（无文字层）-> OCR -> materials/<id>/README.md

RapidOCR（本地、免费、内置中文模型）。逐页渲染图片后识别，
按坐标重排行、行内拼接；过滤页眉水印与页码。不导出整页截图
（原图见 document.pdf）。

用法：python -I scripts/ocr-to-md.py [--force] C10 C11 ...
"""
import os
import re
import sys
import time
import datetime
import fitz
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# 复用文字版脚本的标题表与过滤规则（文件名含连字符，用 importlib 加载）
import importlib.util  # noqa: E402
_spec = importlib.util.spec_from_file_location(
    'pdf_to_md', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pdf-to-md.py')
)
_pdfmod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_pdfmod)
TITLES = _pdfmod.TITLES
WATERMARK_WORDS = _pdfmod.WATERMARK_WORDS
AD_LINE_RE = _pdfmod.AD_LINE_RE
INLINE_STRIP = _pdfmod.INLINE_STRIP
ROOT = _pdfmod.ROOT

SCAN_TITLES = {
    'C10': '总结01',
    'C11': '总结02',
    'C12': '总结03',
    'C13': '总结04',
    'C14': '总结05',
    'C23': '行政处罚法和娱乐场所管理条例（总结06）',
    'C24': '治安管理处罚法（总结07）',
    'C25': '内务条令（总结08）',
    'C26': '法理学（总结09）',
    'C27': '办理刑事案件能力（总结10）',
    'C30': '公安机关办理行政案件程序规定',
    'C31': '公安机关办理刑事案件程序规定',
    'C33': '习题册答案',
}
TITLE_MAP = dict(TITLES)
TITLE_MAP.update(SCAN_TITLES)

PAGE_NUM_RE = re.compile(r'^[\s\-—–\.·第页]*\d{1,4}[\s页]*$')
# 疑似标题：短、无句末标点、像章节名
HEAD_RE = re.compile(
    r'^(第[一二三四五六七八九十百零\d]+[章节条编部分]|[一二三四五六七八九十]+、.{0,20}|'
    r'[（(][一二三四五六七八九十\d]+[）)].{0,18}|[A-Z]?\d{0,3}[.、]\s*.{0,16})$'
)

_engine = None


def engine():
    global _engine
    if _engine is None:
        from rapidocr_onnxruntime import RapidOCR
        _engine = RapidOCR()
    return _engine


# OCR 才能识别出的图片水印文字（二维码/页眉），整串删除
OCR_INLINE_STRIP = [
    '扫一扫免费学习', '扫一扫免费资料', '扫一扫 免费学', '扫一扫免费学',
]
# 装饰性英文字 OCR 噪声（封面"Catalog 目录"被切碎后的残片）
OCR_NOISE_EXACT = {'Catalc', 'logl', 'Catalogue', 'C 目', 'e 录', 'n e 录', '目'}
# 含品牌词的页眉行：品牌词及其前的法规名整体命中即整行丢弃
OCR_HEADER_RE = re.compile(
    r'(金盾教育|金盾招警|金标尺公考|半月谈|专注公安院校统一招警考试)'
)
OCR_HEADER_PREFIX_RE = re.compile(
    r'^\s*[·.\s]*(?:20\d{2}\s*年?公安院校联考[·\s]*公安专业知识|'
    r'专注公安院校统一招警考试|'
    r'公安机关办理(?:行政|刑事)案件程序规定（?2020修正）?)\s*[·:：，,。.?]?\s*'
    r'(?:(?:专注公安院校统一招警考试|金盾教育|金盾招警|金标尺公考|半月谈)\s*[·:：，,。.?]?\s*)?'
    r'(?:公安机关办理(?:行政|刑事)案件程序规定（?2020修正）?)?\s*$'
)


def sanitize_line(line):
    """返回清洗后的行；返回 None 表示整行删除"""
    if line.strip() in OCR_NOISE_EXACT:
        return None
    for s in OCR_INLINE_STRIP:
        line = line.replace(s, '')
    line = re.sub(r'^OK\s+(?=第)', '', line)  # 答案册首行噪声 "OK 第N部分"
    line = re.sub(r'\s+', ' ', line).strip(' ·，,。:：')
    if OCR_HEADER_RE.search(line) and (
        OCR_HEADER_PREFIX_RE.match(line) or len(line) <= 40
    ):
        return None
    return line


def is_junk_line(text):
    t = text.strip()
    if not t:
        return True
    if PAGE_NUM_RE.match(t) and len(t) <= 8:
        return True
    if len(t) <= 24 and any(w in t for w in WATERMARK_WORDS):
        return True
    # OCR 噪声：单字符且非中文常用标点
    if len(t) == 1 and not re.match(r'[一-鿿A-Za-z（）]', t):
        return True
    if AD_LINE_RE.search(t):
        return True
    return False


def clean(t):
    for s in INLINE_STRIP:
        t = t.replace(s, '')
    return t.strip()


def group_rows(result):
    """OCR 块 -> 行（按中心 y 聚类，行内按 x 排序）"""
    items = []
    for box, text, score in result:
        if score < 0.55:
            continue
        ys = [p[1] for p in box]
        xs = [p[0] for p in box]
        items.append({
            'y': sum(ys) / 4, 'x': min(xs),
            'h': max(ys) - min(ys), 't': clean(text)
        })
    items = [it for it in items if it['t']]
    if not items:
        return []
    med_h = sorted(it['h'] for it in items)[len(items) // 2] or 10
    items.sort(key=lambda it: (it['y'], it['x']))
    rows = []
    for it in items:
        if rows and abs(it['y'] - rows[-1]['y']) < med_h * 0.7:
            rows[-1]['cells'].append(it)
            rows[-1]['y'] = (rows[-1]['y'] * (len(rows[-1]['cells']) - 1) + it['y']) / len(rows[-1]['cells'])
        else:
            rows.append({'y': it['y'], 'cells': [it]})
    out = []
    for r in rows:
        cells = sorted(r['cells'], key=lambda c: c['x'])
        # 表格/导图列之间用空格，普通相邻中文直接拼接：按间隙判断
        parts = []
        for i, c in enumerate(cells):
            t = c['t']
            if i > 0:
                gap = c['x'] - (cells[i - 1]['x'] + 60)
                prev = cells[i - 1]['t']
                if gap > med_h * 1.2:
                    parts.append(' ')
                elif re.search(r'[A-Za-z0-9）)、，。；：？]$', prev) or re.match(r'[（(A-Za-z0-9]', t):
                    parts.append(' ')
            parts.append(t)
        line = ''.join(parts).strip()
        if line:
            out.append(line)
    return out


def ocr_pdf(pid):
    src = os.path.join(ROOT, pid, 'document.pdf')
    doc = fitz.open(src)
    eng = engine()
    mat = fitz.Matrix(2.4, 2.4)
    pages = []
    for pno in range(doc.page_count):
        pix = doc[pno].get_pixmap(matrix=mat)
        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
        if pix.n == 4:
            img = img[:, :, :3]
        result, _ = eng(img)
        rows = group_rows(result or [])
        cleaned = []
        for r in rows:
            if is_junk_line(r):
                continue
            r = sanitize_line(r)
            if r and not is_junk_line(r):
                cleaned.append(r)
        rows = cleaned
        pages.append(rows)
        print(f'  {pid} 第{pno+1}/{doc.page_count}页 {len(rows)}行', flush=True)
    return pages


def render_md(pid, pages):
    title = TITLE_MAP.get(pid, f'资料{pid}')
    today = datetime.date.today().isoformat()
    md = [
        f'# 资料{pid} · {title}',
        '',
        '[返回文档目录](materials/README.md)',
        '',
        f'> 由 document.pdf 扫描页 OCR 识别生成（{today}，RapidOCR 本地识别）。'
        '思维导图/表格按扫描行顺序输出，可能存在个别识别误差，原文以同目录 document.pdf 为准。',
        ''
    ]
    for rows in pages:
        for line in rows:
            # 短且无标点的章节式标题行加粗显示（不强行套 # 层级，避免导图误判）
            if len(line) <= 22 and HEAD_RE.match(line) and not re.search(r'[。，；：？！]', line):
                md += [f'**{line}**', '']
            else:
                md += [line, '']
        md.append('')
    text = '\n'.join(md)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text


def main():
    args = sys.argv[1:]
    force = '--force' in args
    if force:
        args.remove('--force')
    if not args:
        print('用法: python -I ocr-to-md.py [--force] <资料编号>...')
        sys.exit(1)
    for pid in args:
        readme = os.path.join(ROOT, pid, 'README.md')
        if os.path.exists(readme) and not force:
            print(f'[skip] {pid}: README.md 已存在（--force 覆盖）')
            continue
        if not os.path.isfile(os.path.join(ROOT, pid, 'document.pdf')):
            print(f'[skip] {pid}: PDF 不存在')
            continue
        t0 = time.time()
        pages = ocr_pdf(pid)
        text = render_md(pid, pages)
        with open(readme, 'w', encoding='utf-8') as f:
            f.write(text)
        lines = sum(len(p) for p in pages)
        print(f'[ok] {pid}: {len(pages)}页 {lines}行 {len(text)}字符 {time.time()-t0:.0f}s')


if __name__ == '__main__':
    main()
