// 轻量 markdown 渲染：仅处理本专题用到的语法
// - **加粗**（红色突出考点）
// - 段落 / 无序、有序列表 / 小标题（h3 在 wxml 中渲染）
// 输出 HTML 字符串交给 rich-text；rich-text 不支持外部 wxss，样式全部内联

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inline(text) {
  return escapeHtml(text).replace(
    /\*\*(.+?)\*\*/g,
    '<strong style="color:#c0392b;font-weight:600">$1</strong>'
  )
}

const P = 'font-size:30rpx;line-height:1.8;color:#333'

function blockHtml(block) {
  if (block.t === 'p') {
    return `<p style="margin:0 0 16rpx;${P}">${inline(block.text)}</p>`
  }
  if (block.t === 'ul') {
    const lis = block.items
      .map(
        (i) =>
          `<li style="margin:8rpx 0;${P}">${inline(i)}</li>`
      )
      .join('')
    return `<ul style="margin:0 0 16rpx;padding-left:36rpx">${lis}</ul>`
  }
  if (block.t === 'ol') {
    const lis = block.items
      .map(
        (i) =>
          `<li style="margin:10rpx 0;${P}">${inline(i)}</li>`
      )
      .join('')
    return `<ol style="margin:0 0 16rpx;padding-left:36rpx">${lis}</ol>`
  }
  return ''
}

// 给段落类 block 预生成 _html；给 table 的单元格预生成 _cell（供自定义表格渲染）
function prepareBlocks(blocks, maskOn, revealMap) {
  return blocks.map((b) => {
    const nb = Object.assign({}, b)
    if (b.t === 'p' || b.t === 'ul' || b.t === 'ol') {
      nb._html = blockHtml(b)
    }
    if (b.t === 'table') {
      nb.head = b.head.map((h) => inline(h))
      nb.rows = b.rows.map((row, r) =>
        row.map((cell, c) => {
          const key = r + '-' + c
          const masked =
            maskOn && b.maskCols.indexOf(c) > -1 && !revealMap[key]
          return { html: inline(cell), masked: !!masked, key: key }
        })
      )
    }
    return nb
  })
}

module.exports = {
  inline,
  prepareBlocks
}
