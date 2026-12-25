const topic = require('../../data/topic.js')
const md = require('../../utils/md.js')

Page({
  data: {
    mnemonics: topic.mnemonics,
    mistakes: topic.mistakes.map((m) => md.inline(m))
  }
})
