import { useState, type ReactNode } from 'react'
import { X, Plus, ChevronRight, BookOpen } from 'lucide-react'
import { variable } from './play'
import { uid, editCard, type Rule } from './graph'
import {
  newScene,
  replaceScene,
  instance,
  type Game,
  type Scene,
  type EditGame,
  type Navigate,
  type Mark,
} from './game'

export type Sheet =
  | { kind: 'project' | 'library' | 'run' | 'map' }
  | { kind: 'check'; link: string }
  | { kind: 'action'; card: string; action?: string }
  | { kind: 'jump'; card: string }
  | { kind: 'term'; card: string; mark?: Mark }
export type Scope = {
  game: Game
  scene: Scene
  edit: EditGame
  go: Navigate
  show: (sheet: Sheet | null) => void
}
export function Panel({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div
      className="scrim sheet-bg"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className={'sheet ' + (wide ? 'wide' : '')} role="dialog" aria-modal aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
function Directory({ game, edit }: Scope) {
  const [tab, set] = useState<'characters' | 'terms' | 'templates'>('characters')
  const items = game[tab]
  function patch(id: string, field: string, value: string) {
    edit(
      (g) => ({ ...g, [tab]: g[tab].map((it) => (it.id === id ? { ...it, [field]: value } : it)) }),
      id + field,
    )
  }
  return (
    <>
      <div className="tabs">
        {(['characters', 'terms', 'templates'] as const).map((t, i) => (
          <button key={t} className={t === tab ? 'chosen' : ''} onClick={() => set(t)}>
            {['Персонажи', 'Термины', 'Проверки'][i]}
          </button>
        ))}
      </div>
      {tab === 'templates' && (
        <small>
          В подписи используйте {'{ключ}'} для подстановки параметра. Изменения шаблона применяются при
          следующем выборе.
        </small>
      )}
      <div className="stack">
        {items.map((item, i) => (
          <div className="entry" key={item.id}>
            <input
              aria-label={'Название ' + (i + 1)}
              placeholder="Название"
              value={item.name}
              onChange={(e) => patch(item.id, 'name', e.target.value)}
            />
            {'definition' in item && (
              <textarea
                rows={2}
                placeholder="Определение"
                value={item.definition}
                onChange={(e) => patch(item.id, 'definition', e.target.value)}
              />
            )}
            {'pattern' in item && (
              <input
                placeholder="Если {ключ}"
                value={item.pattern}
                onChange={(e) => patch(item.id, 'pattern', e.target.value)}
              />
            )}
          </div>
        ))}
      </div>
      <button
        onClick={() => {
          const id = uid()
          edit((g) => ({
            ...g,
            [tab]: [
              ...g[tab],
              {
                id,
                name: '',
                ...(tab === 'terms'
                  ? { definition: '' }
                  : tab === 'templates'
                    ? { pattern: 'Если {ключ}' }
                    : {}),
              },
            ],
          }))
          requestAnimationFrame(() =>
            document.querySelector<HTMLInputElement>('.stack .entry:last-child input')?.focus(),
          )
        }}
      >
        <Plus />
        Добавить
      </button>
    </>
  )
}
export function Library({ scope, sheet }: { scope: Scope; sheet: Sheet }) {
  const { game, scene, edit, show, go } = scope
  const close = () => show(null)
  const [name, setName] = useState('')
  const [definition, setDefinition] = useState('')
  const [termId, setTerm] = useState('')
  const patch = (fn: (d: Scene) => Scene, group?: string) =>
    edit((g) => replaceScene(g, scene.id, fn), group)
  if (sheet.kind === 'project')
    return (
      <Panel title="Проект" close={close}>
        <label>
          Название игры
          <input
            value={game.title}
            onChange={(e) => {
              const title = e.target.value
              edit((g) => ({ ...g, title }), 'gameTitle')
            }}
          />
        </label>
        <label>
          Текущий диалог
          <input
            value={scene.title}
            onChange={(e) => {
              const title = e.target.value
              patch((d) => ({ ...d, title }), scene.id + 'title')
            }}
          />
        </label>
        <div className="stack">
          {game.dialogs.map((d) => (
            <button key={d.id} className={d.id === scene.id ? 'chosen' : ''} onClick={() => go(d.id)}>
              {d.title || 'Без названия'} <ChevronRight />
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const d = newScene(name.trim() || 'Диалог ' + (game.dialogs.length + 1))
            edit((g) => ({ ...g, dialogs: [...g.dialogs, d] }))
            go(d.id)
          }}
        >
          <input
            placeholder="Название нового диалога"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="primary">
            <Plus />
            Создать
          </button>
        </form>
        <button onClick={() => show({ kind: 'library' })}>
          <BookOpen />
          Справочник проекта
        </button>
      </Panel>
    )
  if (sheet.kind === 'library')
    return (
      <Panel title="Справочник проекта" close={close}>
        <Directory {...scope} />
      </Panel>
    )
  if (sheet.kind === 'jump')
    return (
      <Panel title="Переход в другой диалог" close={close}>
        <small>Переход доступен после этой карточки и ведёт в начало выбранного диалога.</small>
        {game.dialogs
          .filter((d) => d.id !== scene.id)
          .map((d) => (
            <button
              key={d.id}
              onClick={() => {
                patch((s) => ({ ...s, graph: editCard(s.graph, sheet.card, { jump: d.id }) }))
                close()
              }}
            >
              {d.title || 'Без названия'}
            </button>
          ))}
        {game.dialogs.length === 1 && (
          <button onClick={() => show({ kind: 'project' })}>Создать второй диалог</button>
        )}
        <button
          onClick={() => {
            patch((s) => ({ ...s, graph: editCard(s.graph, sheet.card, { jump: undefined }) }))
            close()
          }}
        >
          Без перехода
        </button>
      </Panel>
    )
  if (sheet.kind === 'term') {
    const card = scene.graph.cards.find((c) => c.id === sheet.card)!
    const mark = sheet.mark
    const terms = card.terms ?? []
    return (
      <Panel title="Термины в тексте" close={close}>
        {terms.map((m, i) => {
          const term = game.terms.find((t) => t.id === m.termId)!
          return (
            <div className="entry" key={i}>
              <strong>
                {term.name} · «{card.text.slice(m.start, m.end)}»
              </strong>
              <p>{term.definition || 'Нет определения'}</p>
              <button
                onClick={() =>
                  patch((d) => ({
                    ...d,
                    graph: editCard(d.graph, card.id, { terms: terms.filter((t) => t !== m) }),
                  }))
                }
              >
                Отвязать
              </button>
            </div>
          )
        })}
        {!mark ? (
          <small>Выделите фрагмент текста и нажмите на него правой кнопкой мыши.</small>
        ) : (
          <>
            <label>
              Привязать к «{card.text.slice(mark.start, mark.end)}»
              <select value={termId} onChange={(e) => setTerm(e.target.value)}>
                <option value="">Новый термин</option>
                {game.terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            {!termId && (
              <>
                <input
                  placeholder={card.text.slice(mark.start, mark.end)}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <textarea
                  placeholder="Определение"
                  value={definition}
                  onChange={(e) => setDefinition(e.target.value)}
                />
              </>
            )}
            <button
              className="primary"
              onClick={() => {
                const id = termId || uid()
                edit((g) =>
                  replaceScene(
                    termId
                      ? g
                      : {
                          ...g,
                          terms: [
                            ...g.terms,
                            {
                              id,
                              name: name.trim() || card.text.slice(mark.start, mark.end),
                              definition,
                            },
                          ],
                        },
                    scene.id,
                    (d) => ({
                      ...d,
                      graph: editCard(d.graph, card.id, {
                        terms: [
                          ...terms.filter((t) => t.start !== mark.start || t.end !== mark.end),
                          { ...mark, termId: id },
                        ],
                      }),
                    }),
                  ),
                )
                close()
              }}
            >
              Привязать
            </button>
          </>
        )}
      </Panel>
    )
  }
  if (sheet.kind === 'check' || sheet.kind === 'action')
    return <RuleEditor scope={scope} sheet={sheet} />
  return null
}
function RuleEditor({
  scope,
  sheet,
}: {
  scope: Scope
  sheet: Extract<Sheet, { kind: 'check' | 'action' }>
}) {
  const { game, scene, edit, show } = scope
  const close = () => show(null)
  const action = sheet.kind === 'action'
  const card = action ? scene.graph.cards.find((c) => c.id === sheet.card) : undefined
  const old =
    sheet.kind === 'check'
      ? scene.graph.links.find((l) => l.id === sheet.link)?.condition
      : card?.actions.find((a) => a.id === sheet.action)
  const params = old?.params
  const original =
    old && variable(game, old, action)
      ? old.type === 'state'
        ? 't:' + params?.templateId
        : old.type
      : 'note'
  const [mode, setMode] = useState(original)
  const [label, setLabel] = useState(old?.label ?? '')
  const [key, setKey] = useState(String(params?.key ?? params?.currency ?? ''))
  const [value, setValue] = useState(params?.value !== false)
  const [external, setExternal] = useState(String(params?.external ?? ''))
  const [amount, setAmount] = useState(String(params?.amount ?? 0))
  const tpl = game.templates.find((t) => 't:' + t.id === mode)
  const money = ['changeCurrency', 'minimumBalance'].includes(mode)
  const flag = mode === 'flag'
  const keys = new Set<string>()
  for (const d of game.dialogs)
    for (const r of [
      ...d.graph.cards.flatMap((c) => c.actions),
      ...d.graph.links.map((l) => l.condition),
    ])
      if (r && r.params.templateId === tpl?.id && typeof r.params.key === 'string')
        keys.add(r.params.key)
  const computed: Rule = tpl
    ? instance(tpl, key, action, value, external)
    : money
      ? {
          type: mode,
          params: { currency: key.trim(), amount: Number(amount) },
          label: action ? amount + ' ' + key : 'Если ' + key + ' ≥ ' + amount,
        }
      : flag
        ? {
            type: 'flag',
            params: { key: key.trim(), value, ...(!action && external ? { external } : {}) },
            label: (action ? '' : 'Если ') + (value ? '' : 'не ') + key,
          }
        : { type: 'note', params: {}, label }
  const unchanged =
    old &&
    mode === original &&
    key === String(params?.key ?? params?.currency ?? '') &&
    value === (params?.value !== false) &&
    amount === String(params?.amount ?? 0)
  const rule: Rule =
    mode === 'note' && original === 'note' && old
      ? { ...old, label }
      : unchanged
        ? { ...computed, label: old.label }
        : computed
  const recent = game.recent.map((id) => game.templates.find((t) => t.id === id)).filter((t) => !!t)
  return (
    <Panel title={action ? 'Последствие' : 'Условие'} close={close}>
      {!!recent.length && (
        <div className="recent">
          <small>Недавние</small>
          {recent.map((t) => (
            <button key={t.id} onClick={() => setMode('t:' + t.id)}>
              {t.name}
            </button>
          ))}
        </div>
      )}
      <label>
        {action ? 'Изменить состояние' : 'Заготовка проверки'}
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="note">Только текст</option>
          {game.templates.map((t) => (
            <option key={t.id} value={'t:' + t.id}>
              {t.name || 'Без названия'}
            </option>
          ))}
          <option value="flag">Флаг</option>
          <option value={action ? 'changeCurrency' : 'minimumBalance'}>
            {action ? 'Изменить баланс' : 'Минимальный баланс'}
          </option>
        </select>
      </label>
      {mode === 'note' ? (
        <textarea
          autoFocus
          value={label}
          placeholder={action ? 'Что произойдёт?' : 'Если…'}
          onChange={(e) => setLabel(e.target.value)}
        />
      ) : (
        <>
          <label>
            {money ? 'Валюта' : flag ? 'Имя флага' : 'Параметр'}
            <input
              list="known-keys"
              placeholder="Например, Поиски отца"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
          <datalist id="known-keys">
            {[...keys].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </datalist>
          {money ? (
            <label>
              Количество
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
          ) : (
            <label>
              Значение
              <select value={String(value)} onChange={(e) => setValue(e.target.value === 'true')}>
                <option value="true">Да</option>
                <option value="false">Нет</option>
              </select>
            </label>
          )}
          {!action && (
            <label>
              Внешний источник · необязательно
              <input
                placeholder="Игра или предмет"
                value={external}
                onChange={(e) => setExternal(e.target.value)}
              />
            </label>
          )}
          <strong>{rule.label}</strong>
        </>
      )}
      <button
        className="primary"
        disabled={
          mode !== 'note' && (!key.trim() || (money && (!amount || !Number.isFinite(Number(amount)))))
        }
        onClick={() => {
          const result =
            money && external && !action ? { ...rule, params: { ...rule.params, external } } : rule
          const id = uid()
          edit((g) =>
            replaceScene(
              tpl ? { ...g, recent: [tpl.id, ...g.recent.filter((x) => x !== tpl.id)].slice(0, 3) } : g,
              scene.id,
              (d) => {
                const graph = d.graph
                if (sheet.kind === 'check')
                  return {
                    ...d,
                    graph: {
                      ...graph,
                      links: graph.links.map((l) =>
                        l.id === sheet.link ? { ...l, condition: result } : l,
                      ),
                    },
                  }
                const actions = card!.actions
                return {
                  ...d,
                  graph: editCard(graph, sheet.card, {
                    actions: old
                      ? actions.map((a) => (a.id === sheet.action ? { ...result, id: a.id } : a))
                      : [...actions, { ...result, id }],
                  }),
                }
              },
            ),
          )
          close()
        }}
      >
        Применить
      </button>
    </Panel>
  )
}
