import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from '@xyflow/react'
import { GitBranch, Plus, Trash2 } from 'lucide-react'
import { useContext } from 'react'
import { Condition, Editor } from './cards'
import type { Link } from './graph'

export type Branch = Edge<
  {
    link: Link
    choice: boolean
    active: boolean
    hot: boolean
    picked: boolean
    hover: (id: string | null) => void
  },
  'branch'
>

function route(p: EdgeProps<Branch>): [string, number, number] {
  const { sourceX: x, sourceY: y, targetX: u, targetY: v } = p
  const needsLabel = p.data?.link.condition && !p.data.choice
  if (u - x > (needsLabel ? 196 : 24)) {
    const [path, cx, cy] = getBezierPath(p)
    return [path, cx, cy]
  }
  // When the target is to the left, leave and enter horizontally.
  const level = Math.abs(v - y) > 190 ? (y + v) / 2 : Math.max(y, v) + 108
  const a = Math.sign(level - y),
    b = Math.sign(level - v)
  return [
    `M${x},${y} h18 q14,0 14,${14 * a} V${level - 14 * a} q0,${14 * a} -14,${14 * a} H${u - 18} q-14,0 -14,${-14 * b} V${v + 14 * b} q0,${-14 * b} 14,${-14 * b} H${u}`,
    (x + u) / 2,
    level,
  ]
}
export function BranchView(props: EdgeProps<Branch>) {
  const commands = useContext(Editor)
  const { link, choice, active, hot, picked, hover } = props.data!
  const [path, x, y] = route(props)
  const show = hot || picked
  const labeled = !choice && !!link.condition
  return (
    <>
      <BaseEdge
        id={link.id}
        path={path}
        interactionWidth={22}
        style={{
          stroke: active || hot ? 'var(--accent)' : '#a3a59d',
          strokeWidth: active || hot ? 2.3 : 1.75,
        }}
        markerEnd={props.markerEnd}
      />
      {(show || labeled) && (
        <EdgeLabelRenderer>
          <div
            className={'edge-label nodrag nopan' + (show ? ' visible' : '')}
            style={{ transform: `translate(-50%,-50%) translate(${x}px,${y}px)` }}
            onMouseEnter={() => hover(link.id)}
            onMouseLeave={() => hover(null)}
            onFocus={() => commands.select(link.id)}
          >
            {labeled && <Condition link={link} />}
            {show && (
              <div className={'edge-tools' + (labeled ? ' raised' : '')}>
                <button
                  title="Вставить ответ игрока"
                  aria-label="Вставить ответ игрока"
                  onClick={() => commands.insert(link.id)}
                >
                  <Plus />
                </button>
                {!link.condition && (
                  <button
                    title="Добавить условие"
                    aria-label="Добавить условие"
                    onClick={() => commands.scope.show({ kind: 'check', link: link.id })}
                  >
                    <GitBranch />
                  </button>
                )}
                {picked && (
                  <button
                    title="Удалить связь"
                    aria-label="Удалить связь"
                    className="danger"
                    onClick={() => commands.remove(link.id)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
