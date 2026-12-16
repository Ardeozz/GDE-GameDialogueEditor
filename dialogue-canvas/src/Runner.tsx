import { useState } from 'react'
import { RotateCcw, CornerDownRight } from 'lucide-react'
import { Panel, type Scope } from './library'
import { speaker } from './game'
import { choose, enter, options, manualId, controls, variable, type Values } from './play'
export function Runner({ game, scene, show }: Scope) {
  const [initial, setInitial] = useState<Values>({})
  const [step, setStep] = useState(() => ({
    ...enter(game, scene, scene.graph.entry, {}),
    answer: undefined as ReturnType<typeof choose>['answer'],
  }))
  const [hidden, setHidden] = useState(false)
  const [started, setStarted] = useState(false)
  const { card, state, scene: d, answer } = step
  const target = game.dialogs.find((t) => t.id === card?.jump)
  const out = card ? options(game, d, card.id, state) : []
  const { variables, manual } = controls(game, d)
  const change = (id: string, v: boolean | number) => {
    if (!started) {
      const next = { ...initial, [id]: v }
      setInitial(next)
      setStep({ ...enter(game, scene, scene.graph.entry, next), answer: undefined })
    } else setStep({ ...step, state: { ...state, [id]: v } })
  }
  const restart = () => {
    setStarted(false)
    setStep({ ...enter(game, scene, scene.graph.entry, initial), answer: undefined })
  }
  const active = out.filter((o) => o.visible)
  const hasChoice = active.some((o) => o.target.kind === 'choice')
  const firstLine = active.find((o) => o.target.kind === 'line')
  return (
    <Panel title={'Запуск диалога · ' + d.title} close={() => show(null)} wide>
      <div className="split">
        <div className="stage">
          <div className="playtop">
            <small>
              {game.title} / {d.title}
            </small>
            <button onClick={restart}>
              <RotateCcw />
              Начать заново
            </button>
          </div>
          {card ? (
            <div className="conversation">
              {answer && <small>Вы · {answer.text}</small>}
              <h3>{card.kind === 'choice' ? 'Вы' : speaker(game, card) || 'Рассказчик'}</h3>
              <p>{card.text || '…'}</p>
              {[...(answer?.actions ?? []), ...card.actions].map((a, i) => (
                <small key={i}>
                  {a.label}
                  {!variable(game, a, true) && ' · без автоматического действия'}
                </small>
              ))}
              {out.map(({ link, target: t, visible }, i) => {
                if (!visible && !hidden) return null
                if (visible && t.kind === 'line' && !hasChoice && firstLine?.link !== link) return null
                return (
                  <button
                    key={link.id}
                    className="reply"
                    disabled={!visible}
                    onClick={() => {
                      setStarted(true)
                      setStep(choose(game, d, t.id, state))
                    }}
                  >
                    <CornerDownRight />
                    <div>
                      {t.kind === 'choice'
                        ? t.text || 'Ответ ' + (i + 1)
                        : visible
                          ? 'Продолжить'
                          : 'Переход · ' + t.text}
                      {!visible && (
                        <small>
                          Скрыто · не пройдена проверка «{link.condition?.label || 'Без подписи'}»
                          {link.condition && !variable(game, link.condition) && ' · вручную'}
                        </small>
                      )}
                    </div>
                  </button>
                )
              })}
              {target && (
                <button
                  className="reply"
                  onClick={() => {
                    setStarted(true)
                    setStep({ ...enter(game, target, target.graph.entry, state), answer: undefined })
                  }}
                >
                  Перейти · {target.title} →
                </button>
              )}
              {!active.length && !target && (
                <small>{out.length ? 'Нет доступных вариантов' : 'Конец диалога'}</small>
              )}
            </div>
          ) : (
            <p>В этом диалоге пока нет начальной карточки.</p>
          )}
        </div>
        <aside>
          <h3>Тестовое состояние</h3>
          <small>
            {started
              ? 'Правки действуют до перезапуска.'
              : 'Задайте начальные значения перед выбором ответа.'}
          </small>
          <label className="toggle">
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            Показать скрытые ответы
          </label>
          <hr />
          {variables.map((v) => (
            <label key={v.id} className={v.numeric ? '' : 'toggle'}>
              {v.numeric ? (
                <>
                  {v.name}
                  <input
                    type="number"
                    value={Number((started ? state : initial)[v.id] ?? 0)}
                    onChange={(e) => change(v.id, Number(e.target.value))}
                  />
                </>
              ) : (
                <>
                  <input
                    type="checkbox"
                    checked={!!(started ? state : initial)[v.id]}
                    onChange={(e) => change(v.id, e.target.checked)}
                  />
                  {v.name}
                </>
              )}
              {!started &&
                (state[v.id] ?? (v.numeric ? 0 : false)) !==
                  (initial[v.id] ?? (v.numeric ? 0 : false)) && (
                  <small>После входа · {v.numeric ? state[v.id] : state[v.id] ? 'да' : 'нет'}</small>
                )}
            </label>
          ))}
          {!!manual.length && (
            <>
              <h3>Ручная проверка</h3>
              <small>Нельзя проверить автоматически. Отметьте выполненные условия.</small>
            </>
          )}
          {manual.map((l) => (
            <label className="toggle" key={l.id}>
              <input
                type="checkbox"
                checked={!!state[manualId(d, l)]}
                onChange={(e) => change(manualId(d, l), e.target.checked)}
              />
              {l.condition?.label || 'Без подписи'} → {d.graph.cards.find((c) => c.id === l.to)?.text}
            </label>
          ))}
          {!variables.length && !manual.length && (
            <small>В диалоге нет проверок или изменений состояния.</small>
          )}
        </aside>
      </div>
    </Panel>
  )
}
