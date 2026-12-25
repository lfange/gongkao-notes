const topic = require('../../data/topic.js')
const md = require('../../utils/md.js')

Page({
  data: {
    title: '',
    blocks: [],
    mistakes: topic.mistakes.map((m) => md.inline(m)),
    mistakeTypes: topic.mistakeTypes.map((m) => ({
      type: m.type,
      desc: m.desc
    })),
    maskOn: false,
    reveal: {}
  },

  onLoad(options) {
    const section = topic.sections.find((s) => s.id === options.id)
    if (!section) {
      wx.showToast({ title: '章节不存在', icon: 'none' })
      return
    }
    wx.setNavigationBarTitle({ title: section.title.replace(/^[一二三四五六七八九十]+、/, '') })
    this.sectionId = section.id
    this.rawBlocks = section.blocks
    this.setData({ title: section.title, blocks: this.render() })

    // 标记已读
    const read = wx.getStorageSync('read_sections') || []
    if (read.indexOf(section.id) === -1) {
      read.push(section.id)
      wx.setStorageSync('read_sections', read)
    }
  },

  render() {
    return md.prepareBlocks(this.rawBlocks, this.data.maskOn, this.data.reveal)
  },

  // 开关：遮住表格答案列自测
  toggleMask() {
    this.setData({ maskOn: !this.data.maskOn, reveal: {}, blocks: this.render() })
  },

  // 点击被遮住的单元格揭晓
  revealCell(e) {
    const key = e.currentTarget.dataset.key
    if (!key) return
    this.data.reveal[key] = true
    this.setData({ reveal: this.data.reveal, blocks: this.render() })
  },

  goTab(e) {
    const url = e.currentTarget.dataset.url
    wx.switchTab({ url })
  }
})
