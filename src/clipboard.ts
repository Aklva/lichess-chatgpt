declare function GM_setClipboard(
  data: string, type: 'text', done: (success?: boolean) => void,
): void | Promise<void>

export function copy(text: string): Promise<boolean> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), 2500)
    const done = (success = true) => {
      clearTimeout(timer)
      resolve(success)
    }
    try {
      const result = GM_setClipboard(text, 'text', done)
      result?.then(() => done(), () => done(false))
    } catch {
      done(false)
    }
  })
}
