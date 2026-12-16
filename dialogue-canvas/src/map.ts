import type { Game } from './game.ts'
import { variable } from './play.ts'

export type Place = { scene: string; card: string; label: string }
type Read = Place & { external?: string }
export type Relation = {
  kind: 'jump' | 'dependency'
  from: string
  to: string
  name: string
  writes: Place[]
  reads: Read[]
}
export function overview(game: Game) {
  const edges: Relation[] = []
  const writes = new Map<string, Place[]>()
  const reads = new Map<string, { name: string; points: Read[] }>()
  const external: Read[] = []
  for (const d of game.dialogs) {
    for (const c of d.graph.cards) {
      if (c.jump) {
        const target = game.dialogs.find((t) => t.id === c.jump)!
        let edge = edges.find((e) => e.from === d.id && e.to === c.jump && e.kind === 'jump')
        if (!edge) {
          edge = {
            kind: 'jump',
            from: d.id,
            to: c.jump,
            name: 'Прямой переход',
            writes: [],
            reads: target.graph.entry
              ? [{ scene: target.id, card: target.graph.entry, label: 'Начало диалога' }]
              : [],
          }
          edges.push(edge)
        }
        edge.writes.push({ scene: d.id, card: c.id, label: 'Переход' })
      }
      for (const a of c.actions) {
        const v = variable(game, a, true)
        if (!v) continue
        if (!writes.has(v.id)) writes.set(v.id, [])
        writes.get(v.id)!.push({ scene: d.id, card: c.id, label: a.label })
      }
    }
    for (const l of d.graph.links) {
      if (!l.condition) continue
      const r = l.condition
      const source = r.params.external
      const point: Read = { scene: d.id, card: l.to, label: r.label }
      if (typeof source === 'string' && source.trim()) {
        point.external = source
        external.push(point)
      }
      const v = variable(game, r)
      if (!v) continue
      if (!reads.has(v.id)) reads.set(v.id, { name: v.name, points: [] })
      reads.get(v.id)!.points.push(point)
    }
  }
  for (const [key, { name, points }] of reads) {
    const origins = writes.get(key) ?? []
    for (const to of new Set(points.map((p) => p.scene))) {
      const sources = origins.filter((p) => p.scene !== to)
      for (const from of new Set(sources.map((p) => p.scene))) {
        edges.push({
          kind: 'dependency',
          name,
          from,
          to,
          writes: sources,
          reads: points.filter((p) => p.scene === to),
        })
      }
    }
  }
  return { edges, external }
}
