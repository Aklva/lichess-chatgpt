import { Chess, DEFAULT_POSITION, validateFen, type Square } from 'chess.js'

export type Step = { fen: string; san?: string }
export type MoveInput = { uci?: string; san?: string }

export function validFen(fen: unknown): fen is string {
  if (typeof fen !== 'string' || !/^[prnbqkPRNBQK1-8/]+ [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d+ [1-9]\d*$/.test(fen))
    return false
  if (!validateFen(fen).ok) return false
  const board = new Chess(fen)
  const [, turn, rights, ep] = fen.split(' ')
  const other = turn === 'w' ? 'b' : 'w'
  const king = board.findPiece({ type: 'k', color: other })[0]
  if (board.isAttacked(king, board.turn())) return false
  for (const right of rights) {
    if (right === '-') break
    const color = right === right.toUpperCase() ? 'w' : 'b'
    const rank = color === 'w' ? '1' : '8'
    const k = board.get(('e' + rank) as Square)
    const rook = board.get(((right.toLowerCase() === 'k' ? 'h' : 'a') + rank) as Square)
    if (k?.type !== 'k' || k.color !== color || rook?.type !== 'r' || rook.color !== color) return false
  }
  if (ep !== '-') {
    const pawn = board.get((ep[0] + (turn === 'w' ? '5' : '4')) as Square)
    if (board.get(ep as Square) || pawn?.type !== 'p' || pawn.color !== other) return false
  }
  return true
}

export function ply(fen: string): number {
  const fields = fen.split(' ')
  return (Number(fields[5]) - 1) * 2 + (fields[1] === 'b' ? 1 : 0)
}

function play(board: Chess, { uci, san }: MoveInput): string {
  if (uci === undefined) {
    if (!san || san === '--') throw new Error('指し手がありません')
    return board.move(san, { strict: true }).san
  }
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new Error('不正な UCI')
  const from = uci.slice(0, 2) as Square
  let to = uci.slice(2, 4)
  // Lichess also encodes standard castling as a king move onto its rook.
  if (board.get(from)?.type === 'k' && /^e([18])[ah]\1$/.test(uci))
    to = (to[0] === 'h' ? 'g' : 'c') + to[1]
  const move = board.move({ from, to, promotion: uci[4] })
  if (move.promotion !== uci[4]) throw new Error('不正な昇格')
  return move.san
}

export function replay(start: string, moves: MoveInput[]): Step[] {
  if (!validFen(start)) throw new Error('開始局面を確認できません')
  const board = new Chess(start)
  const steps: Step[] = [{ fen: start }]
  for (const move of moves) {
    const san = play(board, move)
    steps.push({ san, fen: board.fen() })
  }
  return steps
}

export function numbered(start: string, moves: string[]): string {
  const first = ply(start)
  return moves.map((san, i) => {
    const p = first + i
    const n = Math.floor(p / 2) + 1
    return (p % 2 === 0 ? n + '. ' : i === 0 ? n + '... ' : '') + san
  }).join(' ')
}

export function recent(steps: Step[]): string | undefined {
  const tail = steps.slice(-7)
  if (tail.length < 2) return
  return numbered(tail[0].fen, tail.slice(1).map(s => s.san!))
}

export function pgn(steps: Step[], result = '*'): string {
  const start = steps[0].fen
  const headers = ['[Result "' + result + '"]']
  if (start !== DEFAULT_POSITION) headers.push('[SetUp "1"]', '[FEN "' + start + '"]')
  const moves = numbered(start, steps.slice(1).map(step => step.san!))
  return headers.join('\n') + '\n\n' + (moves ? moves + ' ' : '') + result
}
