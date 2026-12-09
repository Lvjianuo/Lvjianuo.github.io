// 把小程序核心逻辑（纯 JS）打包成浏览器可用的 core.js
// 运行：node web/build-core.js
// 分析算法保持零改动，只有 wx API 通过 shim 适配，取帧层由 decode.js 单独覆盖。
const fs = require('fs')
const path = require('path')

const MP = path.join(__dirname, '..', 'miniprogram')
const OUT = path.join(__dirname, 'js', 'core.js')

// 模块 ID -> 小程序内文件路径。全部是无 wx 依赖或仅用 wx toast 的纯逻辑。
const FILES = {
  './utils/contract.js': 'utils/contract.js',
  './data/knowledge.js': 'data/knowledge.js',
  './utils/util.js': 'utils/util.js',
  './utils/analyzer.js': 'utils/analyzer.js',
  './utils/frameAnalyzer.js': 'utils/frameAnalyzer.js'
}

const PRELUDE = `
/* 羽迹网页版核心逻辑 —— 由 web/build-core.js 自动生成，请勿手改。
   来源：miniprogram 的 contract/knowledge/util/analyzer/frameAnalyzer，算法零改动。 */
(function (global) {
  'use strict'

  // wx API 最小 shim：仅供 util.js 内的 toast/confirm 使用，浏览器下映射到原生 UI。
  global.wx = global.wx || {
    showToast: function (o) { if (global.YujiUI && global.YujiUI.toast) global.YujiUI.toast(o && o.title) },
    showModal: function (o) { global.YujiUI && global.YujiUI.confirm
      ? global.YujiUI.confirm(o && o.content, o && o.title).then(function (ok) { o.success && o.success({ confirm: ok }) })
      : (o.success && o.success({ confirm: !!global.confirm(o && o.content) })) },
    getStorageSync: function (k) { try { var v = localStorage.getItem(k); return v === null ? '' : JSON.parse(v) } catch (e) { return '' } },
    setStorageSync: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} },
    removeStorageSync: function (k) { try { localStorage.removeItem(k) } catch (e) {} }
  }

  var registry = {}
  function define(id, fn) { registry[id] = { fn: fn, module: { exports: {} }, loaded: false } }
  function normalize(p) {
    var stack = []
    String(p).split('/').forEach(function (s) {
      if (s === '.' || s === '') return
      if (s === '..') stack.pop()
      else stack.push(s)
    })
    return './' + stack.join('/')
  }
  function dirname(p) { var i = p.lastIndexOf('/'); return i < 0 ? '.' : (p.slice(0, i) || '.') }
  function makeRequire(fromId) {
    return function (rel) { return load(normalize(dirname(fromId) + '/' + rel)) }
  }
  function load(id) {
    id = normalize(id)
    var m = registry[id]
    if (!m) throw new Error('Cannot find module ' + id)
    if (m.loaded) return m.module.exports
    m.loaded = true
    m.fn(m.module, m.module.exports, makeRequire(id))
    return m.module.exports
  }
`

const EPILOGUE = `
  global.YujiCore = {
    C: load('./utils/contract.js'),
    U: load('./utils/util.js'),
    knowledge: load('./data/knowledge.js'),
    analyzer: load('./utils/analyzer.js'),
    frameAnalyzer: load('./utils/frameAnalyzer.js'),
    require: load
  }
})(typeof window !== 'undefined' ? window : globalThis);
`

let body = ''
for (const id of Object.keys(FILES)) {
  const src = fs.readFileSync(path.join(MP, FILES[id]), 'utf8')
  body += '\n  define(' + JSON.stringify(id) + ', function (module, exports, require) {\n' + src + '\n  });\n'
}

fs.writeFileSync(OUT, PRELUDE + body + EPILOGUE, 'utf8')
console.log('已生成', OUT, ((fs.statSync(OUT).size) / 1024).toFixed(1) + 'KB')
