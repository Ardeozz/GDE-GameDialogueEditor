import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addCard,
  connect,
  editCard,
  graphSchema,
  insertChoice,
  makeCard,
  remove,
  setCondition,
} from '../src/graph.ts'
import { blank, demo, parse } from '../src/project.ts'
import { vacant } from '../src/placement.ts'

test('Граф читается независимо от расположения и интерфейса', () => {
  const { graph } = demo()
  assert.deepEqual(graphSchema.parse(graph), graph)
  assert.equal(graph.links.filter((l) => l.from === graph.entry).length, 3)
  assert.equal(graph.cards.find((c) => c.id === 'pay')!.actions[0].params.amount, -500)
  assert.deepEqual(parse(JSON.stringify(blank())), blank())
})

test('Условие остаётся перед вставленным ответом, вторая связь без условия', () => {
  const { graph } = demo()
  const old = graph.links.find((l) => l.id === 'e')!
  const answer = makeCard('choice')
  const next = insertChoice(graph, old.id, answer)
  assert.deepEqual(
    next.links.find((l) => l.id === old.id),
    { ...old, to: answer.id },
  )
  const after = next.links.find((l) => l.from === answer.id)!
  assert.equal(after.to, old.to)
  assert.equal(after.condition, undefined)
  assert.equal(next.links.length, graph.links.length + 1)
  assert.equal(graph.links.find((l) => l.id === 'e')!.to, 'believed')
  assert.ok(graphSchema.safeParse(next).success)
})

test('Правки подписей не меняют типы и параметры', () => {
  const { graph } = demo()
  const original = graph.links.find((l) => l.id === 'f')!.condition!
  const edited = setCondition(graph, 'f', 'Если заметил обман')
  assert.deepEqual(edited.links.find((l) => l.id === 'f')!.condition, {
    ...original,
    label: 'Если заметил обман',
  })
  assert.equal(setCondition(edited, 'f').links.find((l) => l.id === 'f')!.condition, undefined)
})

test('Четвёртая ветка, произвольные данные и координаты переживают запись JSON', () => {
  const p = demo()
  const answer = makeCard('choice')
  const next = addCard(p.graph, answer, 'gate')
  assert.equal(connect(next, 'gate', answer.id), next)
  assert.equal(connect(next, answer.id, 'missing'), next)
  p.graph = editCard(next, answer.id, {
    text: 'Уйти',
    actions: [
      {
        id: 'leave',
        label: 'Ушёл',
        type: 'story.leave',
        params: { values: [true, 42, { town: 'город' }] },
      },
    ],
  })
  p.layout.positions[answer.id] = { x: -291.25, y: 910 }
  assert.deepEqual(parse(JSON.stringify(p)), p)
  assert.deepEqual(remove(p.graph, answer.id), demo().graph)
})

test('Нельзя открыть неизвестную версию, повтор ID, пропуск позиции или оборванную связь', () => {
  for (const corrupt of [
    (p) => (p.version = 2),
    (p) => p.graph.cards.push(p.graph.cards[0]),
    (p) => delete p.layout.positions.gate,
    (p) => (p.graph.links[0].to = 'missing'),
    (p) => (p.graph.entry = null),
  ]) {
    const p = demo()
    corrupt(p)
    assert.throws(() => parse(JSON.stringify(p)))
  }
  assert.throws(() => parse('не JSON'))
})

test('Подбор места не сдвигает карточки и помещает ответ в зазор демосцены', () => {
  const p = demo()
  const pos = vacant(p, { x: 642.5, y: 176 }, () => 110, 240, 104)
  assert.ok(pos.x > p.layout.positions.lie.x + 240 && pos.x + 240 < p.layout.positions.believed.x)
  assert.deepEqual(p, demo())
})
