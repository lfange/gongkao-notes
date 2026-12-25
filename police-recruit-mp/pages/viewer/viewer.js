const registry = require('../../data/docs/registry.js')
const manifest = require('../../data/docs/manifest.js')
const remark = require('../../utils/remark.js')

// 特殊路径链接 -> 文档 id
const SPECIAL_LINKS = {
  '../错题本.md': 'wrongbook-template',
  '错题本.md': 'wrongbook-template'
}

Page({
  data: {
    docId: '',
    title: '',
    blocks: [],
    isPoliceLaw: false
  },

  onLoad(options) {
    const id = options.id
    const doc = registry[id]
    if (!doc) {
      wx.showToast({ title: '文档不存在', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 800)
      return
    }
    const meta = manifest.find((m) => m.id === id) || {}
    wx.setNavigationBarTitle({ title: meta.short || doc.title })
    this.setData({
      docId: id,
      title: doc.title,
      blocks: remark.parse(doc.content),
      isPoliceLaw: id === 'police-law'
    })

    // 已读记录
    const read = wx.getStorageSync('read_docs') || []
    if (read.indexOf(id) === -1) {
      read.push(id)
      wx.setStorageSync('read_docs', read)
    }
  },

  // 进入警械专题互动精读
  goInteractive() {
    wx.navigateTo({ url: '/pages/detail/detail?id=s1' })
  },

  // 行内片段点击：只有链接片段响应
  onSeg(e) {
    if (!e.currentTarget.dataset.href) return
    this.onLink(e)
  },

  // 行内链接点击
  onLink(e) {
    const href = e.currentTarget.dataset.href || ''

    // 外链：小程序内无法直接打开，复制到剪贴板
    if (/^https?:\/\//i.test(href)) {
      wx.setClipboardData({
        data: href,
        success: () =>
          wx.showModal({
            title: '外部链接',
            content: '法规原文链接已复制，可粘贴到手机浏览器中打开：\n' + href,
            showCancel: false,
            confirmText: '知道了'
          })
      })
      return
    }

    // 特例链接
    if (SPECIAL_LINKS[href]) {
      this.openDoc(SPECIAL_LINKS[href])
      return
    }

    // 同目录 md 文件：按文件名匹配 manifest id
    const base = decodeURIComponent(href.split('/').pop() || '')
    if (/\.md$/i.test(base)) {
      const target = manifest.find((m) => {
        // 通过短标题无法拿到源文件名，这里用 id 推断表
        return LINK_FILE_MAP[base] === m.id
      })
      if (target) {
        this.openDoc(target.id)
        return
      }
    }

    // 未收录的资料（../plans、../xingce、../shenlun 等）
    wx.showToast({ title: '该资料未收录', icon: 'none' })
  },

  openDoc(id) {
    // 页面栈上限 10 层，互链连续跳转接近上限时改为重定向
    const api = getCurrentPages().length >= 8 ? wx.redirectTo : wx.navigateTo
    api.call(wx, { url: '/pages/viewer/viewer?id=' + id })
  }
})

// 源文件名 -> id（与 scripts/build-docs.js 的 META 保持一致）
const LINK_FILE_MAP = {
  '职业素养专题.md': 'professional',
  '公安基础知识专题.md': 'public-basics',
  '法理学与宪法专题.md': 'jurisprudence',
  '人民警察法与警械武器专题.md': 'police-law',
  '刑法专题.md': 'criminal-law',
  '刑事诉讼法专题.md': 'criminal-procedure',
  '刑事执法能力专题.md': 'criminal-enforcement',
  '治安管理处罚法专题.md': 'psp-law',
  '行政执法法律专题.md': 'admin-law',
  '行政执法能力专题.md': 'admin-enforcement',
  '群众工作与情报信息专题.md': 'mass-work',
  '情境题专项专题.md': 'scenario',
  '治安管理处罚法全文.md': 'psp-fulltext',
  '攻略.md': 'guide',
  '笔记.md': 'notes',
  '错题本.md': 'wrongbook-template'
}
