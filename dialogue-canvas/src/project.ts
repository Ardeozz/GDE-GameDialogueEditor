import { z } from 'zod'
import { graphSchema, type Graph, type Rule } from './graph.ts'

const point = z.strictObject({ x: z.number(), y: z.number() })
export const projectSchema = z
  .strictObject({
    version: z.literal(1),
    title: z.string(),
    graph: graphSchema,
    layout: z.strictObject({ positions: z.record(z.string(), point) }),
  })
  .refine(
    (p) =>
      p.graph.cards.length === Object.keys(p.layout.positions).length &&
      p.graph.cards.every((c) => Object.hasOwn(p.layout.positions, c.id)),
  )
export type Project = z.infer<typeof projectSchema>
export type Point = z.infer<typeof point>

export function parse(text: string): Project {
  try {
    return projectSchema.parse(JSON.parse(text.replace(/^\uFEFF/, '')))
  } catch {
    throw Error(
      'Проверьте содержимое файла. Нужен проект Dialogue Canvas в формате JSON версии 1 с корректными связями и позициями.',
    )
  }
}
export function blank(): Project {
  return {
    version: 1,
    title: 'Новый диалог',
    graph: { entry: null, cards: [], links: [] },
    layout: { positions: {} },
  }
}
const flag = (key: string, value: boolean, label: string): Rule => ({
  type: 'flag',
  params: { key, value },
  label,
})
export function demo(): Project {
  const graph: Graph = {
    entry: 'gate',
    cards: [
      {
        id: 'gate',
        kind: 'line',
        speaker: 'Охранник',
        text: 'Стой! Вход в город только после уплаты пошлины. С тебя 500 монет.',
        actions: [],
      },
      {
        id: 'pay',
        kind: 'choice',
        speaker: '',
        text: 'Заплатить пошлину',
        actions: [
          {
            id: 'cost',
            type: 'changeCurrency',
            params: { currency: 'coin', amount: -500 },
            label: '−500 монет',
          },
        ],
      },
      { id: 'lie', kind: 'choice', speaker: '', text: 'Соврать, что уже заплатил', actions: [] },
      { id: 'bargain', kind: 'choice', speaker: '', text: 'Предложить услугу взамен', actions: [] },
      {
        id: 'pass',
        kind: 'line',
        speaker: 'Охранник',
        text: 'Всё сходится. Добро пожаловать в город!',
        actions: [],
      },
      {
        id: 'believed',
        kind: 'line',
        speaker: 'Охранник',
        text: 'А, припоминаю тебя. Проходи.',
        actions: [],
      },
      {
        id: 'caught',
        kind: 'line',
        speaker: 'Охранник',
        text: 'Не морочь мне голову. Покажи квитанцию!',
        actions: [],
      },
      {
        id: 'deal',
        kind: 'line',
        speaker: 'Охранник',
        text: 'Ладно. Доставишь это письмо капитану, и мы в расчёте.',
        actions: [],
      },
    ],
    links: [
      { id: 'a', from: 'gate', to: 'pay' },
      { id: 'b', from: 'gate', to: 'lie' },
      {
        id: 'c',
        from: 'gate',
        to: 'bargain',
        condition: flag('knowsCaptain', true, 'Если знаком с капитаном'),
      },
      { id: 'd', from: 'pay', to: 'pass' },
      { id: 'e', from: 'lie', to: 'believed', condition: flag('believes', true, 'Если поверил') },
      { id: 'f', from: 'lie', to: 'caught', condition: flag('believes', false, 'Если не поверил') },
      { id: 'g', from: 'bargain', to: 'deal' },
    ],
  }
  return {
    version: 1,
    title: 'У городских ворот',
    graph,
    layout: {
      positions: {
        gate: { x: 0, y: 195 },
        pay: { x: 365, y: 20 },
        lie: { x: 365, y: 231 },
        bargain: { x: 365, y: 424 },
        pass: { x: 920, y: 0 },
        believed: { x: 920, y: 141 },
        caught: { x: 920, y: 286 },
        deal: { x: 920, y: 427 },
      },
    },
  }
}
