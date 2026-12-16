import { z } from 'zod'

export const id = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/)
  .refine((key) => !Object.prototype.hasOwnProperty.call(Object.prototype, key))
const rule = z.strictObject({
  type: z.string().min(1),
  params: z.record(z.string(), z.json()),
  label: z.string(),
})
const action = rule.extend({ id })
const card = z.strictObject({
  id,
  kind: z.enum(['line', 'choice']),
  speaker: z.string(),
  speakerId: id.optional(),
  jump: id.optional(),
  terms: z
    .array(
      z.strictObject({
        termId: id,
        start: z.number().int().nonnegative(),
        end: z.number().int().positive(),
      }),
    )
    .optional(),
  text: z.string(),
  actions: z.array(action),
})
const link = z.strictObject({ id, from: id, to: id, condition: rule.optional() })
export const graphSchema = z
  .strictObject({
    entry: id.nullable(),
    cards: z.array(card),
    links: z.array(link),
  })
  .refine((g) => {
    const keys = new Set(g.cards.map((c) => c.id))
    const ids = [
      ...g.cards.flatMap((c) => [c.id, ...c.actions.map((a) => a.id)]),
      ...g.links.map((l) => l.id),
    ]
    return (
      ids.length === new Set(ids).size &&
      (g.entry === null ? keys.size === 0 : keys.has(g.entry)) &&
      g.links.every((l) => keys.has(l.from) && keys.has(l.to) && l.from !== l.to) &&
      new Set(g.links.map((l) => l.from + ':' + l.to)).size === g.links.length
    )
  })

export type Graph = z.infer<typeof graphSchema>
export type Card = z.infer<typeof card>
export type Link = z.infer<typeof link>
export type Rule = z.infer<typeof rule>
export const uid = () => crypto.randomUUID()
export function makeCard(kind: Card['kind'], id: string = uid()): Card {
  return { id, kind, speaker: '', text: '', actions: [] }
}
export function editCard(g: Graph, id: string, patch: Partial<Omit<Card, 'id' | 'kind'>>): Graph {
  return { ...g, cards: g.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)) }
}
export function connect(g: Graph, from: string, to: string): Graph {
  if (
    from === to ||
    ![from, to].every((key) => g.cards.some((c) => c.id === key)) ||
    g.links.some((l) => l.from === from && l.to === to)
  )
    return g
  return { ...g, links: [...g.links, { id: uid(), from, to }] }
}
export function addCard(g: Graph, c: Card, from?: string): Graph {
  const graph = { ...g, entry: g.entry ?? c.id, cards: [...g.cards, c] }
  return from ? connect(graph, from, c.id) : graph
}
export function insertChoice(g: Graph, edge: string, choice: Card): Graph {
  const old = g.links.find((l) => l.id === edge)
  if (!old || choice.kind !== 'choice') return g
  return {
    ...addCard(g, choice),
    links: g.links.flatMap((l) =>
      l === old
        ? [
            { ...old, to: choice.id },
            { id: uid(), from: choice.id, to: old.to },
          ]
        : [l],
    ),
  }
}
export function setCondition(g: Graph, edge: string, label?: string): Graph {
  return {
    ...g,
    links: g.links.map((l) =>
      l.id !== edge
        ? l
        : {
            ...l,
            condition:
              label === undefined
                ? undefined
                : { ...(l.condition ?? { type: 'note', params: {} }), label },
          },
    ),
  }
}
export function remove(g: Graph, key: string): Graph {
  const cards = g.cards.filter((c) => c.id !== key)
  return {
    ...g,
    cards,
    entry: g.entry === key ? (cards[0]?.id ?? null) : g.entry,
    links: g.links.filter((l) => ![l.id, l.from, l.to].includes(key)),
  }
}
