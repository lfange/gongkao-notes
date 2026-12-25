# -*- coding: utf-8 -*-
"""文字型 PDF -> materials/<id>/README.md + images/

策略（PyMuPDF 文字层）：
- 以全文最常见字号为正文基准；明显大于正文的行作 ##/### 标题
- 小于正文字号 0.82 倍的行视为页眉页脚丢弃；再过滤纯页码行与已知水印词
- 同一段落块(block)内的行合并；列表/编号行保留行首标记并独立成行
- image block 按尺寸阈值与内容 hash 去重后导出到 images/，按出现位置插入 <img>

用法：python -I scripts/pdf-to-md.py A02 C09 ...
"""
import os
import re
import sys
import hashlib
import collections
import datetime
import fitz

ROOT = r'e:\public\materials'

# 资料编号 -> README 短标题（与 materials/README.md 索引描述一致）
TITLES = {
    'A01': '图形资料（含原图）',
    'A02': '政治理论预测300题（2027）',
    'B01': '申论作文素材预测',
    'C09': '单元1—4讲义',
    'C28': '公安专业知识上册',
    'C29': '公安专业知识下册',
    'C32': '习题册',
    'C34': '真题册',
    'C35': '2027公安联考第一次模考',
    'C36': '模考一（纯文字版）',
}

# 行内整串删除的引流署名/水印（直接替换为空）
INLINE_STRIP = [
    '微博@人须在事上磨',
    '公考资料免费更新',
    '免费更新加微信shgk738',
]
# 行内正则删除的引流变体（OCR/文字层可能有错字，如"免费更加微信"）
INLINE_STRIP_RE = [
    re.compile(r'公考资料免费更?新加?微信shgk?\s*7?38?[。\.]?'),
    re.compile(r'免费更?新加?微信shgk?\s*7?38?[。\.]?'),
    re.compile(r'加?微信\s*shgk\s*738[。\.]?'),
]

# 整行删除的广告/营销行（标题块或正文行匹配即丢）
AD_LINE_RE = re.compile(
    r'(您成警路上的坚实后盾|金盾商城|机考系统\s*[:：]|主编[⊙●o]|'
    r'紧扣公安联考考情专业教研|课程体系完整|公安时政热点.*一网打尽|'
    r'实战性强真题密训|因工作性质关系，对每年法律|'
    r'^全国公安院校统一招警考试$|^公安专业科目?$|^\(?2027\s*版\)?$)'
)

# 广告区起点：正文之后的整段书籍宣传从这里截断
TAIL_START_RE = re.compile(r'您成警路上的坚实后盾|金盾商城')

# 广告图 md5 黑名单：二维码、机构封面/Logo、带水印整页截图（多文档共用同一张）
AD_IMAGE_MD5 = {
    'e7a9bb3d04c257e1c16ed71167704cb4',  # 二维码"扫一扫 免费学"
    '67aea3da8282c20c4eaba5a3b9f5c241',  # 二维码"扫一扫 免费学习"
    'c5e3310a42359be1e38c85dcb3d40fda',  # 二维码"扫一扫 免费资料"
    'b3795cfbac1660882ea1743d726a7853',  # 带斜向水印的整页截图 ×3
    'be6cf634c28efbb1f3a8b5c3a3af14e8',
    '7e8fbffc6e21e6762272e65342749a50',
    '3566aadc799f0fe5140c7815c63e85ff',  # 机构 Logo
    '4b71c8708298debc563ec11c0f417fa4',  # 书籍封面
    'a5c8644b6eceb176197d6861f3875099',  # 封面横幅
    'a7d253e276b08c7251ac8403eed1e5df',  # 宣传人物照
}

WATERMARK_WORDS = [
    '上岸', '关注公众号', '专注学霸', 'App', '淘宝', '微信', 'QQ群', '纸质版',
    '专注公安院校统一招警考试', '金盾招警', '新金盾招警', '公安院校招警考试',
]
# 句中水印：从这些词开始到行尾（或到下一个章节标记前）截断
INLINE_WM = ['专注公安院校统一招警考试', '新金盾招警', '金盾招警', '上岸上岸', '关注公众号']
ZW_CHARS = ['﻿', '​', '‌', '‍', '⁠']
PAGE_NUM_RE = re.compile(r'^[\s\-—–\.·]*\d{1,4}[\s\-—–\.·]*$')
LEAD_RE = re.compile(
    r'^(\d+[.、）)]|[（(]\d+[）)]|[一二三四五六七八九十百]+[、.）)]|[A-D][\.，、]|答案[:：]|解析[:：]|[•●·▪◦\-—]\s*)'
)
DOTLEAD_RE = re.compile(r'\.{3,}.*$')
# 题库选项/答案切分：A. / A， / A、 以及 答案： 解析：
OPT_SPLIT_RE = re.compile(r'(?=[A-D][\.，、])')
ANS_SPLIT_RE = re.compile(r'(?=(?:答案|解析)[:：])')

IMG_MIN_W = 180
IMG_MIN_H = 140


def base_size(doc, sample=12):
    """抽样统计正文字号（出现字符最多的字号）"""
    counter = collections.Counter()
    for pno in range(0, min(doc.page_count, sample)):
        for b in doc[pno].get_text('dict')['blocks']:
            if b['type'] != 0:
                continue
            for line in b['lines']:
                for sp in line['spans']:
                    t = sp['text'].strip()
                    if t and sp['size'] >= 8.5:
                        counter[round(sp['size'], 1)] += len(t)
    return counter.most_common(1)[0][0] if counter else 10.5


def is_bold(line):
    chars = 0
    bold = 0
    for sp in line['spans']:
        n = len(sp['text'].strip())
        chars += n
        if sp['flags'] & 16:
            bold += n
    return chars > 0 and bold / chars >= 0.6


def line_main_size(line):
    return max(line['spans'], key=lambda s: len(s['text']))['size']


def line_text(line):
    return ''.join(sp['text'] for sp in line['spans']).strip()


def is_junk(text, size, base):
    if not text:
        return True
    if size < base * 0.82:  # 页眉/页脚/水印字号
        return True
    if PAGE_NUM_RE.match(text):
        return True
    if len(text) <= 30 and any(w in text for w in WATERMARK_WORDS):
        return True
    return False


def clean(text):
    text = text.replace('　', ' ').replace('\u2003', ' ')
    for z in ZW_CHARS:
        text = text.replace(z, '')
    # 引流署名/水印整串删除
    for s in INLINE_STRIP:
        text = text.replace(s, '')
    for rx in INLINE_STRIP_RE:
        text = rx.sub('', text)
    # 句中水印：页眉文本常粘连在段末，从水印词处截断
    for w in INLINE_WM:
        idx = text.find(w)
        if idx > -1:
            text = text[:idx]
    text = re.sub(r' {2,}', ' ', text)
    text = DOTLEAD_RE.sub('', text)  # 目录点引线
    return text.strip()


def extract(pid):
    src = os.path.join(ROOT, pid, 'document.pdf')
    doc = fitz.open(src)
    base = base_size(doc)
    img_dir = os.path.join(ROOT, pid, 'images')
    os.makedirs(img_dir, exist_ok=True)

    seen_hash = set()
    img_n = 0
    out = []
    h1_done = False

    def save_image(block):
        nonlocal img_n
        w, h = block.get('width', 0), block.get('height', 0)
        if w < IMG_MIN_W or h < IMG_MIN_H:
            return None
        data = block.get('image')
        if not data:
            return None
        hsh = hashlib.md5(data).hexdigest()
        if hsh in AD_IMAGE_MD5:
            return None
        if hsh in seen_hash:
            return None
        seen_hash.add(hsh)
        img_n += 1
        ext = block.get('ext', 'png')
        if ext == 'jpeg':
            ext = 'jpeg'
        fname = f'figure-{img_n:03d}.{ext}'
        with open(os.path.join(img_dir, fname), 'wb') as f:
            f.write(data)
        return fname

    for pno in range(doc.page_count):
        page = doc[pno]
        ph = page.rect.height
        dd = page.get_text('dict')
        page_lines = []
        for b in dd['blocks']:
            if b['type'] == 1:
                fname = save_image(b)
                if fname:
                    page_lines.append(('img', fname))
                continue
            for line in b['lines']:
                y0, y1 = line['bbox'][1], line['bbox'][3]
                # 页眉/页脚区域（上下各 46pt）整行丢弃
                if y0 < 46 or y1 > ph - 46:
                    continue
                raw = line_text(line)
                text = clean(raw)
                size = line_main_size(line)
                if is_junk(text, size, base):
                    continue
                is_toc = bool(re.search(r'\.{3,}', raw))  # 目录点引线索引行
                ratio = size / base
                if not h1_done and ratio >= 1.35:
                    page_lines.append(('h1', text))
                    h1_done = True
                elif ratio >= 1.30:
                    page_lines.append(('h2', text))
                elif ratio >= 1.13 and is_bold(line):
                    page_lines.append(('h3', text))
                else:
                    page_lines.append(('p', text, is_bold(line), bool(LEAD_RE.match(text)) or is_toc))
        # 输出本页（去掉与上页重复的页眉式首行交给后处理）
        out.append(page_lines)

    return base, out


def render(pid, base, pages):
    title = TITLES.get(pid, f'资料{pid}')
    today = datetime.date.today().isoformat()
    md = [
        f'# 资料{pid} · {title}',
        '',
        '[返回文档目录](materials/README.md)',
        '',
        f'> 由 document.pdf 文字层自动转换（{today}，正文字号约 {base:g}pt），标题层级与排版未逐条人工校对；图片见 images/。',
        ''
    ]
    # 扁平化：去掉相邻重复标题（页眉残留的章节名常与真标题重复）
    flat = [it for page in pages for it in page]
    head_texts = {it[1] for it in flat if it[0] in ('h1', 'h2', 'h3')}
    items = []
    tail_started = False
    for i, it in enumerate(flat):
        if it[0] != 'img' and TAIL_START_RE.search(it[1] or ''):
            tail_started = True  # 进入文末广告区，之后全部丢弃
        if tail_started:
            continue
        if it[0] != 'img' and AD_LINE_RE.search(it[1] or ''):
            continue  # 零星营销行
        if it[0] in ('h1', 'h2', 'h3'):
            if len(it[1].strip()) <= 1:
                continue  # 封面竖排/艺术单字
            prev_txt = items[-1][1] if items and items[-1][0] in ('h1', 'h2', 'h3') else None
            next_txt = None
            for j in range(i + 1, len(flat)):
                if flat[j][0] in ('h1', 'h2', 'h3'):
                    next_txt = flat[j][1]
                    break
            if it[1] == prev_txt or it[1] == next_txt:
                continue
        elif it[0] == 'p' and len(it[1]) <= 24 and it[1] in head_texts:
            # 页眉残留的章节名（普通行但与真标题同文）
            continue
        items.append(it)

    prev = None
    for item in items:
        kind = item[0]
        if kind == 'img':
            # 相邻图片之间留空行
            md.append(f'<img src="materials/{pid}/images/{item[1]}" alt="资料配图" loading="lazy">')
            md.append('')
            prev = 'img'
            continue
        if kind in ('h1', 'h2', 'h3'):
            text = item[1]
            prefix = '##' if kind == 'h1' else ('###' if kind == 'h2' else '####')
            # 文档自带大标题已由头部 # 承担，降级为 ##
            md += [f'{prefix} {text}', '']
            prev = 'head'
        else:
            _, text, bold, lead = item
            # 题库行：行内含 ≥2 个选项标记（A./A，）则选项、答案、解析各自成行
            if len(re.findall(r'[A-D][\.，、]', text)) >= 2:
                parts = []
                for seg in ANS_SPLIT_RE.split(text):
                    parts.extend(x.strip() for x in OPT_SPLIT_RE.split(seg) if x.strip())
                md.append('\n\n'.join(parts))
                md.append('')
                prev = 'standalone'
            elif lead:
                # 编号/项目符号/目录行独立成段，编号后补空格
                text = re.sub(r'^(\d+[.、）)])(?=\S)', r'\1 ', text)
                md.append(text)
                md.append('')
                prev = 'standalone'
            elif bold and len(text) <= 34:
                md += [f'**{text}**', '']
                prev = 'standalone'
            elif prev == 'p' and not text.startswith(('（', '(', '"', '“')):
                # 续接上一段（PDF 同段折行）
                md[-2] = md[-2] + text
            else:
                md.append(text)
                md.append('')
                prev = 'p'
    # 压缩 3+ 连续空行
    text = '\n'.join(md)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text


FIG_RE = re.compile(r'^figure-\d{3}\.(jpeg|jpg|png)$')


def reset_generated(pid):
    """仅清理本脚本自身产物：同名 README 与 figures-xxx 图片"""
    readme = os.path.join(ROOT, pid, 'README.md')
    if os.path.exists(readme):
        os.remove(readme)
    img_dir = os.path.join(ROOT, pid, 'images')
    if os.path.isdir(img_dir):
        for fn in os.listdir(img_dir):
            if FIG_RE.match(fn):
                os.remove(os.path.join(img_dir, fn))


def main():
    args = sys.argv[1:]
    force = False
    if '--force' in args:
        force = True
        args.remove('--force')
    pids = args
    if not pids:
        print('用法: python -I pdf-to-md.py [--force] <资料编号>...')
        sys.exit(1)
    for pid in pids:
        src = os.path.join(ROOT, pid, 'document.pdf')
        if not os.path.isfile(src):
            print(f'[skip] {pid}: PDF 不存在')
            continue
        readme = os.path.join(ROOT, pid, 'README.md')
        if os.path.exists(readme) and not force:
            print(f'[skip] {pid}: README.md 已存在，避免覆盖（加 --force 覆盖脚本产物）')
            continue
        if force:
            reset_generated(pid)
        base, pages = extract(pid)
        text = render(pid, base, pages)
        with open(readme, 'w', encoding='utf-8') as f:
            f.write(text)
        imgs = len(os.listdir(os.path.join(ROOT, pid, 'images'))) if os.path.isdir(os.path.join(ROOT, pid, 'images')) else 0
        print(f'[ok] {pid}: {len(pages)} 页, 正文基准 {base:g}pt, 图片 {imgs} 张, {len(text)} 字符 -> README.md')


if __name__ == '__main__':
    main()
