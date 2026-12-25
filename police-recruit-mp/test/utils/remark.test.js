const test = require('node:test')
const assert = require('node:assert')
const remark = require('../../utils/remark.js')
const registry = require('../../data/docs/registry.js')
const manifest = require('../../data/docs/manifest.js')

test('全部 16 篇文档都能解析，且均含 h1 与足够内容块', () => {
  assert.strictEqual(manifest.length, 16)
  manifest.forEach((m) => {
    const doc = registry[m.id]
    assert.ok(doc, '缺少文档：' + m.id)
    const blocks = remark.parse(doc.content)
    assert.ok(blocks.length >= 5, m.id + ' 解析块过少：' + blocks.length)
    assert.strictEqual(blocks[0].t, 'h1', m.id + ' 首块应为 h1')
  })
})

test('行内语法：加粗 / 代码 / 链接 / 纯文本切分', () => {
  const segs = remark.parseInline('**警告无效**的可使用，参见[公安基础](公安基础知识专题.md)与`第7条`。')
  assert.deepStrictEqual(segs.map((s) => s.t), ['bold', 'text', 'link', 'text', 'code', 'text'])
  const link = segs.find((s) => s.t === 'link')
  assert.strictEqual(link.href, '公安基础知识专题.md')
})

test('块级：标题、分割线、引用、代码块', () => {
  const md = '# 标题\n\n> 引用一句话\n\n---\n\n```\ncode line\n```\n'
  const b = remark.parse(md)
  assert.deepStrictEqual(b.map((x) => x.t), ['h1', 'quote', 'hr', 'code'])
  assert.strictEqual(b[3].text, 'code line')
})

test('表格：表头与行正确分列', () => {
  const md = '| 类别 | 种类 |\n| --- | --- |\n| 警棍 | a |\n| 手铐 | b |\n'
  const b = remark.parse(md)
  assert.strictEqual(b[0].t, 'table')
  assert.strictEqual(b[0].head.length, 2)
  assert.strictEqual(b[0].rows.length, 2)
  assert.strictEqual(b[0].rows[0][0][0].v, '警棍')
})

test('列表：两级嵌套解析', () => {
  const md = '- 父项一\n  1. 子项甲\n  2. 子项乙\n- 父项二\n'
  const b = remark.parse(md)
  assert.strictEqual(b[0].t, 'ul')
  assert.strictEqual(b[0].items.length, 2)
  assert.strictEqual(b[0].items[0].children[0].t, 'ol')
  assert.strictEqual(b[0].items[0].children[0].items.length, 2)
  assert.strictEqual(b[0].items[1].children.length, 0)
})

test('真实文档：警械专题包含两张表格且互链可被识别', () => {
  const blocks = remark.parse(registry['police-law'].content)
  assert.strictEqual(blocks.filter((x) => x.t === 'table').length, 2)
  const links = []
  JSON.stringify(blocks, (k, v) => {
    if (v && v.t === 'link') links.push(v.href)
    return v
  })
  assert.ok(links.indexOf('公安基础知识专题.md') > -1)
})
