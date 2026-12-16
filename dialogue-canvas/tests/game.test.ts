import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/project.ts'
import { demoGame, readGame, speaker, instance, updateText } from '../src/game.ts'
import { choose, controls, enter, manualId, options, variable } from '../src/play.ts'
import { overview } from '../src/map.ts'

test('v1 → одна сцена, общие говорящие и прежние ID без изменений исходника', () => {
  const file = demo(),
    snapshot = JSON.stringify(file)
  const { legacy, game } = readGame(snapshot)
  assert.ok(legacy)
  assert.equal(game.dialogs.length, 1)
  const d = game.dialogs[0]
  assert.deepEqual(d.layout, file.layout)
  assert.deepEqual(d.graph.links, file.graph.links)
  assert.deepEqual(
    d.graph.cards.map(({ speakerId, ...c }) => ({ ...c, speaker: speaker(game, { ...c, speakerId }) })),
    file.graph.cards,
  )
  game.characters[0].name = 'Страж'
  assert.ok(d.graph.cards.filter((c) => c.kind === 'line').every((c) => speaker(game, c) === 'Страж'))
  assert.equal(snapshot, JSON.stringify(file))
})
test('v2 сохраняет всё, повреждённая ссылка не принимается', () => {
  const g = demoGame()
  const restored = readGame(JSON.stringify(g))
  assert.deepEqual(restored, { legacy: false, game: g })
  g.dialogs[0].graph.cards[0].speakerId = 'unknown'
  assert.throws(() => readGame(JSON.stringify(g)))
})
test('Термин привязан к конкретному фрагменту и смещается после правки перед ним', () => {
  const c = demoGame().dialogs[0].graph.cards[0]
  const moved = updateText(c, 'Эй! ' + c.text)
  assert.equal(moved.text.slice(moved.terms![0].start, moved.terms![0].end), 'пошлины')
  assert.equal(updateText(c, c.text.replace('пошлины', 'налога')).terms?.length, 0)
})
test('Разные параметры и получение/применение дают разные ответы в исходном порядке', () => {
  const g = demoGame(),
    d = g.dialogs[1],
    before = JSON.stringify(g)
  const vars = controls(g, d).variables
  const available = (values = {}) =>
    options(g, d, 'ask', values)
      .filter((o) => o.visible)
      .map((o) => o.target.id)
  assert.deepEqual(available(), ['reply3'])
  for (let i = 0; i < 3; i++)
    assert.deepEqual(available({ [vars[i].id]: true }), ['reply' + i, 'reply3'])
  const step = enter(g, g.dialogs[0], 'deal', {})
  assert.deepEqual(available(step.state), ['reply0', 'reply3'])
  assert.equal(choose(g, d, 'reply0', step.state).card?.id, 'answer')
  assert.equal(JSON.stringify(g), before)
})
test('Непроверяемые текстовые условия требуют ручного результата, баланс меняется один раз', () => {
  const g = demoGame(),
    d = g.dialogs[0],
    link = d.graph.links[0]
  link.condition = { type: 'note', params: {}, label: 'Если применён «Поиски отца»' }
  assert.equal(options(g, d, 'gate', {})[0].visible, false)
  const key = variable(g, d.graph.cards[1].actions[0], true)!.id
  const initial = { [key]: 600, [manualId(d, link)]: true }
  assert.ok(options(g, d, 'gate', initial)[0].visible)
  assert.equal(choose(g, d, 'pay', initial).state[key], 100)
  assert.equal(initial[key], 600)
})
test('Карта показывает два источника, один точный параметр, внешний источник и переход', () => {
  const g = demoGame()
  const { edges, external } = overview(g)
  assert.deepEqual(
    edges.map((e) => e.kind),
    ['jump', 'dependency'],
  )
  assert.deepEqual(edges[1].writes.map((p) => p.card).sort(), ['deal', 'pass'])
  assert.deepEqual(
    edges[1].reads.map((p) => p.card),
    ['reply0'],
  )
  assert.equal(external[0].external, 'Предмет · медальон')
  g.dialogs[1].graph.links[0].condition = instance(g.templates[0], 'Другая история')
  assert.equal(overview(g).edges.length, 1)
  assert.equal(g.dialogs[1].graph.links[2].condition?.params.key, 'Старая башня')
})
