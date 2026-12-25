const LETTERS = ['A', 'B', 'C', 'D']

Page({
  data: {
    items: []
  },

  onShow() {
    this.load()
  },

  load() {
    const list = (wx.getStorageSync('wrong_items') || []).map((w) => {
      const item = Object.assign({}, w)
      if (w.from === '例题' && w.choices) {
        item.choiceViews = w.choices.map((c, i) => ({
          letter: LETTERS[i],
          text: c,
          isAnswer: i === w.answer,
          isUser: i === w.userIndex
        }))
      }
      return item
    })
    this.setData({ items: list })
  },

  remove(e) {
    const id = e.currentTarget.dataset.id
    const list = (wx.getStorageSync('wrong_items') || []).filter((w) => w.id !== id)
    wx.setStorageSync('wrong_items', list)
    this.load()
  },

  clearAll() {
    if (!this.data.items.length) return
    wx.showModal({
      title: '清空错题本',
      content: '确定清空全部错题吗？此操作不可恢复。',
      confirmColor: '#c0392b',
      success: (res) => {
        if (res.confirm) {
          wx.setStorageSync('wrong_items', [])
          this.load()
        }
      }
    })
  }
})
