import { ply } from './chess.ts'
import { showScore, type Evaluation } from './evaluation.ts'

export const labels = {
  ask: '質問', hint: 'ヒント', compare: '比較', previous: '直前の手', pgn: '棋譜', open: '解析盤で開く',
}
export type Action = keyof typeof labels
export type Detail = Exclude<Action, 'hint' | 'open'>
export type Position = { fen: string; recent?: string; evaluation?: Evaluation }
export type Snapshot = {
  current: Position
  previous?: Position
  played?: string
  record?: { scope: string; pgn: string }
}

export function buildHint(fen: string): string {
  return '正解手、具体的な手順、評価値、手筋の名称を伏せ、まず注目すべき特徴を一つだけ質問形式で示してください。次のヒントは求めるまで待ってください。\nFEN: ' + fen
}

const instructions = {
  ask: '相手の脅威と候補手を発見する手掛かりを説明してください。',
  compare: '第一候補と他の候補で、相手の最も強い応手がどう変わるか説明してください。',
  previous: 'この手の狙い、見落とし得る反撃、代案を比較してください。解析深度の異なる評価差だけで悪手と断定しないでください。',
  pgn: '重要な分岐を最大3か所挙げ、次回の対局で何を確認すればよいか説明してください。',
}

function describe(name: string, pos: Position, withEval = true): string {
  const out = [name + (ply(pos.fen) % 2 ? '（黒番）' : '（白番）'), 'FEN: ' + pos.fen]
  if (pos.recent) out.push('直近の手: ' + pos.recent)
  if (withEval) {
    const ev = pos.evaluation
    if (ev && (ev.score || ev.lines.length)) {
      const info = [ev.source, '白視点', ev.source === 'パズル画面' ? '画面の表示範囲のみ' : '保存済み']
      if (ev.depth) info.push('深度 ' + ev.depth)
      out.push('エンジン評価（' + info.join('・') + '）: ' + (ev.score ? showScore(ev.score) : '総合値なし'))
      ev.lines.forEach((line, i) => out.push(
        '候補' + (i + 1) + (line.score ? '（' + showScore(line.score) + '）' : '') + ': ' + line.moves,
      ))
      if (ev.omitted) out.push('一部省略（上位3本、各12半手まで）')
    } else out.push('エンジン評価: 未取得。未検証の数値は示さないでください。')
    if (ev?.invalid) out.push('不正な読み筋を' + ev.invalid + '本除外しました。')
  }
  return out.join('\n')
}

export function buildPrompt(action: Detail, snap: Snapshot) {
  const { current, previous, played, record } = snap
  const count = current.evaluation?.lines.length ?? 0
  let invalid = current.evaluation?.invalid ?? 0
  let summary = '候補' + count + '本'
  const parts = ['日本語でチェスの手筋を解説してください。' + instructions[action]]
  if (action === 'compare' && count < 2)
    throw new Error((invalid ? '不正な読み筋を' + invalid + '本除外。' : '') +
      '比較には候補が2本以上必要です。解析盤で候補手を増やすか「質問」を使ってください。')
  if (action === 'previous') {
    if (!previous || !played) throw new Error('直前の手を確認できません。')
    parts.push(describe('着手前', previous), '実際の手: ' + played, describe('着手後', current))
    invalid += previous.evaluation?.invalid ?? 0
    summary = '候補 着手前' + (previous.evaluation?.lines.length ?? 0) + '本・着手後' + count + '本'
  } else if (action === 'pgn') {
    if (!record) throw new Error('棋譜の手順を確認できません。')
    summary = record.scope
    const n = ply(current.fen)
    const next = (Math.floor(n / 2) + 1) + (n % 2 ? '...' : '.')
    parts.push('対象範囲: ' + record.scope, describe('選択局面 ' + next, current, false), 'PGN:\n' + record.pgn)
  } else parts.push(describe('局面', current))
  if (invalid) summary += '・不正な読み筋' + invalid + '本を除外'
  return { text: parts.join('\n'), summary }
}
