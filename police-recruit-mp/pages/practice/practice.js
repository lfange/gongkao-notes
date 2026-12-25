const topic = require('../../data/topic.js')
const md = require('../../utils/md.js')

Page({
  data: {
    items: [],
    revealed: 0
  },

  onShow() {
    const wrong = wx.getStorageSync('wrong_items') || []
    this.setData({
      items: topic.quizzes.map((q) => ({
        id: q.id,
        q: q.q,
        a: md.inline(q.a),
        show: false,
        saved: wrong.some((w) => w.id === q.id)
      }))
    })
  },

  toggle(e) {
    const i = e.currentTarget.dataset.i
    const items = this.data.items
    items[i].show = !items[i].show
    this.setData({
      items,
      revealed: items.filter((x) => x.show).length
    })
  },

  toggleSave(e) {
    const i = e.currentTarget.dataset.i
    const item = this.data.items[i]
    let list = wx.getStorageSync('wrong_items') || []

    if (item.saved) {
      list = list.filter((w) => w.id !== item.id)
      wx.setStorageSync('wrong_items', list)
      item.saved = false
      wx.showToast({ title: '已移出错题本', icon: 'none' })
    } else {
      list.unshift({
        id: item.id,
        from: '自测',
        q: item.q,
        a: item.a,
        ts: Date.now()
      })
      wx.setStorageSync('wrong_items', list)
      item.saved = true
      wx.showToast({ title: '已收入错题本', icon: 'none' })
    }
    this.setData({ items: this.data.items })
  }
})
