import { analysisContext, type Analysis } from './adapters/analysis.ts'
import { puzzleContext } from './adapters/puzzle.ts'
import { roundContext, watchRound } from './adapters/round.ts'
import { pgn, validFen, type Step } from './chess.ts'
import { copy } from './clipboard.ts'
import { actions, route, type Context } from './context.ts'
import { buildHint, buildPrompt, type Action } from './prompts.ts'
import { panel } from './ui.ts'

declare const unsafeWindow: Window & { site?: { analysis?: Analysis } }

// Optional Ctrl+Alt+Shift shortcuts. Example: { KeyQ: 'ask', KeyH: 'hint' }
const shortcuts: Record<string, Action> = {}

function analysisUrl(steps: Step[]) {
  const base = 'https://lichess.org/analysis/'
  if (steps.length === 1) return base + steps[0].fen.replaceAll(' ', '_')

  // Lichess reads both "+" and "_" as spaces and takes only the first 5000 characters.
  const record = pgn(steps).replaceAll('+', '').replaceAll(' ', '_')
  const path = encodeURIComponent(record).replaceAll('%2F', '/')
  if (path.length <= 5000) return base + 'pgn/' + path + '#last'
}

function start() {
  const initial = route(location.pathname)
  if (!initial) return
  const getRound = initial.type === 'game' ? watchRound(initial.id) : undefined
  let view: ReturnType<typeof panel> | undefined
  let selection = ''
  let generation = 0
  let writing = false

  function read(): Context | undefined {
    try {
      const url = route(location.pathname)
      const main = document.querySelector('main')
      if (!url || !main) return
      if (main.matches('.analyse')) return analysisContext(main, url, unsafeWindow.site?.analysis)
      if (main.matches('.puzzle') && url.type === 'puzzle') return puzzleContext(main)
      if (main.matches('.round') && url.type === 'game') return roundContext(main, url.id, getRound?.())
    } catch {
      // Unavailable page internals must never enable an action.
    }
  }

  function refresh() {
    const ctx = read()
    const key = ctx ? ctx.mode + ctx.key + ctx.hasPrevious : ''
    if (selection !== key || view?.host.parentElement !== ctx?.mount) {
      generation++
      selection = key
      view?.host.remove()
      view = ctx && panel(ctx, run)
    }
    return ctx
  }

  async function run(action: Action) {
    const before = generation
    const ctx = refresh()
    if (!ctx || !view || writing || !actions[ctx.mode].includes(action)) return
    if (before !== generation) {
      view.notify('局面が変わりました。もう一度操作してください。')
      return
    }
    if (action === 'previous' && !ctx.hasPrevious) return
    let fen: string
    let snap
    try {
      if (action === 'open') {
        const steps = ctx.steps?.()
        if (!steps?.length) throw new Error()
        const url = analysisUrl(steps)
        if (url) window.open(url, '_blank', 'noopener,noreferrer')
        else view.notify('棋譜が長すぎるため、解析盤の URL に収まりません。')
        return
      }
      if (action === 'hint') fen = ctx.fen()
      else {
        snap = ctx.snapshot(action)
        fen = snap.current.fen
      }
      if (!validFen(fen)) throw new Error()
    } catch {
      view.notify(ctx.mode === 'ai'
        ? '現在の FEN を確認できません。着手を確定し、棋譜を表示して最新の手に戻ってください。'
        : 'FEN または手順を確認できません。局面の読み込み後に再操作してください。')
      return
    }
    let content
    try {
      content = action === 'hint' ? { text: buildHint(fen), summary: 'ヒント' } : buildPrompt(action, snap!)
    } catch (error) {
      view.notify((error as Error).message)
      return
    }

    writing = true
    view.notify('コピー中…')
    const success = await copy(content.text)
    writing = false
    refresh()
    if (generation !== before) {
      view?.notify('局面が変わりました。もう一度コピーしてください。')
      return
    }
    if (success) view.notify('コピーしました・' + content.summary)
    else view.notify('コピーを確認できません。全選択して手動でコピーしてください。', content.text)
  }

  function keydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === 229 ||
        !e.ctrlKey || !e.altKey || !e.shiftKey || e.metaKey || e.getModifierState('AltGraph')) return
    if (e.composedPath().some(el => el instanceof HTMLElement &&
        (el.isContentEditable || el.matches('input,textarea,select,[role=textbox]')))) return
    const action = shortcuts[e.code]
    const ctx = action && read()
    if (!ctx || !actions[ctx.mode].includes(action) || (action === 'previous' && !ctx.hasPrevious)) return
    e.preventDefault()
    void run(action)
  }

  function mount() {
    if (!document.querySelector('main.analyse, main.puzzle, main.round')) return
    if (document.querySelector('main.round') && !getRound?.()) return
    const wrap = document.querySelector('#main-wrap') ?? document.body
    let frame = 0
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh() })
    }
    new MutationObserver(schedule).observe(wrap, {
      subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['class', 'p', 'data-ply', 'href', 'disabled'],
    })
    window.addEventListener('popstate', schedule)
    window.addEventListener('pageshow', schedule)
    window.navigation?.addEventListener('currententrychange', schedule)
    if (Object.keys(shortcuts).length) window.addEventListener('keydown', keydown)
    refresh()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true })
  else mount()
}

start()
