// 网页版 DOM 级验证：用 jsdom 加载 index.html，跑各路由，断言渲染结果
const fs = require('fs')
const path = require('path')
const { JSDOM } = require('C:/Users/L/.workbuddy/binaries/node/workspace/node_modules/jsdom')

const base = __dirname
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8')
const errors = []
let pass = 0, fail = 0
function check(name, cond) {
  if (cond) { pass++; console.log('PASS', name) }
  else { fail++; console.log('FAIL', name) }
}

const dom = new JSDOM(html, {
  runScripts: 'dangerously',
  resources: 'usable',
  url: 'http://localhost:8899/#/',
  beforeParse: function (window) {
    window.matchMedia = function () { return { matches: false, addListener: function () {}, removeListener: function () {} } }
    window.confirm = function () { return true }
    window.scrollTo = function () {}
    window.HTMLMediaElement.prototype.load = function () {}
    window.HTMLMediaElement.prototype.play = function () { return Promise.resolve() }
    window.HTMLMediaElement.prototype.pause = function () {}
    window.onerror = function (msg) { errors.push(String(msg)) }
  }
})
const w = dom.window

function tick(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }

;(async function () {
  await tick(300)
  check('核心包已加载', !!w.YujiCore && typeof w.YujiCore.analyzer.analyze === 'function')
  check('存储层已加载', !!w.YujiStore && typeof w.YujiStore.putBlob === 'function')
  check('取帧层已加载', !!w.YujiDecode && typeof w.YujiDecode.analyzeVideo === 'function')
  check('应用已挂载', !!w.YujiApp && !!w.YujiRender)

  // 首页
  check('首页-品牌', w.document.querySelector('.brand-name') && w.document.querySelector('.brand-name').textContent.indexOf('羽迹') >= 0)
  check('首页-英雄区', !!w.document.querySelector('.hero'))
  check('首页-主行动CTA', !!w.document.querySelector('.cta'))
  check('首页-底栏4Tab', w.document.querySelectorAll('.tabbar .tab').length === 4)
  check('首页-空态提示', w.document.body.textContent.indexOf('还没有分析报告') >= 0)

  // 造一份真实报告写入 localStorage，验证报告页字段对齐
  var r = w.YujiCore.analyzer.analyze({
    level: '进阶', scenario: 'training', goal: '提升稳定性', videoInfo: { duration: 30 }, matchType: 'singles'
  })
  var vid = 'vid_test'
  r.videoId = vid
  w.YujiStore.upsert(w.YujiCore.C.STORAGE.ANALYSES, r, 'id')
  w.YujiStore.upsert(w.YujiCore.C.STORAGE.VIDEOS, { videoId: vid, duration: 30, status: '已完成' }, 'videoId')

  // 上传页
  w.location.hash = '#/upload'; await tick(160)
  check('上传页-标题', w.document.body.textContent.indexOf('新建训练分析') >= 0)
  check('上传页-选视频区', !!w.document.querySelector('.pick'))
  check('上传页-三项配置', w.document.querySelectorAll('.page-upload .card').length >= 3)

  // 报告页 默认 tab（防止初始 reportTab 值不匹配导致 tab-body 全空）
  w.YujiApp.state.reportTab = 'diagnosis'
  w.location.hash = '#/report?id=' + vid; await tick(200)
  check('报告页-默认tab有内容', w.document.querySelector('.tab-body').textContent.trim().length > 0)
  check('报告页-默认tab高亮', !!w.document.querySelector('#main .tab.on'))

  // 报告页 数据诊断
  w.YujiApp.state.reportTab = 'data'
  w.location.hash = '#/report?id=' + vid; await tick(200)
  check('报告页-视频卡', !!w.document.querySelector('.video-card'))
  check('报告页-评分卡', !!w.document.querySelector('.score-card'))
  check('报告页-KPI四宫格', w.document.querySelectorAll('.kpi-card').length === 4)
  check('报告页-综合诊断', w.document.body.textContent.indexOf('综合诊断结论') >= 0)
  check('报告页-关注项', w.document.querySelectorAll('.metric').length > 0)
  check('报告页-关键时刻', w.document.querySelectorAll('.moment').length > 0)
  check('报告页-复盘入口', w.document.body.textContent.indexOf('写一条复盘') >= 0)

  // 报告页 动作拆解
  w.YujiApp.state.reportTab = 'action'
  w.YujiRender.renderReport(vid); await tick(120)
  check('报告页-动作拆解分组', w.document.querySelectorAll('.group').length > 0)
  check('报告页-切片可点', w.document.querySelectorAll('.clip').length > 0)

  // 报告页 训练方案（验证 trainingPlan 对象结构修复）
  w.YujiApp.state.reportTab = 'plan'
  w.YujiRender.renderReport(vid); await tick(120)
  check('报告页-四周方案', w.document.querySelectorAll('.week').length === 4)
  check('报告页-每周清单', w.document.querySelectorAll('.bullets li').length > 0)

  // 日历
  w.location.hash = '#/calendar'; await tick(160)
  check('日历-月历网格', w.document.querySelectorAll('.cal-cell').length >= 28)
  check('日历-有打卡按钮', !!w.document.querySelector('#addCheckin'))

  // 我的
  w.location.hash = '#/profile'; await tick(160)
  check('我的-档案英雄区', !!w.document.querySelector('.profile-hero'))
  check('我的-四项统计', w.document.querySelectorAll('.stat-card').length === 4)
  check('我的-训练足迹', w.document.body.textContent.indexOf('训练足迹') >= 0)

  // 复盘
  w.location.hash = '#/review?id=' + vid; await tick(160)
  check('复盘-表单', !!w.document.querySelector('#rvSummary'))
  check('复盘-保存按钮', !!w.document.querySelector('#saveReview'))

  // 历史
  w.location.hash = '#/history'; await tick(160)
  check('历史-报告列表', w.document.querySelectorAll('.hist').length >= 1)

  // 回首页（含报告后状态）
  w.location.hash = '#/'; await tick(160)
  check('首页-报告后出现', w.document.querySelectorAll('.rep').length >= 1)

  check('无运行时错误', errors.length === 0)
  if (errors.length) console.log('ERRORS:', errors.slice(0, 5).join(' | '))

  console.log('\nRESULT', pass + ' PASS /', fail + ' FAIL')
  process.exit(fail ? 1 : 0)
})().catch(function (e) { console.error('TEST_CRASH', e); process.exit(1) })
