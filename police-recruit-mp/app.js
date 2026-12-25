App({
  onLaunch() {
    // 初始化错题本与已读记录
    if (!wx.getStorageSync('wrong_items')) {
      wx.setStorageSync('wrong_items', [])
    }
    if (!wx.getStorageSync('read_sections')) {
      wx.setStorageSync('read_sections', [])
    }
  },
  globalData: {}
})
