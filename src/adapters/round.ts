import { ply, replay, validFen } from '../chess.ts'
import { standard, type Context } from '../context.ts'

type RoundData = {
  game: {
    id: string
    variant: { key: string }
    status: { id: number; name: string }
    source: string
    rated: boolean
    daysPerTurn?: number
  }
  player: { id?: string; spectator?: boolean; color: string; ai?: number }
  opponent: { ai?: number; user?: unknown; color: string }
  correspondence?: unknown
  steps: { fen: string; ply: number }[]
}

export function officialAI(data: RoundData, id: string) {
  const { game, player, opponent, steps } = data
  const variant = game?.variant?.key
  if (game?.id !== id || !standard(variant) || game.rated !== false ||
      game.status?.name !== 'started' || game.status.id !== 20 ||
      game.source !== (variant === 'standard' ? 'ai' : 'position') ||
      data.correspondence || game.daysPerTurn || !player?.id || player.spectator || player.ai ||
      !opponent || opponent.user || !Number.isInteger(opponent.ai) || !opponent.ai ||
      opponent.ai < 1 || opponent.ai > 8 ||
      !['white/black', 'black/white'].includes(player.color + '/' + opponent.color)) return
  const start = steps?.[0]
  if (!validFen(start?.fen) || start.ply !== ply(start.fen)) return
  return { id, variant, start: start.fen }
}

type Round = NonNullable<ReturnType<typeof officialAI>> & { main: Element }

// loadEsmPage consumes and removes the JSON script before the board mounts.
// Keep only the verified public game ID, variant and initial position.
export function watchRound(id: string) {
  let round: Round | undefined
  function inspect(script: Element) {
    const main = document.querySelector('main.round')
    if (round || !main || !script.matches('script[type="application/json"][id]')) return
    try {
      const data = JSON.parse(script.textContent ?? '').data
      const match = data && officialAI(data, id)
      if (match) round = { ...match, main }
    } catch {
      // Unrelated or incomplete initialization data grants no access.
    }
  }
  const observer = new MutationObserver(records => {
    for (const r of records) {
      for (const node of r.addedNodes) if (node instanceof HTMLScriptElement) inspect(node)
      for (const node of r.removedNodes) if (node instanceof HTMLScriptElement) inspect(node)
    }
  })
  observer.observe(document, { childList: true, subtree: true })
  const finish = () => {
    document.querySelectorAll('script[type="application/json"][id]').forEach(inspect)
    observer.disconnect()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', finish, { once: true })
  else finish()
  return () => round
}

function currentSteps(app: Element, start: string) {
  // A pending move or browsing an earlier ply is not a confirmed live position.
  const controls = app.querySelectorAll('maxn button[data-ply]')
  const moves = Array.from(app.querySelectorAll('dv2x aux8')).filter(el => el.textContent !== '…')
  const first = ply(start)
  if (controls.length !== 4 || !controls[2].hasAttribute('disabled') || !controls[3].hasAttribute('disabled') ||
      app.querySelector('.question, .ddloader, .result-wrap')) return
  if (!moves.length) {
    if (controls[1].hasAttribute('disabled') && (app.querySelector('dv2x:empty') || app.querySelector('r7lv .message')))
      return [{ fen: start }]
    return
  }
  if (!moves.at(-1)!.classList.contains('bfCf') ||
      controls[1].getAttribute('data-ply') !== String(first + moves.length - 1)) return
  return replay(start, moves.map(el => ({ san: el.textContent!.trim() })))
}

export function roundContext(main: Element, id: string, round?: Round): Context | undefined {
  if (!round || round.id !== id || main !== round.main) return
  const app = main.querySelector('.round__app.variant-' + round.variant)
  const mount = main.querySelector('.round__underboard')
  if (!app || !mount || !app.querySelector('.rcontrols') || app.querySelector('.result-wrap')) return
  const moves = app.querySelector('dv2x')?.textContent
  const controls = Array.from(app.querySelectorAll('maxn button[data-ply]'), el => el.getAttribute('data-ply'))
  const steps = () => currentSteps(app, round.start)
  const fen = () => steps()?.at(-1)?.fen ?? ''
  return {
    mode: 'ai', mount, hasPrevious: false,
    key: JSON.stringify([id, moves, controls, !!app.querySelector('.question')]),
    steps, fen, snapshot: () => ({ current: { fen: fen() } }),
  }
}
