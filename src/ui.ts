import { actions, type Context } from './context.ts'
import { labels, type Action } from './prompts.ts'

const css = `
:host {
  display: block; flex: 0 0 100%; min-width: 0; max-width: 100%;
  container-type: inline-size; color-scheme: light dark;
  font: 14px/1.5 system-ui, sans-serif; color: inherit; text-align: left;
}
* { box-sizing: border-box }
section {
  background: var(---c-bg-box, Canvas); border: 1px solid #8886;
  border-radius: 7px; padding: 10px; margin: 10px 0;
}
header { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; margin-bottom: 8px }
strong { font-size: 14px }
small { font-size: 12px; opacity: .8 }
nav, .extra { display: flex; gap: 6px; flex-wrap: wrap }
.extra { display: contents }
button {
  background: transparent; color: inherit; border: 1px solid #8888;
  border-radius: 5px; padding: 6px 9px; min-height: 44px; font: inherit;
  font-weight: 600; flex: 1 0 auto; cursor: pointer;
}
button.primary { color: white; background: #146749; border-color: #146749 }
button:disabled { opacity: .45; cursor: default }
button:enabled:hover { box-shadow: inset 0 0 0 2px #8999 }
button:focus-visible, textarea:focus { outline: 2px solid #3989db; outline-offset: 2px }
.more { display: none }
[role=status]:not(:empty) { margin-top: 8px; overflow-wrap: anywhere; font-size: 13px }
textarea { width: 100%; margin: 8px 0; padding: 6px; resize: vertical; font: 14px/1.5 monospace }
@container (max-width: 485px) {
  .more { display: block }
  .extra { display: none; width: 100% }
  .extra.open { display: flex }
}
`

export function panel(ctx: Context, run: (action: Action) => void) {
  const host = document.createElement('div')
  host.id = 'lichess-chatgpt'
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = css
  const box = document.createElement('section')
  const header = document.createElement('header')
  const title = document.createElement('strong')
  title.textContent = 'ChatGPT に相談'
  const help = document.createElement('small')
  help.textContent = ctx.mode === 'practice' ? 'ヒントのみ・レートなしを推奨' : '質問文をコピー'
  header.append(title, help)
  const nav = document.createElement('nav')
  const status = document.createElement('div')
  status.setAttribute('role', 'status')
  const manual = document.createElement('div')
  box.append(header, nav, status, manual)
  root.append(style, box)

  function button(label: string, click: () => void) {
    const el = document.createElement('button')
    el.type = 'button'
    el.textContent = label
    el.onclick = click
    return el
  }
  const extra = document.createElement('div')
  extra.className = 'extra'
  for (const action of actions[ctx.mode]) {
    const el = button(labels[action], () => run(action))
    el.disabled = action === 'previous' && !ctx.hasPrevious
    if (!nav.childElementCount) el.className = 'primary'
    if (action === 'ask' || action === 'hint') nav.append(el)
    else extra.append(el)
  }
  if (extra.childElementCount) {
    const more = button('その他', () => {
      more.setAttribute('aria-expanded', String(extra.classList.toggle('open')))
    })
    more.className = 'more'
    more.setAttribute('aria-expanded', 'false')
    nav.append(more, extra)
  }
  if (ctx.mount.matches('main.puzzle')) {
    host.style.gridArea = 'session'
    ctx.mount.append(host)
  } else ctx.mount.prepend(host)

  function notify(message: string, text?: string) {
    status.textContent = message
    manual.replaceChildren()
    if (text) {
      const area = document.createElement('textarea')
      area.readOnly = true
      area.rows = 6
      area.setAttribute('aria-label', '手動コピー用の質問文')
      area.value = text
      manual.append(area, button('全選択', () => {
        area.focus()
        area.select()
        area.setSelectionRange(0, area.value.length)
      }))
    }
  }
  return { host, notify }
}
