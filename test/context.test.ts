import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_POSITION as start } from 'chess.js'
import { replay } from '../src/chess.ts'
import { analysisMode, analysisSnapshot, type Analysis, type TreeNode } from '../src/adapters/analysis.ts'
import { officialAI } from '../src/adapters/round.ts'
import { route } from '../src/context.ts'
import { buildPrompt } from '../src/prompts.ts'

function fixture(): Analysis {
  const root: TreeNode = { id: '', fen: start }
  const first: TreeNode = { id: 'aa', uci: 'e2e4', fen: replay(start, [{ san: 'e4' }])[1].fen }
  const main: TreeNode = { id: 'bb', uci: 'e7e5', fen: replay(first.fen, [{ san: 'e5' }])[1].fen }
  const side: TreeNode = { id: 'cc', uci: 'c7c5', fen: replay(first.fen, [{ san: 'c5' }])[1].fen }
  side.ceval = { fen: side.fen, cp: 0, pvs: [{ moves: ['g1f3'], cp: 0 }] }
  root.children = [first]
  first.children = [side, main]
  return {
    data: { game: { id: 'synthetic', variant: { key: 'standard' }, status: { id: 20, name: 'started' } } },
    ongoing: false, synthetic: true, node: side, nodeList: [root, first, side], path: 'aacc',
    mainline: [root, first, main],
  }
}

test('selected branch identifies its own parent, including missing evaluations', () => {
  const ctrl = fixture()
  const snap = analysisSnapshot(ctrl, 'analysis', 'previous')
  assert.equal(snap.played, '1... c5')
  assert.equal(snap.previous?.fen, ctrl.nodeList[1].fen)
  assert.equal(snap.current.fen, ctrl.node.fen)
  ctrl.node.ceval!.pvs![0].moves = ['e2e4']
  const { text } = buildPrompt('previous', snap)
  assert.match(text, /着手前（黒番）.*\nFEN: .*\nエンジン評価: 未取得/)
  assert.match(text, /着手後（白番）[\s\S]*2\. Nf3/)
  ctrl.path = 'aabb'
  assert.throws(() => buildPrompt('previous', analysisSnapshot(ctrl, 'analysis', 'previous')))
  assert.equal(analysisSnapshot(ctrl, 'analysis', 'ask').current.recent, undefined)
})

test('free path, study chapter and original game path export different scopes', () => {
  const ctrl = fixture()
  ctrl.gamePath = 'aabb'
  ctrl.data.game.winner = 'white'
  const record = (mode: 'analysis' | 'study' | 'game') => buildPrompt('pgn', analysisSnapshot(ctrl, mode, 'pgn')).text
  assert.match(record('analysis'), /選択経路[\s\S]*1\. e4 c5 \*$/)
  assert.match(record('study'), /現在章の本譜[\s\S]*1\. e4 e5 \*$/)
  ctrl.mainline = ctrl.nodeList
  const game = record('game')
  assert.match(game, /終了済み対局の本譜[\s\S]*1\. e4 e5 1-0$/)
  assert.ok(game.includes(ctrl.node.fen))
  assert.doesNotMatch(game, /White|Black|Site|候補|Nf3|https:/)
})

test('analysis requires the correct URL, mode, game, known end state and variant', () => {
  const ctrl = fixture()
  const mode = (url: string) => analysisMode(route(url)!, ctrl)
  assert.equal(mode('/analysis'), 'analysis')
  assert.equal(mode('/game/abcdefgh'), undefined)
  ctrl.data.game.variant.key = 'atomic'
  assert.equal(mode('/analysis'), undefined)
  ctrl.data.game.variant.key = 'standard'
  ctrl.synthetic = false
  ctrl.data.game.id = 'abcdefgh'
  for (const url of ['/abcdefgh', '/game/abcdefgh/black', '/game/abcdefgh/white/analysis']) {
    ctrl.data.game.status = { id: 20, name: 'started' }
    assert.equal(mode(url), undefined)
    ctrl.data.game.status = { id: 76, name: 'resign' }
    assert.equal(mode(url), undefined)
    ctrl.data.game.status = { id: 31, name: 'resign' }
    assert.equal(mode(url), 'game')
    ctrl.ongoing = true
    assert.equal(mode(url), undefined)
    ctrl.ongoing = false
  }
  assert.equal(mode('/game/otherone'), undefined)
  for (const path of ['/storm', '/racer', '/streak', '/tv', '/broadcast/title/abcdefgh', '/study'])
    assert.equal(route(path), undefined)
})

test('study denies relays, concealed lessons and chapter transitions', () => {
  const ctrl = fixture()
  const url = route('/study/12345678/abc12345')!
  ctrl.study = { data: { id: '12345678', chapter: { id: 'abc12345' } }, vm: { chapterId: 'abc12345' } }
  assert.equal(analysisMode(url, ctrl), 'study')
  ctrl.study.vm.loading = true
  assert.equal(analysisMode(url, ctrl), undefined)
  ctrl.study.vm.loading = false
  ctrl.study.data.chapter.conceal = 0
  assert.equal(analysisMode(url, ctrl), undefined)
  delete ctrl.study.data.chapter.conceal
  ctrl.study.relay = {}
  assert.equal(analysisMode(url, ctrl), undefined)
})

test('round requires a participating player and an official AI, never name, URL or casual alone', () => {
  const data = {
    game: { id: 'abcdefgh', source: 'ai', rated: false, status: { id: 20, name: 'started' }, variant: { key: 'standard' } },
    player: { id: 'test', color: 'white' }, opponent: { color: 'black', ai: 4 },
    steps: [{ ply: 0, fen: start }],
  }
  assert.deepEqual(officialAI(data, 'abcdefgh'), { id: 'abcdefgh', variant: 'standard', start })
  assert.equal(officialAI(data, 'otherone'), undefined)
  for (const overrides of [
    { player: { color: 'white', spectator: true } },
    { opponent: { color: 'black', name: 'Stockfish' } },
    { opponent: { ...data.opponent, user: { title: 'BOT' } } },
    { opponent: { color: 'black', ai: 0 } },
    { correspondence: { daysPerTurn: 1 } },
    { game: { ...data.game, source: 'lobby' } },
    { game: { ...data.game, source: 'unknown' } },
    { game: { ...data.game, variant: { key: 'chess960' } } },
    { game: { ...data.game, rated: true } },
    { steps: [] },
  ]) assert.equal(officialAI({ ...data, ...overrides }, 'abcdefgh'), undefined)
})
