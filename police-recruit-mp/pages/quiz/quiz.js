const topic = require('../../data/topic.js')
const md = require('../../utils/md.js')

const LETTERS = ['A', 'B', 'C', 'D']

Page({
  data: {
    letters: LETTERS,
    items: [],
    rightCount: 0,
    doneCount: 0,
    allDone: false
  },

  onLoad() {
    this.setData({
      items: topic.examples.map((ex) => ({
        id: ex.id,
        stem: ex.stem,
        choices: ex.choices,
        answer: ex.answer,
        answerLetter: LETTERS[ex.answer],
        analysis: md.inline(ex.analysis),
        trap: ex.trap,
        selected: -1,
        answered: false,
        isRight: false
      }))
    })
  },

  choose(e) {
    const { qi, ci } = e.currentTarget.dataset
    const item = this.data.items[qi]
    if (item.answered) return

    const isRight = ci === item.answer
    item.selected = ci
    item.answered = true
    item.isRight = isRight

    const items = this.data.items
    const doneCount = items.filter((i) => i.answered).length
    const rightCount = items.filter((i) => i.isRight).length

    this.setData({
      items,
      doneCount,
      rightCount,
      allDone: doneCount === items.length
    })

    // 答错自动收进错题本（按题目 id 去重）
    if (!isRight) {
      this.saveWrong(item, ci)
    } else {
      wx.showToast({ title: '回答正确', icon: 'success' })
    }
  },

  saveWrong(item, ci) {
    const list = wx.getStorageSync('wrong_items') || []
    if (list.some((w) => w.id === item.id)) return
    list.unshift({
      id: item.id,
      from: '例题',
      q: item.stem,
      stem: item.stem,
      choices: item.choices,
      answer: item.answer,
      userIndex: ci,
      analysis: item.analysis,
      ts: Date.now()
    })
    wx.setStorageSync('wrong_items', list)
    wx.showToast({ title: '已收入错题本', icon: 'none' })
  },

  reset() {
    this.onLoad()
  }
})
