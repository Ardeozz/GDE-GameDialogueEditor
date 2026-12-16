import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { newGame, demoGame, readGame, type Game } from './game'

type Intent = 'new' | 'open' | 'close'
type History = {
  past: Game[]
  current: Game
  future: Game[]
  group?: string
  time?: number
}
const initial = demoGame()
const historyOf = (current: Game): History => ({ past: [], current, future: [] })

export function useDocument() {
  const [history, setHistory] = useState(historyOf(initial))
  const [saved, setSaved] = useState(initial)
  const [path, setPath] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState<Intent | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const project = history.current
  const dirty = saved !== project
  const blocked = busy || !!pending || !!error

  function edit(update: (doc: Game) => Game, group?: string) {
    if (blocked || locked.current) return
    const time = Date.now()
    setHistory((h) => {
      const current = update(h.current)
      if (current === h.current) return h
      const merge =
        group &&
        group === h.group &&
        h.current !== saved &&
        (group.startsWith('drag:') || time - (h.time ?? 0) < 800)
      return {
        current,
        past: merge ? h.past : [...h.past.slice(-149), h.current],
        future: [],
        group,
        time,
      }
    })
  }
  function undo(redo = false) {
    if (blocked) return
    setHistory(({ past, current, future }) => {
      if (redo && future.length)
        return { past: [...past, current], current: future[0], future: future.slice(1) }
      if (!redo && past.length)
        return { past: past.slice(0, -1), current: past.at(-1)!, future: [current, ...future] }
      return { past, current, future }
    })
  }
  async function save(as = false) {
    const name = (project.title.replace(/[\\/:*?"<>|]/g, '_').trim() || 'Игра') + '.game.json'
    const result = await invoke<string | null>('save_project', {
      path: as ? null : path,
      name,
      text: JSON.stringify(project, null, 2),
    })
    if (!result) return false
    setPath(result)
    setSaved(project)
    return true
  }
  async function run(intent: Intent | 'save' | 'as', decision?: 'discard' | 'save') {
    if (locked.current || error || (pending && !decision)) return
    if (intent !== 'save' && intent !== 'as' && dirty && !decision) {
      setPending(intent)
      return
    }
    locked.current = true
    setBusy(true)
    setPending(null)
    try {
      if (intent === 'save' || intent === 'as') return await save(intent === 'as')
      if (decision === 'save' && !(await save())) return
      if (intent === 'close') return await getCurrentWindow().destroy()
      let next = newGame()
      let file = null
      if (intent === 'open') {
        const result = await invoke<{ path: string; text: string } | null>('open_project')
        if (!result) return
        // Saving before opening can change the very file being opened.
        const loaded = readGame(result.text)
        next = loaded.game
        file = loaded.legacy ? null : result.path
      }
      setHistory(historyOf(next))
      setPath(file)
      setSaved(next)
      setRevision((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  const close = useRef(run)
  close.current = run
  // Commit an in-progress speaker name before file shortcuts or a window close.
  function request(intent: Parameters<typeof run>[0], decision?: Parameters<typeof run>[1]) {
    const field = document.activeElement
    if (field instanceof HTMLInputElement && field.hasAttribute('data-speaker')) {
      field.blur()
      setTimeout(() => void close.current(intent, decision), 0)
    } else void run(intent, decision)
  }
  useEffect(() => {
    const off = getCurrentWindow().onCloseRequested((e) => {
      e.preventDefault()
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      setTimeout(() => void close.current('close'), 0)
    })
    return () => {
      void off.then((fn) => fn())
    }
  }, [])
  return {
    project,
    edit,
    undo,
    canUndo: !!history.past.length,
    canRedo: !!history.future.length,
    dirty,
    path,
    run: request,
    pending,
    error,
    blocked,
    revision,
    cancel: () => {
      setPending(null)
      setError('')
    },
  }
}
