import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { Chess, DEFAULT_POSITION as start } from 'chess.js'

const bundle = await readFile('dist/lichess-chatgpt.user.js', 'utf8')
const origin = 'https://lichess.org'
const e4 = new Chess()
e4.move('e4')
const black = e4.fen()
const hint = '正解手、具体的な手順、評価値、手筋の名称を伏せ、まず注目すべき特徴を一つだけ質問形式で示してください。次のヒントは求めるまで待ってください。\nFEN: '
const root = { id: '', fen: start }
const first = {
  id: 'aa', uci: 'e2e4', fen: black,
  ceval: { fen: black, cp: -14, depth: 17, cloud: true, pvs: [
    { cp: -14, moves: ['c7c5', 'g1f3'] }, { cp: 0, moves: ['e7e5'] }, { cp: 25, moves: ['e7e2'] },
  ] },
}
const analysis = {
  synthetic: true, ongoing: false, path: 'aa', flipped: true,
  data: { game: { id: 'synthetic', variant: { key: 'standard' } } },
  node: first, nodeList: [root, first], mainline: [root, first],
}
const analyseBody = '<main class="analyse"><div class="board"></div><div class="analyse__underboard"></div></main>'

let browser
before(async () => {
  const executablePath = process.env.CHROME_PATH
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    chromiumSandbox: true,
  })
  console.log('Chrome', browser.version())
})
after(async () => browser?.close())

// Use the distribution file against local fixtures. No request leaves the browser.
async function fixture(t, url, body, { ctrl, mobile = false, keys = false } = {}) {
  const context = await browser.newContext({
    serviceWorkers: 'block', viewport: { width: mobile ? 320 : 1024, height: 760 }, hasTouch: mobile,
  })
  const errors = []
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(3000)
  await context.route('**/*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="ja"><meta charset="utf-8"><style>
    body{margin:0}.board{height:240px;background:#497}.puzzle{display:grid;grid-template-areas:"board" "session" "tools"}
    .puzzle .board{grid-area:board}.puzzle__session{display:flex;flex-wrap:wrap;grid-area:session}
    .puzzle__tools{grid-area:tools} .puzzle__side__metas{display:none}
    </style><body><div id="main-wrap">${body}</div><textarea id="paste"></textarea></body></html>`,
  }))
  await context.grantPermissions(['clipboard-write'], { origin })
  const script = keys ? bundle.replace('var shortcuts = {};', 'var shortcuts = {KeyQ:"ask", KeyH:"hint"};') : bundle
  await page.addInitScript({ content: `
    window.unsafeWindow = window
    window.site = {analysis: ${JSON.stringify(ctrl)}}
    window.copies = []
    window.open = (...args) => window.opened = args
    window.GM_setClipboard = (text, type, done) => {
      if(type !== 'text') throw Error('wrong format')
      window.copies.push(text)
      if (window.reject) return Promise.reject(Error('denied'))
      if (window.delay) { window.finish = done; return }
      navigator.clipboard.writeText(text).then(() => done(), () => done(false))
    }
    ${script}
  ` })
  await page.goto(origin + url)
  await settle(page)
  return page
}

function settle(page) {
  return page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
}
const panel = page => page.locator('#lichess-chatgpt')
const status = page => panel(page).getByRole('status')
const button = (page, name) => panel(page).getByRole('button', { name, exact: true })
const copies = page => page.evaluate(() => window.copies)

test('distribution copies a Japanese question and hint through the Chrome clipboard', async t => {
  const page = await fixture(t, '/analysis', analyseBody, { ctrl: analysis })
  assert.equal(await panel(page).count(), 1)
  await button(page, '質問').click()
  await status(page).filter({ hasText: 'コピーしました・候補2本・不正な読み筋1本を除外' }).waitFor()
  await page.locator('#paste').focus()
  await page.keyboard.press('Control+v')
  const text = await page.locator('#paste').inputValue()
  assert.equal(text, (await copies(page))[0])
  assert.ok(text.includes('局面（黒番）\nFEN: ' + black + '\n直近の手: 1. e4'))
  assert.match(text, /クラウド・白視点・保存済み・深度 17.*-0\.14/)
  assert.match(text, /1\.\.\. c5 2\. Nf3/)
  await button(page, '比較').click()
  assert.match((await copies(page)).at(-1), /第一候補/)
  await button(page, '直前の手').click()
  assert.match((await copies(page)).at(-1), /実際の手: 1\. e4/)
  await button(page, '棋譜').click()
  assert.match((await copies(page)).at(-1), /1\. e4 \*$/)
  await button(page, 'ヒント').click()
  await status(page).filter({ hasText: 'コピーしました・ヒント' }).waitFor()
  assert.equal((await copies(page)).at(-1), hint + black)
})

test('320px tap layout and failure fallback keep the board clear and select all', async t => {
  const page = await fixture(t, '/analysis', analyseBody, { ctrl: analysis, mobile: true })
  await page.evaluate(() => { window.reject = true; delete site.analysis.node.ceval })
  await button(page, 'その他').tap()
  await button(page, '比較').tap()
  assert.match(await status(page).textContent(), /2本以上/)
  assert.deepEqual(await copies(page), [])
  await button(page, '質問').tap()
  await button(page, '全選択').tap()
  const area = panel(page).locator('textarea')
  assert.equal(await area.evaluate(el => el.readOnly && el.selectionStart === 0 && el.selectionEnd === el.value.length), true)
  assert.match(await area.inputValue(), /エンジン評価: 未取得/)
  assert.doesNotMatch(await status(page).textContent(), /コピーしました/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  assert.ok((await panel(page).boundingBox()).y >= 240)
  await page.evaluate(() => { site.analysis.node.fen = 'unknown'; document.querySelector('main').classList.add('changed') })
  await settle(page)
  await button(page, '質問').tap()
  assert.match(await status(page).textContent(), /FEN/)
  assert.equal((await copies(page)).length, 1)
})

test('stale clipboard callbacks, chapter changes, redraws and unsupported navigation', async t => {
  const study = { data: { id: '12345678', chapter: { id: 'abc12345' } }, vm: { chapterId: 'abc12345' } }
  const page = await fixture(t, '/study/12345678', analyseBody, { ctrl: { ...analysis, study } })
  await page.evaluate(() => { window.delay = true })
  await button(page, '質問').click()
  await page.evaluate(() => {
    const s = site.analysis.study
    s.vm.chapterId = s.data.chapter.id = 'different'
    window.finish()
  })
  assert.match(await status(page).textContent(), /局面が変わりました/)
  await page.evaluate(() => {
    document.querySelector('main').replaceWith(document.querySelector('main').cloneNode(true))
    document.querySelector('#lichess-chatgpt').remove()
    site.analysis.node = site.analysis.nodeList[0]
    site.analysis.nodeList.length = 1
    site.analysis.path = ''
    window.delay = false
  })
  await settle(page)
  assert.equal(await panel(page).count(), 1)
  assert.ok(await button(page, '直前の手').isDisabled())
  await page.evaluate(() => { history.pushState(null, '', '/tv'); document.querySelector('main').className = 'round' })
  await settle(page)
  assert.equal(await panel(page).count(), 0)
})

test('optional shortcuts respect editing, IME, repeats, conflicts and execution-time gates', async t => {
  const page = await fixture(t, '/analysis', analyseBody, { ctrl: analysis, keys: true })
  await page.evaluate(() => {
    const press = (target, flags = {}) => {
      const event = new KeyboardEvent('keydown', {
        code: 'KeyH', ctrlKey: true, shiftKey: true, altKey: true, bubbles: true, cancelable: true, ...flags,
      })
      target.dispatchEvent(event)
    }
    press(document.querySelector('#paste'))
    press(document, { isComposing: true })
    press(document, { repeat: true })
    document.addEventListener('keydown', e => e.preventDefault(), { once: true })
    press(document)
    press(document)
  })
  assert.deepEqual(await copies(page), [hint + black])
  await status(page).filter({ hasText: 'コピーしました' }).waitFor()
  await page.evaluate(() => {
    site.analysis.ongoing = true
    document.querySelector('#lichess-chatgpt').shadowRoot.querySelector('button').click()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', ctrlKey: true, shiftKey: true, altKey: true }))
  })
  assert.equal(await panel(page).count(), 0)
  assert.equal((await copies(page)).length, 1)
})

async function checkAnalysis(page, initial, moves) {
  const [url, target, features] = await page.evaluate(() => window.opened)
  assert.deepEqual([target, features], ['_blank', 'noopener,noreferrer'])
  const prefix = origin + '/analysis/pgn/'
  assert.ok(url.startsWith(prefix) && url.endsWith('#last'))
  const pgn = decodeURIComponent(url.slice(prefix.length, -5)).replace(/[_+]/g, ' ')
  assert.doesNotMatch(pgn, /abcd1234|Abc12|test/)
  const board = new Chess()
  board.loadPgn(pgn)
  assert.deepEqual(board.history(), moves)
  while (board.undo()) {}
  assert.equal(board.fen(), initial)
}

const puzzleBody = `<main class="puzzle puzzle-play"><div class="board"></div>
<div class="puzzle__side__metas"><div class="infos puzzle"><a href="/training/Abc12">#Abc12</a></div></div>
<div class="puzzle__tools">
<div class="ceval-wrap none"><div class="pv_box" data-fen="${black}">
<div class="pv" data-uci="c7c5"><strong>-0.2</strong><san data-board="8|c7c5">c5</san></div>
<div class="pv" data-uci="e7e5"><strong>+0.1</strong><san data-board="8|e7e5">e5</san></div>
</div></div>
<div class="puzzle__moves"><move p="ff">d4</move><move class="active current" p="aa"><index>1.</index>e4<eval>+4</eval></move><move p="aabb">c5</move></div>
<div class="puzzle__feedback play"></div>
</div></main>`

test('initial puzzle without a session, retry, solution, next puzzle and streak', async t => {
  const page = await fixture(t, '/ja/training', puzzleBody, { mobile: true })
  for (const phase of ['play', 'fail', 'good']) {
    await page.evaluate(phase => { document.querySelector('.puzzle__feedback').className = 'puzzle__feedback ' + phase }, phase)
    assert.equal(await panel(page).locator('button').count(), 1)
    await button(page, 'ヒント').tap()
    await status(page).filter({ hasText: 'コピーしました' }).waitFor()
    assert.equal((await copies(page)).at(-1), hint + black)
  }
  await page.evaluate(() => {
    document.querySelector('.ceval-wrap').classList.remove('none')
    document.querySelector('.puzzle__feedback').outerHTML = '<div class="puzzle__feedback after"><div class="complete"></div></div>'
    document.querySelector('main').insertAdjacentHTML('beforeend', '<div class="puzzle__session"></div>')
  })
  await button(page, 'その他').tap()
  await button(page, '比較').tap()
  assert.match((await copies(page)).at(-1), /パズル画面.*\n.*1\.\.\. c5\n.*1\.\.\. e5/)
  await button(page, '解析盤で開く').tap()
  await checkAnalysis(page, start, ['e4'])
  await page.evaluate(() => {
    document.querySelector('move.active').classList.remove('active')
    document.querySelector('.puzzle__moves').insertAdjacentHTML('beforeend', '<move class="active" p="aacc">e5</move>')
  })
  await button(page, 'その他').tap()
  await button(page, '解析盤で開く').tap()
  await checkAnalysis(page, start, ['e4', 'e5'])
  await page.evaluate(() => {
    document.querySelector('.puzzle__feedback').className = 'puzzle__feedback play'
    document.querySelector('.puzzle__side__metas a').href = '/training/Zxc99'
    document.querySelector('.puzzle__moves').innerHTML = '<move p="cc" class="active">d4</move>'
  })
  await button(page, 'ヒント').tap()
  const next = new Chess()
  next.move('d4')
  assert.equal((await copies(page)).at(-1), hint + next.fen())
  assert.equal(await panel(page).count(), 1)
  await page.evaluate(() => document.querySelector('main').classList.add('puzzle--streak'))
  await settle(page)
  assert.equal(await panel(page).count(), 0)
})

const round = {
  game: { id: 'abcd1234', source: 'ai', rated: false, status: { id: 20, name: 'started' }, variant: { key: 'standard' } },
  player: { color: 'white', id: 'test' }, opponent: { color: 'black', ai: 5 },
  steps: [{ ply: 0, fen: start }],
}

function roundBody(data, moves = ['e4']) {
  const first = data.steps?.[0]?.ply ?? 0
  const line = moves.map((san, i) => `<aux8 class="${i === moves.length - 1 ? 'bfCf' : ''}">${san}</aux8>`).join('')
  return `<main class="round"><div class="round__app variant-${data.game?.variant.key ?? 'standard'}">
    <div class="rcontrols"></div>
    <r7lv><maxn><button data-ply="${first}"></button><button data-ply="${first + moves.length - 1}"></button>
    <button data-ply="-" disabled></button><button data-ply="-" disabled></button></maxn>
    <dv2x><ukxz>1</ukxz>${first % 2 ? '<aux8>…</aux8>' : ''}${line}</dv2x></r7lv></div>
    <div class="round__underboard"></div></main>
    <script id="seed" type="application/json">${JSON.stringify({ data })}</script>
    <script>document.querySelector('#seed').remove()</script>`
}

test('AI analysis carries only the confirmed line and rejects past positions', async t => {
  const page = await fixture(t, '/game/abcd1234test', roundBody(round))
  await button(page, '質問').click()
  assert.ok((await copies(page))[0].includes(black))
  await button(page, '解析盤で開く').click()
  await checkAnalysis(page, start, ['e4'])
  await page.evaluate(() => {
    window.opened = null
    document.querySelector('maxn button:last-child').disabled = false
  })
  await button(page, '解析盤で開く').click()
  assert.equal(await page.evaluate(() => window.opened), null)
  await button(page, 'ヒント').click()
  assert.equal((await copies(page)).length, 1)
  await page.evaluate(() => {
    window.opened = null
    history.pushState(null, '', '/game/otherone')
    document.querySelector('#lichess-chatgpt').shadowRoot.querySelector('.extra button').click()
  })
  assert.equal(await page.evaluate(() => window.opened), null)
  assert.equal(await panel(page).count(), 0)
})

test('AI analysis preserves a black-to-move starting position and check', async t => {
  const data = {
    ...round, game: { ...round.game, source: 'position', variant: { key: 'fromPosition' } },
    steps: [{ ply: 1, fen: black }],
  }
  const body = roundBody(data, ['d5', 'Bb5+'])
  const page = await fixture(t, '/game/abcd1234test', body)
  await button(page, '解析盤で開く').click()
  await checkAnalysis(page, black, ['d5', 'Bb5+'])
})

test('mock human, BOT, correspondence, spectator and unknown pages have no controls or hotkeys', async t => {
  const page = await fixture(t, '/game/abcd1234', roundBody({ ...round, opponent: { color: 'black' } }), { keys: true })
  for (const data of [
    { ...round, opponent: { color: 'black', user: { title: 'BOT' } } },
    { ...round, correspondence: {} },
    { ...round, player: { color: 'white', spectator: true } },
    {},
  ]) {
    assert.equal(await panel(page).count(), 0)
    await page.keyboard.press('Control+Alt+Shift+q')
    assert.deepEqual(await copies(page), [])
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: roundBody(data) }))
    await page.reload()
    await settle(page)
  }
  assert.equal(await panel(page).count(), 0)
  assert.deepEqual(await copies(page), [])
})
