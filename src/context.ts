import type { Step } from './chess.ts'
import type { Action, Detail, Snapshot } from './prompts.ts'

export type Mode = 'analysis' | 'study' | 'game' | 'practice' | 'solution' | 'ai'

export type Context = {
  mode: Mode
  mount: Element
  key: string
  hasPrevious: boolean
  fen: () => string
  steps?: () => Step[] | undefined
  snapshot: (action: Detail) => Snapshot
}

const all: Action[] = ['ask', 'hint', 'compare', 'previous', 'pgn']
export const actions: Record<Mode, Action[]> = {
  analysis: all, study: all, game: all,
  practice: ['hint'],
  solution: ['ask', 'compare', 'previous', 'open'],
  ai: ['ask', 'hint', 'open'],
}

export function route(pathname: string) {
  const path = pathname.replace(/^\/[a-z]{2,3}(?=\/training(?:\/|$))/, '')
  if (/^\/analysis(?:\/|$)/.test(path)) return { type: 'analysis' } as const
  if (/^\/training(?:\/|$)/.test(path)) return { type: 'puzzle' } as const
  const study = /^\/study\/(\w{8})(?:\/\w{8})?\/?$/.exec(path)
  if (study) return { type: 'study', id: study[1] } as const
  const game = /^\/(?:game\/)?(\w{8})(?:\w{4}|\/(?:white|black)(?:\/analysis)?)?\/?$/.exec(path)
  if (game) return { type: 'game', id: game[1] } as const
}

export type Route = NonNullable<ReturnType<typeof route>>

export function standard(variant: unknown) {
  return variant === 'standard' || variant === 'fromPosition'
}
