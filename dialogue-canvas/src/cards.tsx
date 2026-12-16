import { createContext, memo, useContext, useState, type KeyboardEvent } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { CornerDownRight, Ellipsis, GitBranch, MessageSquare, Play, Trash2, X, Zap } from 'lucide-react'
import { speaker } from './game'
import type { Scope } from './library'
import type { Card, Link } from './graph'

export type CardNode = Node<{ card: Card; entry: boolean; inbound: Link[]; active: boolean }, 'card'>
export type Commands = {
  scope: Scope
  assign: (id: string, name: string, chosen?: string) => void
  patch: (id: string, field: 'speaker' | 'text', value: string) => void
  action: (id: string, key?: string, value?: string) => void
  condition: (id: string, label?: string) => void
  insert: (id: string) => void
  remove: (id: string) => void
  entry: (id: string) => void
  select: (id: string) => void
}
export const Editor = createContext<Commands>(null!)
const inputClass = 'nodrag nopan nowheel'
export function fieldKeys(e: KeyboardEvent) {
  if (e.key === 'Escape' || (e.key === 'Enter' && e.currentTarget.tagName === 'INPUT')) {
    e.currentTarget instanceof HTMLElement && e.currentTarget.blur()
    e.stopPropagation()
  }
}

export function Condition({ link }: { link: Link }) {
  const commands = useContext(Editor)
  return (
    <div className={'condition ' + inputClass} title="Условие">
      <button
        className="rule-icon"
        title="Настроить проверку"
        onClick={() => commands.scope.show({ kind: 'check', link: link.id })}
      >
        <GitBranch size={14} />
      </button>
      <textarea
        rows={1}
        aria-label="Условие"
        data-condition={link.id}
        placeholder="Если…"
        value={link.condition?.label ?? ''}
        onKeyDown={fieldKeys}
        onChange={(e) => commands.condition(link.id, e.target.value)}
      />
      <button
        aria-label="Убрать условие"
        title="Убрать условие"
        onClick={() => commands.condition(link.id)}
      >
        <X />
      </button>
    </div>
  )
}

export const CardView = memo(function CardView({ data, id }: NodeProps<CardNode>) {
  const { card, entry, inbound, active } = data
  const choice = card.kind === 'choice'
  const commands = useContext(Editor)
  const [menu, setMenu] = useState(false)
  return (
    <div
      className={'card ' + (choice ? 'choice' : 'line') + (active ? ' active' : '')}
      onFocus={() => commands.select(id)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setMenu(false)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false)
      }}
    >
      {entry && (
        <span className="start">
          <Play size={11} fill="currentColor" />
          Начало
        </span>
      )}
      <Handle type="target" position={Position.Left} isConnectableStart={false} />
      <Handle
        type="source"
        position={Position.Right}
        isConnectableEnd={false}
        title="Потяните к карточке или в пустое место"
      />
      <div className="row">
        {choice ? (
          <CornerDownRight className="choice-icon" size={18} />
        ) : (
          <div className="speaker">
            <MessageSquare size={16} />
            <Speaker key={speaker(commands.scope.game, card)} card={card} />
          </div>
        )}
        {choice && <TextField card={card} />}
        <button
          className="more nodrag nopan"
          title="Действия с карточкой"
          aria-label="Действия с карточкой"
          onClick={() => setMenu(!menu)}
        >
          <Ellipsis size={18} />
        </button>
      </div>
      {!choice && <TextField card={card} />}
      {choice &&
        inbound.filter((l) => l.condition).map((link) => <Condition key={link.id} link={link} />)}
      {card.terms?.map((m, i) => {
        const t = commands.scope.game.terms.find((t) => t.id === m.termId)!
        return (
          <button
            key={i}
            className="badge nodrag"
            title={t.definition}
            onClick={() => commands.scope.show({ kind: 'term', card: id })}
          >
            § {t.name}
          </button>
        )
      })}
      {card.jump && (
        <button className="badge nodrag" onClick={() => commands.scope.show({ kind: 'jump', card: id })}>
          → {commands.scope.game.dialogs.find((d) => d.id === card.jump)?.title}
        </button>
      )}
      {menu && (
        <div className="popup card-menu nodrag nopan" onClick={() => setMenu(false)}>
          <button onClick={() => commands.action(id)}>
            <Zap />
            Последствие
          </button>
          {choice &&
            inbound
              .filter((l) => !l.condition)
              .map((link, i) => (
                <button
                  key={link.id}
                  onClick={() => commands.scope.show({ kind: 'check', link: link.id })}
                >
                  <GitBranch />
                  Условие{inbound.length > 1 ? ' ' + (i + 1) : ''}
                </button>
              ))}
          <button onClick={() => commands.scope.show({ kind: 'jump', card: id })}>
            <CornerDownRight />
            Переход
          </button>
          <button onClick={() => commands.scope.show({ kind: 'term', card: id })}>Термины</button>
          {!entry && (
            <button onClick={() => commands.entry(id)}>
              <Play />
              Сделать началом
            </button>
          )}
          <button className="danger" onClick={() => commands.remove(id)}>
            <Trash2 />
            Удалить
          </button>
        </div>
      )}
      {!!card.actions.length && (
        <div className="actions">
          {card.actions.map((a) => (
            <div key={a.id} className="effect">
              <button
                className="rule-icon nodrag"
                title="Настроить последствие"
                onClick={() => commands.scope.show({ kind: 'action', card: id, action: a.id })}
              >
                <Zap size={15} />
              </button>
              <textarea
                className={inputClass}
                aria-label="Последствие"
                data-action={a.id}
                rows={1}
                value={a.label}
                onKeyDown={fieldKeys}
                placeholder="Последствие…"
                onChange={(e) => commands.action(id, a.id, e.target.value)}
              />
              <button
                className={inputClass}
                title="Убрать последствие"
                aria-label="Убрать последствие"
                onClick={() => commands.action(id, a.id)}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
})
function TextField({ card }: { card: Card }) {
  const commands = useContext(Editor)
  const label = card.kind === 'line' ? 'Реплика' : 'Ответ игрока'
  return (
    <textarea
      className={'words ' + inputClass}
      aria-label={label}
      data-text={card.id}
      onContextMenu={(e) => {
        const { selectionStart: start, selectionEnd: end } = e.currentTarget
        if (end > start) {
          e.preventDefault()
          e.stopPropagation()
          commands.scope.show({ kind: 'term', card: card.id, mark: { start, end, termId: '' } })
        }
      }}
      rows={1}
      value={card.text}
      placeholder={label + '…'}
      onKeyDown={fieldKeys}
      onChange={(e) => commands.patch(card.id, 'text', e.target.value)}
    />
  )
}

function Speaker({ card }: { card: Card }) {
  const { scope, assign } = useContext(Editor)
  const [draft, setDraft] = useState(speaker(scope.game, card))
  return (
    <>
      <input
        className={inputClass}
        aria-label="Говорящий"
        title="Выберите персонажа или введите новое имя"
        data-speaker
        placeholder="Говорящий"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== speaker(scope.game, card)) assign(card.id, draft.trim())
        }}
        onKeyDown={fieldKeys}
      />
      {!!scope.game.characters.length && (
        <select
          className={'actor-pick ' + inputClass}
          aria-label="Выбрать персонажа"
          title="Выбрать из справочника"
          value={card.speakerId ?? ''}
          onChange={(e) => {
            const id = e.target.value
            const actor = scope.game.characters.find((a) => a.id === id)
            setDraft(actor?.name ?? '')
            assign(card.id, actor?.name ?? '', id || undefined)
          }}
        >
          <option value="">Без персонажа</option>
          {scope.game.characters.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name || 'Без имени'}
            </option>
          ))}
        </select>
      )}
    </>
  )
}
