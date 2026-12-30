import { DEFAULT_POSITION } from 'chess.js'
import { numbered, recent, replay } from '../chess.ts'
import type { Context } from '../context.ts'
import { normalize } from '../evaluation.ts'
import type { Snapshot } from '../prompts.ts'

// Each Lichess path segment is two characters. Choose ancestors by prefix,
// never by visual order, which interleaves other variations and the solution.
function puzzleSteps(main: Element, path: string) {
  const moves = new Map<string, Element>()
  for (const el of main.querySelectorAll('.puzzle__moves move[p]')) moves.set(el.getAttribute('p')!, el)
  if (path.length % 2 || (!path && (!moves.size || !main.querySelector('[data-act="first"]:disabled'))))
    throw new Error('選択中の手が不明です。')
  const line = []
  for (let i = 2; i <= path.length; i += 2) {
    const el = moves.get(path.slice(0, i))
    const san = Array.from(el?.childNodes ?? []).find(n => n.nodeType === Node.TEXT_NODE)?.textContent?.trim()
    if (!san) throw new Error('手順が不足しています。')
    line.push({ san })
  }
  return replay(DEFAULT_POSITION, line)
}

function displayedEvaluation(main: Element, fen: string) {
  const box = main.querySelector('.ceval-wrap:not(.none) .pv_box')
  if (!box || box.getAttribute('data-fen') !== fen || main.querySelector('.ceval .threat')) return
  const lines = box.querySelectorAll('.pv[data-uci]')
  const pvs = Array.from(lines, pv => {
    const moves = Array.from(pv.querySelectorAll('san[data-board]'), el => el.getAttribute('data-board')!.split('|')[1])
    if (moves[0] !== pv.getAttribute('data-uci')) moves.length = 0
    const score = pv.querySelector('strong') ?? (lines.length === 1 ? main.querySelector('.ceval.enabled pearl') : null)
    const value = score?.textContent?.trim() ?? ''
    const mate = /^#-?\d+$/.test(value) ? Number(value.slice(1)) : undefined
    const cp = /^[+-]?\d+\.\d$/.test(value) ? Math.round(Number(value) * 100) : undefined
    return { moves, cp, mate }
  })
  return normalize(fen, { fen, pvs }, 'パズル画面')
}

export function puzzleContext(main: Element): Context | undefined {
  if (!main.matches('.puzzle-play:not(.puzzle--streak)')) return
  const link = main.querySelector('.puzzle__side__metas .infos.puzzle a')?.getAttribute('href')
  const id = link?.match(/\/training\/(\w{5})$/)?.[1]
  const feedback = main.querySelector('.puzzle__feedback')
  const mount = main.querySelector('.puzzle__session') ?? main
  if (!id || !feedback) return
  const solved = feedback.matches('.after') && !!feedback.querySelector('.complete') &&
    !!main.querySelector('.ceval-wrap:not(.none)')
  if (!solved && !feedback.matches('.play, .good, .fail')) return
  const path = main.querySelector('.puzzle__moves move.active[p]')?.getAttribute('p') ?? ''
  const selectedSteps = () => puzzleSteps(main, path)
  return {
    mode: solved ? 'solution' : 'practice', mount, key: JSON.stringify([id, path]),
    hasPrevious: path.length > 0,
    steps: selectedSteps,
    fen: () => selectedSteps().at(-1)!.fen,
    snapshot: action => {
      const steps = selectedSteps()
      const last = steps.at(-1)!
      const snap: Snapshot = { current: { fen: last.fen, evaluation: displayedEvaluation(main, last.fen) } }
      if (action === 'ask') snap.current.recent = recent(steps)
      const parent = steps.at(-2)
      if (action === 'previous' && parent) {
        snap.previous = { fen: parent.fen }
        snap.played = numbered(parent.fen, [last.san!])
      }
      return snap
    },
  }
}
