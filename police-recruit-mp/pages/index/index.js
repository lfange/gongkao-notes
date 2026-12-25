const manifest = require('../../data/docs/manifest.js')

Page({
  data: {
    groups: [],
    readCount: 0,
    totalCount: 0,
    wrongCount: 0
  },

  onShow() {
    const read = wx.getStorageSync('read_docs') || []
    const wrong = wx.getStorageSync('wrong_items') || []

    // 按分组组织目录，附已读状态
    const groupMap = {}
    manifest.forEach((m) => {
      if (!groupMap[m.group]) groupMap[m.group] = { group: m.group, docs: [] }
      groupMap[m.group].docs.push(Object.assign({}, m, { read: read.indexOf(m.id) > -1 }))
    })

    this.setData({
      groups: Object.keys(groupMap).map((k) => groupMap[k]),
      readCount: read.length,
      totalCount: manifest.length,
      wrongCount: wrong.length
    })
  },

  openDoc(e) {
    wx.navigateTo({ url: '/pages/viewer/viewer?id=' + e.currentTarget.dataset.id })
  },

  switchTab(e) {
    wx.switchTab({ url: e.currentTarget.dataset.url })
  },

  openWrongbook() {
    wx.navigateTo({ url: '/pages/wrongbook/wrongbook' })
  }
})
