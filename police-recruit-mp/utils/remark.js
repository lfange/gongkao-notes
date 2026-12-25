/**
 * 轻量 Markdown 解析器（按本资料集用到的语法实现）
 * 支持块级：# / ## / ### 标题、---、段落、无序/有序列表（两级嵌套）、
 *           > 引用块、``` 代码块、GFM 表格
 * 支持行内：**加粗**、`代码`、[文字](链接)
 * 输出节点树交给 viewer 页面 wxml 渲染；链接不在此处处理路由，由页面 onLink 决定。
 */

function parseInline(text) {
  const segs = []
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)]+\))/g
  let last = 0
  let m
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) segs.push({ t: 'text', v: text.slice(last, m.index) })
    const tok = m[0]
    if (tok.charAt(0) === '`') {
      segs.push({ t: 'code', v: tok.slice(1, -1) })
    } else if (tok.slice(0, 2) === '**') {
      segs.push({ t: 'bold', v: tok.slice(2, -2) })
    } else {
      const mm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      segs.push({ t: 'link', v: mm[1], href: mm[2] })
    }
    last = re.lastIndex
  }
  if (last < text.length) segs.push({ t: 'text', v: text.slice(last) })
  return segs
}

function isTableSep(line) {
  const t = line.trim()
  return t.indexOf('|') > -1 && /^[\s|:-]+$/.test(t) && t.indexOf('-') > -1
}

function splitRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|\s*$/, '')
    .split('|')
    .map((c) => c.trim())
}

function makeList(items, ordered) {
  return { t: ordered ? 'ol' : 'ul', items }
}

function parse(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let i = 0

  function pushPara(buf) {
    if (buf.length) {
      blocks.push({ t: 'p', segs: parseInline(buf.join('')) })
    }
  }

  while (i < lines.length) {
    const line = lines[i]

    // 代码块
    if (/^```/.test(line.trim())) {
      const code = []
      i++
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        code.push(lines[i])
        i++
      }
      i++ // 跳过结束围栏
      blocks.push({ t: 'code', text: code.join('\n') })
      continue
    }

    // 标题
    const hm = line.match(/^(#{1,3})\s+(.*)$/)
    if (hm) {
      blocks.push({ t: 'h' + hm[1].length, segs: parseInline(hm[2].trim()) })
      i++
      continue
    }

    // 分割线
    if (/^---+\s*$/.test(line)) {
      blocks.push({ t: 'hr' })
      i++
      continue
    }

    // 表格（当前行含 |，下一行为分隔行）
    if (line.indexOf('|') > -1 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = splitRow(line).map((c) => parseInline(c))
      i += 2
      const rows = []
      while (i < lines.length && lines[i].indexOf('|') > -1 && lines[i].trim()) {
        rows.push(splitRow(lines[i]).map((c) => parseInline(c)))
        i++
      }
      blocks.push({ t: 'table', head, rows })
      continue
    }

    // 引用块（连续 > 行合并）
    if (/^>\s?/.test(line)) {
      const buf = []
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      blocks.push({ t: 'quote', segs: parseInline(buf.join(' ')) })
      continue
    }

    // 列表（支持一级嵌套：父项下缩 2 空格的子项）
    const lm = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/)
    if (lm) {
      const ordered = /\d+\./.test(lm[2])
      const items = []
      while (i < lines.length) {
        const cur = lines[i]
        if (!cur.trim()) {
          // 空行后不再是列表项则结束
          const nxt = lines[i + 1] || ''
          if (!/^(\s*)([-*]|\d+\.)\s+/.test(nxt)) break
          i++
          continue
        }
        const mm = cur.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/)
        if (!mm) break
        const indent = mm[1].length
        const node = { segs: parseInline(mm[3]), children: [] }
        if (indent >= 2 && items.length) {
          const parent = items[items.length - 1]
          const childOrdered = /\d+\./.test(mm[2])
          const lastChild = parent.children[parent.children.length - 1]
          if (lastChild && lastChild.t === (childOrdered ? 'ol' : 'ul')) {
            lastChild.items.push(node)
          } else {
            parent.children.push(makeList([node], childOrdered))
          }
        } else {
          items.push(node)
        }
        i++
      }
      blocks.push(makeList(items, ordered))
      continue
    }

    // 空行
    if (!line.trim()) {
      i++
      continue
    }

    // 普通段落（连续非空行合并）
    const buf = [line.trim()]
    i++
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3})\s/.test(lines[i]) &&
      !/^---+\s*$/.test(lines[i]) &&
      !/^```/.test(lines[i].trim()) &&
      !/^>\s?/.test(lines[i]) &&
      !/^(\s*)([-*]|\d+\.)\s+/.test(lines[i]) &&
      !(lines[i].indexOf('|') > -1 && i + 1 < lines.length && isTableSep(lines[i + 1]))
    ) {
      buf.push(lines[i].trim())
      i++
    }
    pushPara(buf)
  }

  return blocks
}

module.exports = { parse, parseInline }
