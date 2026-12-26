import { Chess } from 'chess.js'
import { numbered, pgn, recent, replay, validFen, type MoveInput } from '../chess.ts'
import { standard, type Context, type Route } from '../context.ts'
import { evaluation, type RawEval } from '../evaluation.ts'
import type { Detail, Snapshot } from '../prompts.ts'

export type TreeNode = MoveInput & {
  id: string
  fen: string
  ceval?: RawEval
  eval?: RawEval
  children?: TreeNode[]
}

export type Analysis = {
  data: { game: {
    id: string
    variant: { key: string }
    status: { id: number; name: string }
    winner?: string
  } }
  ongoing: boolean
  synthetic: boolean
  path: string
  node: TreeNode
  nodeList: TreeNode[]
  mainline: TreeNode[]
  gamePath?: string
  study?: {
    data: { id: string; chapter: { id: string; gamebook?: boolean; conceal?: number } }
    vm: { loading?: boolean; chapterId: string }
    relay?: unknown
  }
}

const finished = new Map([
  [30, 'mate'], [31, 'resign'], [32, 'stalemate'], [33, 'timeout'], [34, 'draw'],
  [35, 'outoftime'], [36, 'cheat'], [37, 'noStart'], [38, 'unknownFinish'], [39, 'insufficientMaterialClaim'],
])

export function analysisMode(route: Route, ctrl: Analysis) {
  const game = ctrl.data?.game
  if (ctrl.ongoing !== false || !standard(game?.variant?.key)) return
  if (route.type === 'game') {
    if (ctrl.study || ctrl.synthetic !== false || game.id !== route.id) return
    if (game.status?.name && finished.get(game.status.id) === game.status.name) return 'game'
    return
  }
  if (!ctrl.synthetic || game.id !== 'synthetic') return
  if (route.type === 'analysis' && !ctrl.study) return 'analysis'
  const study = ctrl.study
  if (route.type !== 'study' || !study || study.relay || study.vm?.loading || study.data?.id !== route.id) return
  const chapter = study.data.chapter
  if (chapter?.id && chapter.id === study.vm?.chapterId && !chapter.gamebook && chapter.conceal == null)
    return 'study'
}

function checkedSteps(nodes: TreeNode[]) {
  const steps = replay(nodes[0].fen, nodes.slice(1).map(({ uci, san }) => ({ uci, san })))
  for (let i = 1; i < nodes.length; i++) {
    const actual = nodes[i].fen
    if (!validFen(actual) || new Chess(actual).fen() !== steps[i].fen) throw new Error('手順が一致しません。')
    steps[i].fen = actual
  }
  return steps
}

// The current mainline can grow or change when a variation is promoted.
function gameRecord(ctrl: Analysis) {
  const path = ctrl.gamePath
  if (typeof path !== 'string' || path.length % 2) return
  const nodes = [ctrl.nodeList[0]]
  for (let i = 0; i < path.length; i += 2) {
    const next = nodes.at(-1)?.children?.find(n => n.id === path.slice(i, i + 2))
    if (!next) return
    nodes.push(next)
  }
  const game = ctrl.data.game
  const result = game.winner === 'white' ? '1-0' : game.winner === 'black' ? '0-1' :
    ['draw', 'stalemate'].includes(game.status.name) ? '1/2-1/2' : '*'
  return { scope: '終了済み対局の本譜', pgn: pgn(checkedSteps(nodes), result) }
}

export function analysisSnapshot(ctrl: Analysis, mode: Context['mode'], action: Detail): Snapshot {
  const { node, nodeList, path } = ctrl
  const snap: Snapshot = { current: { fen: node.fen } }
  if (action !== 'pgn') snap.current.evaluation = evaluation(node.fen, node)
  if (!Array.isArray(nodeList) || nodeList.at(-1)?.fen !== node.fen ||
      nodeList.slice(1).map(n => n.id).join('') !== path) return snap
  if (action === 'pgn') {
    if (mode === 'game') snap.record = gameRecord(ctrl)
    else {
      const study = mode === 'study'
      const scope = study ? 'Study の現在章の本譜' : '自由解析の選択経路'
      snap.record = { scope, pgn: pgn(checkedSteps(study ? ctrl.mainline : nodeList)) }
    }
    return snap
  }
  if (action === 'previous' && nodeList.length > 1) {
    const parent = nodeList.at(-2)!
    const last = checkedSteps([parent, node])[1]
    snap.played = numbered(parent.fen, [last.san!])
    snap.previous = { fen: parent.fen, evaluation: evaluation(parent.fen, parent) }
  } else if (action === 'ask') {
    try {
      snap.current.recent = recent(checkedSteps(nodeList.slice(-7)))
    } catch {
      // A broken path must not prevent a question about a valid selected FEN.
    }
  }
  return snap
}

export function analysisContext(main: Element, route: Route, ctrl?: Analysis): Context | undefined {
  if (!ctrl) return
  const mode = analysisMode(route, ctrl)
  const mount = main.querySelector('.analyse__underboard')
  if (!mode || !mount || main.matches('.is-relay, .gamebook-play')) return
  const variant = Array.from(main.classList).find(name => name.startsWith('variant-'))
  if (variant && variant !== 'variant-' + ctrl.data.game.variant.key) return
  return {
    mode, mount,
    key: JSON.stringify([ctrl.data.game.id, ctrl.study?.data.chapter.id, ctrl.path, ctrl.node?.fen]),
    hasPrevious: ctrl.nodeList?.length > 1,
    fen: () => ctrl.node?.fen,
    snapshot: action => analysisSnapshot(ctrl, mode, action),
  }
}
