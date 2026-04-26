import { useState, useEffect, useRef } from 'react'
import './App.css'

interface Note {
  id: string
  title: string
  content: string
  updatedAt: number
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

function formatDate(ts: number) {
  const d = new Date(ts)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function loadNotes(): Note[] {
  try {
    const raw = localStorage.getItem('notes')
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export default function App() {
  const [notes, setNotes] = useState<Note[]>(loadNotes)
  const [activeId, setActiveId] = useState<string | null>(() => loadNotes()[0]?.id ?? null)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    localStorage.setItem('notes', JSON.stringify(notes))
  }, [notes])

  const active = notes.find(n => n.id === activeId) ?? null

  function createNote() {
    const note: Note = { id: newId(), title: '', content: '', updatedAt: Date.now() }
    setNotes(prev => [note, ...prev])
    setActiveId(note.id)
    setTimeout(() => titleRef.current?.focus(), 50)
  }

  function deleteNote(id: string) {
    setNotes(prev => {
      const next = prev.filter(n => n.id !== id)
      if (activeId === id) setActiveId(next[0]?.id ?? null)
      return next
    })
  }

  function updateNote(id: string, patch: Partial<Note>) {
    setNotes(prev =>
      prev.map(n => n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)
    )
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-top">
          <span className="brand">Notes</span>
          <button className="btn-new" onClick={createNote} title="New note">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        <ul className="note-list">
          {notes.length === 0 && (
            <li className="note-empty-hint">No notes yet</li>
          )}
          {notes.map(note => (
            <li
              key={note.id}
              className={`note-item${note.id === activeId ? ' active' : ''}`}
              onClick={() => setActiveId(note.id)}
            >
              <div className="note-item-body">
                <span className="note-item-title">{note.title || 'Untitled'}</span>
                <span className="note-item-date">{formatDate(note.updatedAt)}</span>
                <span className="note-item-preview">
                  {note.content.slice(0, 80) || 'No additional text'}
                </span>
              </div>
              <button
                className="btn-delete"
                onClick={e => { e.stopPropagation(); deleteNote(note.id) }}
                title="Delete note"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                </svg>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <main className="editor-pane">
        {active ? (
          <>
            <input
              ref={titleRef}
              className="editor-title"
              value={active.title}
              placeholder="Title"
              onChange={e => updateNote(active.id, { title: e.target.value })}
            />
            <div className="editor-meta">{formatDate(active.updatedAt)}</div>
            <textarea
              className="editor-body"
              value={active.content}
              placeholder="Start writing…"
              onChange={e => updateNote(active.id, { content: e.target.value })}
            />
          </>
        ) : (
          <div className="editor-empty">
            <p>Select a note or create one</p>
            <button className="btn-create-first" onClick={createNote}>New note</button>
          </div>
        )}
      </main>
    </div>
  )
}
