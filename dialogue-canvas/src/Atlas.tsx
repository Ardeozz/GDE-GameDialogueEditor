import { useState } from 'react'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { Panel, type Scope } from './library'
import { overview, type Place } from './map'

export function Atlas({ game, show, go }: Scope) {
  const { edges, external } = overview(game)
  const [index, pick] = useState(0)
  const current = edges[index]
  const scene = (id: string) => game.dialogs.find((d) => d.id === id)!
  const title = (id: string) => scene(id).title || 'Без названия'
  const row = (id: string) => game.dialogs.findIndex((d) => d.id === id) * 135 + 65
  function location(p: Place, i: number) {
    const c = scene(p.scene).graph.cards.find((c) => c.id === p.card)
    return (
      <button key={i} className="location" onClick={() => go(p.scene, p.card)}>
        <div>
          <small>
            {title(p.scene)} · {p.label}
          </small>
          {c?.text || 'Пустая карточка'}
        </div>
        <ChevronRight />
      </button>
    )
  }
  const height = Math.max(265, game.dialogs.length * 135)
  const width = Math.max(430, 366 + edges.length * 43)
  return (
    <Panel title={'Карта диалогов · ' + game.title} close={() => show(null)} wide>
      <div className="split">
        <div className="stage">
          <div className="legend">
            <span>Прямой переход</span>
            <span>Зависимость</span>
          </div>
          <div className="atlas" style={{ width, height }}>
            <svg width={width} height={height}>
              {edges.map((e, i) => {
                const start = row(e.from),
                  end = row(e.to)
                const same = edges.filter((a) => a.from === e.from)
                const to = edges.filter((a) => a.to === e.to)
                const y = start - 28 + (32 * (same.indexOf(e) + 1)) / (same.length + 1)
                const v = end + 3 + (28 * (to.indexOf(e) + 1)) / (to.length + 1)
                const x = 336 + 43 * i
                const sign = Math.sign(v - y)
                const path = `M262 ${y} H${x - 18} q18 0 18 ${18 * sign} V${v - 18 * sign} q0 ${18 * sign} -18 ${18 * sign} H270`
                return (
                  <g
                    key={i}
                    className={index === i ? 'highlight' : ''}
                    onClick={() => pick(i)}
                    role="button"
                    aria-label={e.name}
                    tabIndex={0}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Enter') pick(i)
                    }}
                  >
                    <title>{e.name}</title>
                    <path d={path} fill="none" stroke="transparent" strokeWidth="18" />
                    <path
                      d={path}
                      fill="none"
                      stroke="currentColor"
                      strokeDasharray={e.kind === 'jump' ? '' : '6 5'}
                      strokeWidth={index === i ? 2.6 : 1.8}
                    />
                    <path fill="currentColor" d={`M262 ${v} l10 -5 v10Z`} />
                    <circle cx={x} cy={(y + v) / 2} r={13} stroke="currentColor" fill="var(--surface)" />
                    <text x={x} y={(y + v) / 2 + 4} textAnchor="middle" fill="currentColor">
                      {i + 1}
                    </text>
                  </g>
                )
              })}
            </svg>
            {game.dialogs.map((d) => (
              <button
                key={d.id}
                className="block"
                style={{ top: row(d.id) - 45 }}
                onClick={() => go(d.id)}
              >
                <strong>{title(d.id)}</strong>
                <small>{d.graph.cards.length} карт. · Открыть →</small>
              </button>
            ))}
          </div>
          {!edges.length && (
            <small>Между диалогами нет переходов или совпадающих изменений и проверок состояния.</small>
          )}
        </div>
        <aside>
          {edges.length > 0 && (
            <div className="connections">
              {edges.map((e, i) => (
                <button key={i} className={i === index ? 'chosen' : ''} onClick={() => pick(i)}>
                  {i + 1}. {e.name}
                </button>
              ))}
            </div>
          )}
          {current && (
            <>
              <h3>{current.kind === 'jump' ? 'Прямой переход' : 'Зависимость'}</h3>
              <div className="flex">
                {title(current.from)}
                <ArrowRight />
                {title(current.to)}
              </div>
              <small>{current.kind === 'jump' ? 'Откуда' : 'Изменения состояния · все источники'}</small>
              {current.writes.map(location)}
              <small>{current.kind === 'jump' ? 'Куда' : 'Проверки'}</small>
              {current.reads.map(location)}
            </>
          )}
          {!!external.length && (
            <>
              <hr />
              <h3>Внешние источники</h3>
              {external.map((p, i) => (
                <div key={i}>
                  <strong>{p.external}</strong>
                  {location(p, i)}
                </div>
              ))}
            </>
          )}
          {!current && !external.length && (
            <small>
              Задайте переход через меню «…» карточки или добавьте последствие и проверку с одним
              параметром в разных диалогах.
            </small>
          )}
        </aside>
      </div>
    </Panel>
  )
}
