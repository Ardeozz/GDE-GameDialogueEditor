import type { Game, Scene } from './game.ts'
import type { Rule, Link } from './graph.ts'

export type Values = Record<string, boolean | number>
export type Variable = { id: string; name: string; numeric: boolean }
export function variable(game: Game, r: Rule, write = false): Variable | undefined {
  const { templateId, key, currency, amount, value } = r.params
  if (r.type === 'state' && typeof key === 'string' && typeof value === 'boolean') {
    const t = game.templates.find((t) => t.id === templateId)
    if (t)
      return { id: JSON.stringify(['state', t.id, key]), name: t.name + ' · ' + key, numeric: false }
  }
  if (r.type === 'flag' && typeof key === 'string' && typeof value === 'boolean')
    return { id: JSON.stringify(['flag', key]), name: key, numeric: false }
  if (
    r.type === (write ? 'changeCurrency' : 'minimumBalance') &&
    typeof currency === 'string' &&
    typeof amount === 'number'
  )
    return { id: JSON.stringify(['money', currency]), name: 'Баланс · ' + currency, numeric: true }
}
export const manualId = (scene: Scene, link: Link) => JSON.stringify(['manual', scene.id, link.id])
export function passes(game: Game, d: Scene, l: Link, state: Values) {
  const r = l.condition
  if (!r) return true
  const v = variable(game, r)
  if (!v) return state[manualId(d, l)] === true
  return v.numeric
    ? Number(state[v.id] ?? 0) >= Number(r.params.amount)
    : (state[v.id] ?? false) === r.params.value
}
export function options(game: Game, d: Scene, card: string, state: Values) {
  return d.graph.links
    .filter((l) => l.from === card)
    .map((link) => ({
      link,
      target: d.graph.cards.find((c) => c.id === link.to)!,
      visible: passes(game, d, link, state),
    }))
}
export function controls(game: Game, d: Scene) {
  const variables = new Map<string, Variable>()
  const manual: Link[] = []
  for (const l of d.graph.links)
    if (l.condition) {
      const v = variable(game, l.condition)
      if (v) variables.set(v.id, v)
      else manual.push(l)
    }
  for (const c of d.graph.cards)
    for (const a of c.actions) {
      const v = variable(game, a, true)
      if (v) variables.set(v.id, v)
    }
  return { variables: [...variables.values()], manual }
}
export function enter(game: Game, scene: Scene, id: string | null, before: Values) {
  const card = scene.graph.cards.find((c) => c.id === id)
  const state = { ...before }
  for (const a of card?.actions ?? []) {
    const v = variable(game, a, true)
    if (v)
      state[v.id] = v.numeric
        ? Number(state[v.id] ?? 0) + Number(a.params.amount)
        : Boolean(a.params.value)
  }
  return { scene, card, state }
}
// One click consumes at most one answer and the next line. Cycles wait for input.
export function choose(game: Game, scene: Scene, id: string, state: Values) {
  const step = enter(game, scene, id, state)
  if (step.card?.kind === 'choice' && !step.card.jump) {
    const out = options(game, scene, id, step.state)
    const next = out.find((o) => o.visible)
    if (next?.target.kind === 'line' && !out.some((o) => o.target.kind === 'choice' && o.visible)) {
      return { ...enter(game, scene, next.target.id, step.state), answer: step.card }
    }
  }
  return { ...step, answer: undefined }
}
