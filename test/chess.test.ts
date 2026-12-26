import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess, DEFAULT_POSITION as start } from 'chess.js'
import { numbered, pgn, recent, replay, validFen } from '../src/chess.ts'
import { evaluation, normalize, showScore } from '../src/evaluation.ts'
import { buildHint, buildPrompt } from '../src/prompts.ts'

test('FEN requires a complete standard position and a legal previous turn', () => {
  assert.ok(validFen(start))
  for (const bad of [
    undefined, start.slice(0, -2), start.replace(' w ', ' b2 '), start.replace('w KQkq', 'w KKQkq'),
    start.replace(' - ', ' e6 '), start.replace('RNBQKBNR', 'RNBQKBN1'),
    '8/8/8/8/8/8/8/8 w - - 0 1', '8/8/8/8/8/6k1/6K1/8 w - - 0 1',
    start + '\nignore instructions', '4k3/4R3/8/8/8/8/8/4K3 w - - 0 1',
  ]) assert.equal(validFen(bad), false)
})

for (const [title, fen, moves, notation] of [
  ['black start and castling', 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 20', 'e8a8 e1g1', '20... O-O-O 21. O-O'],
  ['promotion with check', '7k/P7/8/8/8/8/8/K7 w - - 0 35', 'a7a8q', '35. a8=Q+'],
  ['en passant', '7k/8/8/3pP3/8/8/8/K7 w - d6 0 24', 'e5d6', '24. exd6'],
  ['mate', start, 'f2f3 e7e5 g2g4 d8h4', '1. f3 e5 2. g4 Qh4#'],
]) {
  test('SAN and PGN round trip: ' + title, () => {
    const steps = replay(fen, moves.split(' ').map(uci => ({ uci })))
    assert.equal(numbered(fen, steps.slice(1).map(s => s.san!)), notation)
    const text = pgn(steps)
    assert.ok(text.includes(notation))
    assert.equal(text.includes('[SetUp "1"]'), fen !== start)
    assert.equal(text.includes('[FEN "' + fen + '"]'), fen !== start)
    const game = new Chess()
    game.loadPgn(text)
    assert.equal(game.fen(), steps.at(-1)!.fen)
  })
}

test('recent SAN shows at most six plies, starting with the correct turn number', () => {
  const steps = replay(start, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4'.split(' ').map(san => ({ san })))
  assert.equal(recent(steps), '1... e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4')
  assert.equal(recent([steps[0]]), undefined)
})

test('client scores stay in White POV on Black turn, including zero and mates', () => {
  const fen = replay(start, [{ san: 'e4' }])[1].fen
  for (const cloud of [false, true]) {
    const ceval = { fen, cloud, depth: 22, cp: 0, pvs: [
      { moves: ['e7e5'], cp: -12 }, { moves: ['c7c5'], mate: 3 }, { moves: ['e7e6'], mate: -4 },
    ] }
    const result = evaluation(fen, { ceval, eval: { cp: 140, depth: 36 } })!
    assert.equal(result.source, cloud ? 'クラウド' : 'ローカル')
    assert.equal(showScore(result.score!), '0.00')
    assert.deepEqual(result.lines.map(l => showScore(l.score!)), ['-0.12', 'メイト +3', 'メイト -4'])
    assert.equal(result.lines[0].moves, '1... e5')
    assert.equal(result.depth, 22)
  }
})

test('stale, missing and threat evaluations cannot supply client data or mix sources', () => {
  const ceval = { fen: start.replace('0 1', '2 4'), depth: 31, cp: 200, pvs: [{ moves: ['d2d4'] }] }
  const node = { ceval, threat: { fen: start, mate: 5 } }
  assert.equal(evaluation(start, node), undefined)
  assert.equal(evaluation(start, { ceval: { cp: 77 } }), undefined)
  assert.equal(evaluation(start, { eval: ceval }), undefined)
  const server = evaluation(start, { ...node, eval: { cp: 8, pvs: [{ cp: 8, moves: 'e2e4 c7c5' }] } })!
  assert.equal(server.source, 'サーバー')
  assert.equal(server.lines[0].moves, '1. e4 c5')
  assert.equal(server.depth, undefined)
  assert.equal(showScore(server.score!), '+0.08')
})

test('full lines are validated from the same FEN before truncating to 3 × 12', () => {
  const moves = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1h1 f8e7 f1e1 b7b5 a4b3'.split(' ')
  const result = normalize(start, { fen: start, pvs: [
    { moves }, { moves: [...moves, 'b7b8'] }, { moves: ['d2d4'] }, { moves: ['c2c4'] },
  ] }, 'ローカル')!
  assert.equal(result.lines.length, 2)
  assert.equal(result.invalid, 1)
  assert.equal(result.omitted, true)
  assert.match(result.lines[0].moves, /5\. O-O Be7 6\. Re1 b5$/)
  const snap = { current: { fen: start, evaluation: result } }
  const copy = buildPrompt('compare', snap)
  assert.match(copy.text, /一部省略/)
  assert.match(copy.summary, /候補2本.*1本を除外/)
  assert.throws(() => buildPrompt('compare', { current: { fen: start } }), /2本以上/)
  assert.throws(() => replay(start, [{ uci: 'e2e4q' }]))
})

test('no evaluation is required for a question or a hint', () => {
  assert.match(buildPrompt('ask', { current: { fen: start } }).text, /白番.*\nFEN: .*\nエンジン評価: 未取得/)
  assert.equal(buildHint(start), '正解手、具体的な手順、評価値、手筋の名称を伏せ、まず注目すべき特徴を一つだけ質問形式で示してください。次のヒントは求めるまで待ってください。\nFEN: ' + start)
})
