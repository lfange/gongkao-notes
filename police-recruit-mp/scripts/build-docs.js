/**
 * 文档构建脚本：把 police-recruit/*.md（UTF-8）打包成小程序数据模块
 * 运行：node scripts/build-docs.js
 * 输出：
 *   data/docs/<id>.js      每篇文档一个模块（含标题与 md 原文）
 *   data/docs/registry.js  全部文档的 id 映射（供 viewer 按需 require）
 *   data/docs/manifest.js  目录（分组、排序、短标题、互动标记）
 */
const fs = require('fs')
const path = require('path')

const SRC_DIR = path.join(__dirname, '..', '..', 'police-recruit')
const ROOT_WRONGBOOK = path.join(__dirname, '..', '..', '错题本.md')
const OUT_DIR = path.join(__dirname, '..', 'data', 'docs')

// id / 分组 / 短标题 / 排序：id 与源文件名的映射（顺序即目录顺序）
const META = [
  { id: 'professional', file: '职业素养专题.md', group: '考点专题', short: '职业素养专题', desc: '政治素质 / 职业道德 / 纪律禁令' },
  { id: 'public-basics', file: '公安基础知识专题.md', group: '考点专题', short: '公安基础知识专题', desc: '性质 / 宗旨 / 方针政策 / 历史 / 执法监督' },
  { id: 'jurisprudence', file: '法理学与宪法专题.md', group: '考点专题', short: '法理学与宪法专题', desc: '法学基础理论 + 宪法相关考点' },
  { id: 'police-law', file: '人民警察法与警械武器专题.md', group: '考点专题', short: '人民警察法与警械武器', desc: '开枪条件与两大禁区 · 含互动答题', interactive: true },
  { id: 'criminal-law', file: '刑法专题.md', group: '考点专题', short: '刑法专题', desc: '总则硬核 + 公安常考罪名' },
  { id: 'criminal-procedure', file: '刑事诉讼法专题.md', group: '考点专题', short: '刑事诉讼法专题', desc: '管辖 / 强制措施 / 侦查 / 期限' },
  { id: 'criminal-enforcement', file: '刑事执法能力专题.md', group: '考点专题', short: '刑事执法能力专题', desc: '受案立案 / 侦查措施 / 强制措施操作' },
  { id: 'psp-law', file: '治安管理处罚法专题.md', group: '考点专题', short: '治安管理处罚法专题', desc: '公安专业科目分值第一的法' },
  { id: 'admin-law', file: '行政执法法律专题.md', group: '考点专题', short: '行政执法法律专题', desc: '处罚 / 强制 / 复议 / 诉讼 / 赔偿' },
  { id: 'admin-enforcement', file: '行政执法能力专题.md', group: '考点专题', short: '行政执法能力专题', desc: '接处警 / 盘查 / 办案程序 / 调解 / 应急' },
  { id: 'mass-work', file: '群众工作与情报信息专题.md', group: '考点专题', short: '群众工作与情报信息', desc: '公安工作的两个看家本领' },
  { id: 'scenario', file: '情境题专项专题.md', group: '考点专题', short: '情境题专项', desc: '题型拆解 / 做题四步法 / 陷阱库' },
  { id: 'psp-fulltext', file: '治安管理处罚法全文.md', group: '附录资料', short: '治安管理处罚法（全文）', desc: '全文存档，查阅用' },
  { id: 'guide', file: '攻略.md', group: '附录资料', short: '招警攻略', desc: '国考 / 省考公安岗 · 复习安排' },
  { id: 'notes', file: '笔记.md', group: '附录资料', short: '笔记', desc: '个人复习笔记' }
]

const EXTRA = [
  { id: 'wrongbook-template', src: ROOT_WRONGBOOK, group: '附录资料', short: '错题本（模板）', desc: '错题归因模板与记录' }
]

function readTitle(content) {
  const firstLine = content.split(/\r?\n/).find((l) => l.trim())
  return (firstLine || '').replace(/^#+\s*/, '').trim()
}

function ensureOutDir() {
  fs.rmSync(OUT_DIR, { recursive: true, force: true })
  fs.mkdirSync(OUT_DIR, { recursive: true })
}

function writeDoc(id, title, content) {
  const payload = JSON.stringify({ id, title, content })
  fs.writeFileSync(path.join(OUT_DIR, id + '.js'), 'module.exports = ' + payload + '\n', 'utf8')
}

function main() {
  ensureOutDir()
  const manifest = []
  const registryLines = []

  const all = [
    ...META.map((m) => ({ ...m, src: path.join(SRC_DIR, m.file) })),
    ...EXTRA
  ]

  for (const m of all) {
    if (!fs.existsSync(m.src)) {
      console.warn('[skip] 文件不存在：' + m.src)
      continue
    }
    const content = fs.readFileSync(m.src, 'utf8').replace(/^﻿/, '')
    const title = readTitle(content)
    writeDoc(m.id, title, content)
    registryLines.push("  '" + m.id + "': require('./" + m.id + ".js')")
    manifest.push({
      id: m.id,
      group: m.group,
      short: m.short || title,
      desc: m.desc || '',
      interactive: !!m.interactive
    })
    console.log('[ok] ' + m.id + ' <- ' + path.basename(m.src))
  }

  fs.writeFileSync(
    path.join(OUT_DIR, 'registry.js'),
    '// 由 scripts/build-docs.js 自动生成，请勿手改\nmodule.exports = {\n' +
      registryLines.join(',\n') +
      '\n}\n',
    'utf8'
  )

  fs.writeFileSync(
    path.join(OUT_DIR, 'manifest.js'),
    '// 由 scripts/build-docs.js 自动生成，请勿手改\nmodule.exports = ' +
      JSON.stringify(manifest, null, 2) +
      '\n',
    'utf8'
  )

  console.log('\n共生成 ' + manifest.length + ' 篇文档 -> ' + path.relative(path.join(__dirname, '..'), OUT_DIR))
}

main()
