import { numbered, replay } from './chess.ts'

type Score = { cp: number } | { mate: number }
type RawScore = { cp?: number; mate?: number }
export type RawEval = RawScore & {
  fen?: string
  depth?: number
  cloud?: boolean
  pvs?: (RawScore & { moves: string[] | string })[]
}

export type Evaluation = {
  source: 'ローカル' | 'クラウド' | 'サーバー' | 'パズル画面'
  depth?: number
  score?: Score
  lines: { score?: Score; moves: string }[]
  omitted: boolean
  invalid: number
}

function score(value: RawScore): Score | undefined {
  if (Number.isSafeInteger(value.mate)) return { mate: value.mate! }
  if (Number.isSafeInteger(value.cp)) return { cp: value.cp! }
}

export function showScore(value: Score): string {
  const signed = (n: number, digits: number) => (n > 0 ? '+' : '') + n.toFixed(digits)
  return 'mate' in value ? 'メイト ' + signed(value.mate, 0) : signed(value.cp / 100, 2)
}

// Lichess has already converted all three sources to White's perspective.
export function normalize(fen: string, ev: RawEval, source: Evaluation['source']): Evaluation | undefined {
  if (ev.fen !== fen && !(source === 'サーバー' && ev.fen === undefined)) return
  const pvs = Array.isArray(ev.pvs) ? ev.pvs : []
  const result: Evaluation = {
    source, score: score(ev), lines: [], omitted: pvs.length > 3, invalid: 0,
    depth: Number.isSafeInteger(ev.depth) && ev.depth! > 0 ? ev.depth : undefined,
  }
  for (const pv of pvs.slice(0, 3)) {
    try {
      const moves = typeof pv.moves === 'string' ? pv.moves.trim().split(/\s+/) : Array.from(pv.moves)
      if (!moves.length || moves.some(m => typeof m !== 'string')) throw new Error('空の読み筋')
      const steps = replay(fen, moves.map(uci => ({ uci })))
      const sans = steps.slice(1, 13).map(step => step.san!)
      if (moves.length > 12) result.omitted = true
      result.lines.push({ score: score(pv), moves: numbered(fen, sans) })
    } catch {
      result.invalid++
    }
  }
  return result.score || result.lines.length || result.invalid ? result : undefined
}

export function evaluation(fen: string, node: { ceval?: RawEval; eval?: RawEval }) {
  const client = node.ceval
  const local = client && normalize(fen, client, client.cloud ? 'クラウド' : 'ローカル')
  return local ?? (node.eval && normalize(fen, node.eval, 'サーバー'))
}
