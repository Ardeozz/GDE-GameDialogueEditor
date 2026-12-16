import { z } from 'zod'
import { graphSchema, id, uid, type Card, type Rule } from './graph.ts'
import { projectSchema, demo, blank, type Project } from './project.ts'

const named = z.strictObject({ id, name: z.string() })
const template = named.extend({ pattern: z.string() })
const scene = z.strictObject({
  id,
  title: z.string(),
  graph: graphSchema,
  layout: projectSchema.shape.layout,
})
const unique = (items: { id: string }[]) => new Set(items.map((x) => x.id)).size === items.length
export const gameSchema = z
  .strictObject({
    version: z.literal(2),
    id,
    title: z.string(),
    dialogs: z.array(scene).min(1),
    characters: z.array(named),
    terms: z.array(named.extend({ definition: z.string() })),
    templates: z.array(template),
    recent: z.array(id),
  })
  .refine((g) => {
    if (![g.dialogs, g.characters, g.templates, g.terms].every(unique)) return false

    return g.dialogs.every(
      (d) =>
        d.graph.cards.length === Object.keys(d.layout.positions).length &&
        d.graph.cards.every(
          (c) =>
            Object.hasOwn(d.layout.positions, c.id) &&
            (!c.speakerId || g.characters.some((a) => a.id === c.speakerId)) &&
            (!c.jump || g.dialogs.some((a) => a.id === c.jump)) &&
            c.terms?.every(
              (m) => g.terms.some((t) => t.id === m.termId) && m.end > m.start && m.end <= c.text.length,
            ) !== false,
        ),
    )
  })
export type Game = z.infer<typeof gameSchema>
export type Scene = z.infer<typeof scene>
export type Template = z.infer<typeof template>
export type EditGame = (fn: (game: Game) => Game, group?: string) => void
export type Navigate = (scene: string, card?: string) => void
export type Mark = NonNullable<Card['terms']>[number]
export function speaker(g: Game, c: Card) {
  return g.characters.find((a) => a.id === c.speakerId)?.name ?? c.speaker
}

export function updateText(c: Card, text: string) {
  if (!c.terms?.length) return { text }
  const old = c.text,
    delta = text.length - old.length
  let a = 0,
    b = old.length
  while (a < Math.min(old.length, text.length) && old[a] === text[a]) a++
  while (b > a && b + delta > a && old[b - 1] === text[b + delta - 1]) b--
  return {
    text,
    terms: c.terms.flatMap((m) =>
      m.end <= a ? [m] : m.start >= b ? [{ ...m, start: m.start + delta, end: m.end + delta }] : [],
    ),
  }
}
export function newScene(title: string): Scene {
  const { graph, layout } = blank()
  return { id: uid(), title, graph, layout }
}
export function replaceScene(g: Game, key: string, fn: (s: Scene) => Scene): Game {
  const old = g.dialogs.find((d) => d.id === key)
  if (!old) return g
  const next = fn(old)
  return old === next ? g : { ...g, dialogs: g.dialogs.map((d) => (d === old ? next : d)) }
}
export function migrate(p: Project): Game {
  const characters: Game['characters'] = []
  const cards = p.graph.cards.map((c) => {
    if (c.kind !== 'line' || !c.speaker) return c
    let actor = characters.find((a) => a.name === c.speaker)
    if (!actor) {
      actor = { id: uid(), name: c.speaker }
      characters.push(actor)
    }
    return { ...c, speaker: '', speakerId: actor.id }
  })
  return {
    version: 2,
    id: uid(),
    title: p.title,
    dialogs: [{ id: uid(), title: p.title, graph: { ...p.graph, cards }, layout: p.layout }],
    characters,
    terms: [],
    recent: [],
    templates: [
      { id: 'used', name: 'Мнемон применён', pattern: 'Если применён «{ключ}»' },
      { id: 'owned', name: 'Мнемон получен', pattern: 'Если получен «{ключ}»' },
      { id: 'fact', name: 'Факт установлен', pattern: 'Если {ключ}' },
    ],
  }
}
export function newGame() {
  return { ...migrate(blank()), title: 'Новая игра' }
}
export function readGame(text: string) {
  try {
    const raw = JSON.parse(text.replace(/^\uFEFF/, ''))
    const legacy = raw.version === 1
    const game = gameSchema.parse(legacy ? migrate(projectSchema.parse(raw)) : raw)
    return { game, legacy }
  } catch {
    throw Error('Не удалось прочитать проект. Проверьте версию (1 или 2), ссылки и координаты карточек.')
  }
}
export function instance(t: Template, key: string, action = false, value = true, external = ''): Rule {
  key = key.trim()
  const label = action ? t.name + ' · ' + key : t.pattern.replaceAll('{ключ}', () => key)
  return {
    type: 'state',
    params: { templateId: t.id, key, value, ...(external.trim() ? { external: external.trim() } : {}) },
    label: value ? label : (action ? 'Сбросить · ' : 'Отрицание · ') + label,
  }
}
export function demoGame(): Game {
  const g = migrate(demo())
  g.title = 'Пограничье'
  const gate = g.dialogs[0]
  gate.id = 'gates'
  const [used, owned] = g.templates
  const father = 'Поиски отца'
  const next = newScene('У капитана')
  next.id = 'captain'
  g.dialogs.push(next)
  g.characters.push({ id: 'captain', name: 'Капитан' })
  g.terms.push({
    id: 'toll',
    name: 'Пошлина',
    definition: 'Сбор за вход в город. Стража принимает монеты или поручительство капитана.',
  })
  const first = gate.graph.cards[0],
    start = first.text.indexOf('пошлины')
  first.terms = [{ termId: 'toll', start, end: start + 7 }]
  const deal = gate.graph.cards.find((c) => c.id === 'deal')!
  gate.layout.positions.deal.y = 510
  gate.layout.positions.bargain.y = 507
  deal.jump = next.id
  deal.actions.push({ id: 'use', ...instance(used, father, true) })
  gate.graph.cards
    .find((c) => c.id === 'pass')!
    .actions.push({ id: 'use2', ...instance(used, father, true) })
  next.graph = {
    entry: 'ask',
    cards: [
      {
        id: 'ask',
        kind: 'line',
        speaker: '',
        speakerId: 'captain',
        text: 'Зачем ты пришёл?',
        actions: [],
      },
      ...['Рассказать об отце', 'Показать мнемон', 'Спросить о башне', 'Попрощаться'].map((text, i) => ({
        id: 'reply' + i,
        kind: 'choice' as const,
        speaker: '',
        text,
        actions: [],
      })),
      {
        id: 'answer',
        kind: 'line',
        speaker: '',
        speakerId: 'captain',
        text: 'Я служил с твоим отцом. Поговорим.',
        actions: [],
      },
    ],
    links: [
      { id: 'one', from: 'ask', to: 'reply0', condition: instance(used, father) },
      {
        id: 'two',
        from: 'ask',
        to: 'reply1',
        condition: instance(owned, father, false, true, 'Предмет · медальон'),
      },
      { id: 'three', from: 'ask', to: 'reply2', condition: instance(used, 'Старая башня') },
      { id: 'four', from: 'ask', to: 'reply3' },
      { id: 'five', from: 'reply0', to: 'answer' },
    ],
  }
  next.layout.positions = {
    ask: { x: 0, y: 182 },
    reply0: { x: 395, y: 0 },
    reply1: { x: 395, y: 156 },
    reply2: { x: 395, y: 305 },
    reply3: { x: 395, y: 462 },
    answer: { x: 820, y: 0 },
  }
  return g
}
