import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Background,
  getBezierPath,
  Position,
  ViewportPortal,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type OnConnectEnd,
  type NodeChange,
} from '@xyflow/react'
import {
  ChevronDown,
  CircleHelp,
  CornerDownRight,
  FilePlus2,
  FolderOpen,
  GitFork,
  Maximize,
  MessageSquare,
  Minus,
  Moon,
  Map as MapIcon,
  Play,
  Sun,
  Plus,
  Redo2,
  Save,
  Undo2,
  X,
  Zap,
} from 'lucide-react'
import '@xyflow/react/dist/style.css'
import './styles.css'
import './workspace.css'
import { Atlas } from './Atlas'
import { Runner } from './Runner'
import { replaceScene, updateText, type Scene, type Navigate } from './game'
import { Library, type Sheet, type Scope } from './library'
import { useDocument } from './useDocument'
import { CardView, Editor, type CardNode, type Commands } from './cards'
import { BranchView, type Branch } from './edges'
import {
  addCard,
  connect,
  editCard,
  insertChoice,
  makeCard,
  remove,
  setCondition,
  uid,
  type Card,
  type Graph,
} from './graph'
import type { Point } from './project'
import { vacant, width } from './placement'

const nodeTypes = { card: CardView }
const edgeTypes = { branch: BranchView }
const fitOptions = {
  padding: { top: '80px', left: '50px', right: '50px', bottom: '108px' },
  maxZoom: 1.12,
} as const
const focusField = (attr: string, id: string, attempt = 0): void => {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLTextAreaElement>(`[data-${attr}="${id}"]`)
    if ((!el || !el.checkVisibility({ visibilityProperty: true })) && attempt < 5)
      return focusField(attr, id, attempt + 1)
    el?.focus({ preventScroll: true })
    el?.setSelectionRange(el.value.length, el.value.length)
  })
}
type Menu = { position: Point; x: number; y: number; from?: string; start?: Point }

function Preview({ start, end }: { start: Point; end: Point }) {
  // End the curve at the centre of the arrowhead's base, not at its tip.
  const baseX = end.x - 10
  const [path] = getBezierPath({
    sourceX: start.x,
    sourceY: start.y,
    sourcePosition: Position.Right,
    targetX: baseX,
    targetY: end.y,
    targetPosition: Position.Left,
  })
  return (
    <>
      <path d={path + ' h1'} fill="none" stroke="var(--accent)" strokeWidth={2} />
      <path d={`M${end.x},${end.y} l-10,-5 v10 Z`} fill="var(--accent)" />
    </>
  )
}

function Zoom() {
  const scale = useStore((s) => s.transform[2])
  const flow = useReactFlow()
  return (
    <div className="float zoom">
      <button title="Уменьшить" onClick={() => flow.zoomOut()}>
        <Minus />
      </button>
      <button className="scale" title="Масштаб 100%" onClick={() => flow.zoomTo(1)}>
        {Math.round(scale * 100)}%
      </button>
      <button title="Увеличить" onClick={() => flow.zoomIn()}>
        <Plus />
      </button>
      <i />
      <button title="Показать весь диалог (F)" onClick={() => flow.fitView(fitOptions)}>
        <Maximize />
      </button>
    </div>
  )
}

function App() {
  const doc = useDocument()
  const [where, setWhere] = useState({ id: '', card: '', seq: 0, revision: 0 })
  const scene =
    doc.project.dialogs.find((d) => doc.revision === where.revision && d.id === where.id) ??
    doc.project.dialogs[0]
  const go: Navigate = (id, card = '') =>
    setWhere((w) => ({ id, card, seq: w.seq + 1, revision: doc.revision }))
  return (
    <ReactFlowProvider key={doc.revision + ':' + scene.id + ':' + where.seq}>
      <Canvas
        doc={doc}
        project={scene}
        go={go}
        focus={doc.revision === where.revision && scene.id === where.id ? where.card : ''}
      />
    </ReactFlowProvider>
  )
}

function Canvas({
  doc,
  project,
  go,
  focus,
}: {
  doc: ReturnType<typeof useDocument>
  project: Scene
  go: Navigate
  focus: string
}) {
  const [dark, setDark] = useState(() => localStorage.getItem('canvas-theme') === 'dark')
  const themeLabel = dark ? 'Включить светлую тему' : 'Включить тёмную тему'
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('canvas-theme', dark ? 'dark' : 'light')
  }, [dark])
  const { project: game, run } = doc
  const [sheet, show] = useState<Sheet | null>(null)
  const scope: Scope = { game, scene: project, edit: doc.edit, go, show }
  const edit = (fn: (d: Scene) => Scene, group?: string) =>
    doc.edit(
      (g) => replaceScene(g, project.id, fn),
      group?.startsWith('drag:')
        ? group + ':' + project.id
        : group
          ? project.id + ':' + group
          : undefined,
    )
  const {
    graph,
    layout: { positions },
  } = project
  const flow = useReactFlow<CardNode, Branch>()
  const [picked, select] = useState<string | null>(
    focus || (!doc.path && graph.cards.some((c) => c.id === 'lie') ? 'lie' : null),
  )
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({})
  const fitAtStart = useRef(!!graph.cards.length)
  const [hot, setHot] = useState<string | null>(null)
  const [menu, setMenu] = useState<Menu | null>(null)
  const [help, setHelp] = useState(false)
  const [saveMenu, setSaveMenu] = useState(false)
  const timer = useRef<number>(0)
  const drag = useRef('')
  const current = graph.cards.find((c) => c.id === picked)
  const measure = (id: string) => sizes[id]?.height
  function hover(id: string | null) {
    clearTimeout(timer.current)
    if (id) setHot(id)
    else timer.current = window.setTimeout(() => setHot(null), 220)
  }
  function change(fn: (g: Graph) => Graph, group?: string) {
    edit((p) => {
      const g = fn(p.graph)
      return g === p.graph ? p : { ...p, graph: g }
    }, group)
  }
  function create(kind: Card['kind'], at?: Menu, edge?: string) {
    hover(null)
    const card = makeCard(kind)
    const point = flow.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
    const link = graph.links.find((l) => l.id === edge)
    if (link) {
      const a = positions[link.from],
        b = positions[link.to]
      point.x = (a.x + width(graph.cards.find((c) => c.id === link.from)!.kind) + b.x) / 2
      point.y = (a.y + (measure(link.from) ?? 100) / 2 + b.y + (measure(link.to) ?? 100) / 2) / 2
    }
    const height = kind === 'line' ? 90 : link?.condition ? 104 : 60
    const position =
      at?.position ??
      vacant(
        project,
        { x: point.x - width(kind) / 2, y: point.y - height / 2 },
        measure,
        width(kind),
        height,
      )
    edit((p) => ({
      ...p,
      graph: edge ? insertChoice(p.graph, edge, card) : addCard(p.graph, card, at?.from),
      layout: { positions: { ...p.layout.positions, [card.id]: position } },
    }))
    setMenu(null)
    select(card.id)
    focusField('text', card.id)
  }
  const commands: Commands = {
    select,
    scope,
    assign: (id, name, chosen) => {
      const actor = game.characters.find((a) => (chosen ? a.id === chosen : a.name === name))
      const speakerId = chosen ?? (name ? (actor?.id ?? uid()) : undefined)
      doc.edit((g) =>
        replaceScene(
          speakerId && !actor ? { ...g, characters: [...g.characters, { id: speakerId, name }] } : g,
          project.id,
          (d) => ({ ...d, graph: editCard(d.graph, id, { speakerId, speaker: '' }) }),
        ),
      )
    },
    patch: (id, field, value) =>
      change(
        (g) =>
          editCard(
            g,
            id,
            field === 'text' ? updateText(g.cards.find((c) => c.id === id)!, value) : { speaker: value },
          ),
        id + field,
      ),
    action: (id, key, value) => {
      if (!key) {
        show({ kind: 'action', card: id })
        return
      }
      change(
        (g) => {
          const c = g.cards.find((c) => c.id === id)!
          return editCard(g, id, {
            actions: c.actions.flatMap((a) =>
              a.id !== key ? [a] : value === undefined ? [] : [{ ...a, label: value }],
            ),
          })
        },
        key && value !== undefined ? 'action' + key : undefined,
      )
    },
    condition: (id, label) => {
      const adding = label !== undefined && !graph.links.find((l) => l.id === id)?.condition
      change((g) => setCondition(g, id, label), label !== undefined ? 'condition' + id : undefined)
      if (adding) focusField('condition', id)
    },
    entry: (id) => change((g) => ({ ...g, entry: id })),
    insert: (id) => create('choice', undefined, id),
    remove: (id) => {
      edit((p) => {
        const next = { ...p.layout.positions }
        delete next[id]
        return { ...p, graph: remove(p.graph, id), layout: { positions: next } }
      })
      select(null)
    },
  }

  function move(changes: NodeChange<CardNode>[]) {
    const measured = changes.filter((c) => c.type === 'dimensions')
    if (measured.length)
      setSizes((old) => {
        const next = { ...old }
        for (const { id, dimensions } of measured) if (dimensions) next[id] = dimensions
        return next
      })
    const moves = changes.filter((c) => c.type === 'position')
    if (!moves.length) return
    edit((p) => {
      const next = { ...p.layout.positions }
      let changed = false
      for (const { id, position } of moves) {
        if (position && next[id] && (position.x !== next[id].x || position.y !== next[id].y)) {
          next[id] = position
          changed = true
        }
      }
      return changed ? { ...p, layout: { positions: next } } : p
    }, 'drag:' + drag.current)
  }
  function openMenu(x: number, y: number, from?: string, start?: Point) {
    setMenu({
      position: flow.screenToFlowPosition({ x, y }),
      x: Math.min(x + 8, innerWidth - 200),
      y: y + 110 < innerHeight ? y + 8 : y - 100,
      start,
      from,
    })
  }
  const finish: OnConnectEnd = (e, state) => {
    if (!state.fromNode || state.isValid || state.fromHandle?.type !== 'source') return
    const { clientX: x, clientY: y } = 'changedTouches' in e ? e.changedTouches[0] : e
    const el = document.elementFromPoint(x, y)
    const to = el?.closest<HTMLElement>('.react-flow__node')?.dataset.id
    const from = state.fromNode.id
    if (to) change((g) => connect(g, from, to))
    else if (el?.closest('.react-flow__pane') && !el.closest('.react-flow__edge,.edge-label'))
      openMenu(x, y, from, state.from)
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'F5' || (e.ctrlKey && e.code === 'KeyR')) e.preventDefault()
      if (sheet && !doc.blocked) {
        if (e.key === 'Escape') show(null)
        if (e.ctrlKey && e.code === 'KeyS') {
          e.preventDefault()
          void run(e.shiftKey ? 'as' : 'save')
        }
        return
      }
      if (e.key === 'Escape') {
        setMenu(null)
        setHelp(false)
        setSaveMenu(false)
        doc.cancel()
        select(null)
        return
      }
      if (doc.blocked) return
      if (menu && (e.ctrlKey || e.key === 'Delete')) setMenu(null)
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
      if (e.ctrlKey) {
        if (e.code === 'KeyS') void run(e.shiftKey ? 'as' : 'save')
        else if (e.code === 'KeyN') void run('new')
        else if (e.code === 'KeyO') void run('open')
        else if (e.code === 'KeyR') return e.preventDefault()
        else if (!typing && ['KeyZ', 'KeyY'].includes(e.code)) doc.undo(e.shiftKey || e.code === 'KeyY')
        else return
        e.preventDefault()
      } else if (!typing) {
        if (e.key === 'Delete' && picked) commands.remove(picked)
        if (e.code === 'KeyF') void flow.fitView(fitOptions)
        if (e.key === 'F5') e.preventDefault()
      }
    }
    function dismiss(e: PointerEvent) {
      if (!(e.target as Element).closest('.popup')) setMenu(null)
      if (!(e.target as Element).closest('.save-group')) setSaveMenu(false)
      if (!(e.target as Element).closest('.help')) setHelp(false)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', dismiss)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', dismiss)
    }
  })

  const targets = new Set(graph.cards.filter((c) => c.kind === 'choice').map((c) => c.id))
  const nodes: CardNode[] = graph.cards.map((card) => ({
    id: card.id,
    type: 'card',
    position: positions[card.id],
    measured: sizes[card.id],
    selected: card.id === picked,
    data: {
      card,
      entry: card.id === graph.entry,
      active: card.id === picked,
      inbound: graph.links.filter((l) => l.to === card.id),
    },
    ariaLabel: card.kind === 'choice' ? 'Ответ игрока' : 'Реплика',
  }))
  const edges: Branch[] = graph.links.map((link) => {
    const active = picked === link.id || picked === link.from || picked === link.to
    return {
      id: link.id,
      source: link.from,
      target: link.to,
      type: 'branch',
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 14,
        height: 14,
        color: active ? (dark ? '#68d4bf' : '#12766c') : '#969b94',
      },
      data: {
        link,
        active,
        choice: targets.has(link.to),
        hot: hot === link.id,
        picked: picked === link.id,
        hover,
      },
      domAttributes: {
        onFocus: () => select(link.id),
        onKeyDown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commands.insert(link.id)
          }
        },
      },
      ariaLabel: 'Связь. Enter — вставить ответ',
    }
  })
  const addButtons = (at?: Menu) => (
    <>
      <button onClick={() => create('line', at)}>
        <MessageSquare />
        Реплика
      </button>
      <button onClick={() => create('choice', at)}>
        <CornerDownRight />
        Ответ игрока
      </button>
    </>
  )
  return (
    <Editor.Provider value={commands}>
      <main inert={doc.blocked || !!sheet}>
        <header>
          <div className="brand">
            <span>
              <GitFork size={21} />
            </span>
            Dialogue Canvas
          </div>
          <i />
          <button title="Новый проект (Ctrl+N)" onClick={() => run('new')}>
            <FilePlus2 />
            Новый
          </button>
          <button title="Открыть (Ctrl+O)" onClick={() => run('open')}>
            <FolderOpen />
            Открыть
          </button>
          <div className="title" title={doc.path ?? 'Проект / Диалог'}>
            <button className="crumb" onClick={() => show({ kind: 'project' })}>
              <b>{game.title || 'Проект'}</b> / <b>{project.title || 'Диалог'}</b>
              <ChevronDown />
            </button>
            {doc.dirty && <span title="Есть несохранённые изменения" />}
          </div>
          <button className="function" title="Карта диалогов" onClick={() => show({ kind: 'map' })}>
            <MapIcon />
            Карта диалогов
          </button>
          <button
            className="function launch"
            title="Запуск диалога"
            onClick={() => show({ kind: 'run' })}
          >
            <Play />
            Запуск диалога
          </button>
          <button title={themeLabel} aria-label={themeLabel} onClick={() => setDark(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button title="Отменить (Ctrl+Z)" disabled={!doc.canUndo} onClick={() => doc.undo()}>
            <Undo2 />
          </button>
          <button title="Повторить (Ctrl+Y)" disabled={!doc.canRedo} onClick={() => doc.undo(true)}>
            <Redo2 />
          </button>
          <i />
          <div className="save-group">
            <button title="Сохранить (Ctrl+S)" onClick={() => run('save')}>
              <Save />
              Сохранить
            </button>
            <button title="Другие варианты сохранения" onClick={() => setSaveMenu(!saveMenu)}>
              <ChevronDown />
            </button>
            {saveMenu && (
              <div className="popup">
                <button
                  onClick={() => {
                    setSaveMenu(false)
                    void run('as')
                  }}
                >
                  Сохранить как…
                </button>
              </div>
            )}
          </div>
        </header>
        <section>
          <ReactFlow<CardNode, Branch>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView={fitAtStart.current}
            fitViewOptions={focus ? { ...fitOptions, nodes: [{ id: focus }] } : fitOptions}
            nodeDragThreshold={0}
            minZoom={0.12}
            maxZoom={2.2}
            deleteKeyCode={null}
            multiSelectionKeyCode={null}
            selectionKeyCode={null}
            autoPanOnNodeFocus={false}
            autoPanOnConnect={false}
            connectOnClick={false}
            onNodesChange={move}
            onNodeDragStart={(_, node) => {
              drag.current = uid()
              select(node.id)
            }}
            onNodeClick={(_, node) => select(node.id)}
            onPaneClick={() => select(null)}
            onPaneContextMenu={(e) => {
              e.preventDefault()
              openMenu(e.clientX, e.clientY)
            }}
            onMoveStart={() => {
              setMenu(null)
              hover(null)
            }}
            onConnect={(c) => change((g) => connect(g, c.source, c.target))}
            onConnectEnd={finish}
            onEdgeMouseEnter={(_, edge) => hover(edge.id)}
            onEdgeMouseLeave={() => hover(null)}
            onEdgeClick={(_, edge) => select(edge.id)}
            elevateEdgesOnSelect={false}
            connectionLineComponent={({ fromX, fromY, toX, toY }) => (
              <Preview start={{ x: fromX, y: fromY }} end={{ x: toX, y: toY }} />
            )}
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={22} size={1.12} color={dark ? '#414846' : '#d5d4cb'} />
            {menu?.start && (
              <ViewportPortal>
                <svg aria-hidden className="pending-link">
                  <Preview start={menu.start} end={menu.position} />
                </svg>
              </ViewportPortal>
            )}
          </ReactFlow>
          {!nodes.length && <div className="empty">Выберите «Реплика» внизу, чтобы начать диалог</div>}
          {menu && (
            <div className="popup create" style={{ left: menu.x, top: menu.y }}>
              {addButtons(menu)}
            </div>
          )}
          <Zoom />
          <div className="float tools">
            {addButtons()}
            <i />
            <button
              disabled={!current}
              title={current ? 'Прикрепить к выбранной карточке' : 'Сначала выберите карточку'}
              onClick={() => current && commands.action(current.id)}
            >
              <Zap />
              Последствие
            </button>
          </div>
          <div className="help">
            {help && (
              <div className="popup tips">
                <strong>Работа на канвасе</strong>
                <p>
                  Потяните за правую точку к карточке или в пустое место. Нажмите «+» на стрелке, чтобы
                  вставить ответ.
                </p>
                <p>
                  Добавьте условие на стрелке. У ответа оно появится внутри карточки. Меню «…» позволяет
                  прикрепить последствие.
                </p>
                <p>
                  Тяните за край карточки, чтобы переместить её. Для прокрутки тяните фон, для масштаба
                  крутите колесо.
                </p>
                <p>
                  Выделите фразу и нажмите правую кнопку мыши, чтобы связать её с термином. Нажмите имя
                  проекта вверху, чтобы открыть справочник.
                </p>
                <p>
                  Delete — удалить выбранное
                  <br />F — показать весь диалог
                  <br />
                  Ctrl + Shift + S — сохранить как…
                </p>
              </div>
            )}
            <button className="float" title="Подсказки" onClick={() => setHelp(!help)}>
              {help ? <X /> : <CircleHelp />}
            </button>
          </div>
        </section>
      </main>
      {sheet && (
        <div inert={doc.blocked}>
          {sheet.kind === 'map' ? (
            <Atlas {...scope} />
          ) : sheet.kind === 'run' ? (
            <Runner {...scope} />
          ) : (
            <Library key={sheet.kind} scope={scope} sheet={sheet} />
          )}
        </div>
      )}
      {(doc.pending || doc.error) && (
        <div className="scrim">
          <div role="dialog" aria-modal="true" className="modal">
            <h3>{doc.error ? 'Не удалось выполнить операцию' : 'Сохранить изменения?'}</h3>
            <p>
              {doc.error ||
                'В проекте «' + (game.title || 'Без названия') + '» есть несохранённые изменения.'}
            </p>
            <div>
              <button autoFocus onClick={doc.cancel}>
                {doc.error ? 'Закрыть' : 'Отмена'}
              </button>
              {doc.pending && (
                <>
                  <button onClick={() => run(doc.pending!, 'discard')}>Не сохранять</button>
                  <button className="primary" onClick={() => run(doc.pending!, 'save')}>
                    Сохранить
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </Editor.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
