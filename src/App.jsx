import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  LayoutGrid,
  Menu,
  Moon,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react'

const NOTES_KEY = 'noteflow.notes.v1'
const THEME_KEY = 'noteflow.theme.v1'
const NOTE_COLORS = [
  { name: 'Default', value: 'default' },
  { name: 'Lavender', value: 'lavender' },
  { name: 'Blue', value: 'blue' },
  { name: 'Mint', value: 'mint' },
  { name: 'Peach', value: 'peach' },
  { name: 'Rose', value: 'rose' },
]

function readNotes() {
  try {
    const saved = JSON.parse(localStorage.getItem(NOTES_KEY) || '[]')
    return Array.isArray(saved) ? saved.filter((note) => note && note.id) : []
  } catch {
    return []
  }
}

function noteDate(value) {
  if (!value) return 'Just now'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Just now'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function App() {
  const [notes, setNotes] = useState(readNotes)
  const [activeView, setActiveView] = useState('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || 'light')
  const [editor, setEditor] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [toast, setToast] = useState(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [showSort, setShowSort] = useState(false)
  const toastTimer = useRef(null)
  const searchInputRef = useRef(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      showToast('Theme preference could not be saved.', 'error')
    }
  }, [theme])

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes))
    } catch {
      showToast('Your notes could not be saved. Check your browser storage.', 'error')
    }
  }, [notes])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  useEffect(() => {
    function handleShortcut(event) {
      if (!(event.metaKey || event.ctrlKey) || editor) return
      const key = event.key.toLocaleLowerCase()
      if (key === 'n') {
        event.preventDefault()
        setEditor({ id: makeId(), title: '', content: '', color: 'default', isNew: true })
        setMobileMenuOpen(false)
      } else if (key === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [editor])

  function showToast(message, type = 'success') {
    window.clearTimeout(toastTimer.current)
    setToast({ message, type })
    toastTimer.current = window.setTimeout(() => setToast(null), 3000)
  }

  const upsertNote = useCallback((draft) => {
    const now = new Date().toISOString()
    setNotes((current) => {
      const existing = current.find((note) => note.id === draft.id)
      const changed = !existing
        || existing.title !== draft.title
        || existing.content !== draft.content
        || existing.color !== draft.color
      if (!changed) return current
      if (existing) {
        return current.map((note) => note.id === draft.id
          ? { ...note, title: draft.title, content: draft.content, color: draft.color, updatedAt: now }
          : note)
      }
      return [{
        id: draft.id,
        title: draft.title,
        content: draft.content,
        color: draft.color,
        pinned: false,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      }, ...current]
    })
  }, [])

  function openNewNote() {
    setEditor({ id: makeId(), title: '', content: '', color: 'default', isNew: true })
    setMobileMenuOpen(false)
  }

  function openExistingNote(note) {
    setEditor({ ...note, isNew: false })
  }

  function saveEditor(draft) {
    if (!draft.title.trim() && !draft.content.trim()) {
      showToast('Add a title or a few words before saving.', 'error')
      return false
    }
    upsertNote({ ...draft, title: draft.title.trim() })
    showToast(editor?.isNew ? 'Your note is ready.' : 'Changes saved.')
    setEditor(null)
    return true
  }

  function togglePin(note) {
    setNotes((current) => current.map((item) => item.id === note.id
      ? { ...item, pinned: !item.pinned, updatedAt: new Date().toISOString() }
      : item))
    showToast(note.pinned ? 'Note unpinned.' : 'Note pinned to the top.')
  }

  function moveToTrash(note) {
    setNotes((current) => current.map((item) => item.id === note.id
      ? { ...item, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
      : item))
    setConfirmation(null)
    showToast('Note moved to Trash.')
  }

  function restoreNote(note) {
    setNotes((current) => current.map((item) => item.id === note.id
      ? { ...item, deletedAt: null, updatedAt: new Date().toISOString() }
      : item))
    showToast('Note restored.')
  }

  function permanentlyDelete(note) {
    setNotes((current) => current.filter((item) => item.id !== note.id))
    setConfirmation(null)
    showToast('Note permanently deleted.')
  }

  const liveNotes = useMemo(() => notes.filter((note) => !note.deletedAt), [notes])
  const trashNotes = useMemo(() => notes.filter((note) => note.deletedAt), [notes])

  const visibleNotes = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    let result = activeView === 'trash'
      ? trashNotes
      : activeView === 'pinned'
        ? liveNotes.filter((note) => note.pinned)
        : liveNotes

    if (activeView === 'recent') result = [...result].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    if (normalizedQuery) {
      result = result.filter((note) => `${note.title} ${note.content}`.toLocaleLowerCase().includes(normalizedQuery))
    }
    if (activeView !== 'recent') {
      result = [...result].sort((a, b) => {
        if (activeView === 'all' && a.pinned !== b.pinned) return a.pinned ? -1 : 1
        if (sort === 'oldest') return new Date(a.updatedAt) - new Date(b.updatedAt)
        if (sort === 'alphabetical') return a.title.localeCompare(b.title)
        return new Date(b.updatedAt) - new Date(a.updatedAt)
      })
    }
    return result
  }, [activeView, liveNotes, trashNotes, query, sort])

  const viewDetails = {
    all: { title: 'All notes', subtitle: 'A little space for all the things on your mind.', icon: LayoutGrid },
    pinned: { title: 'Pinned notes', subtitle: 'Your most important thoughts, close at hand.', icon: Pin },
    recent: { title: 'Recently updated', subtitle: 'Pick up right where you left off.', icon: Clock3 },
    trash: { title: 'Trash', subtitle: 'Notes stay here until you decide what comes next.', icon: Trash2 },
  }
  const currentView = viewDetails[activeView]
  const ViewIcon = currentView.icon

  function changeView(view) {
    setActiveView(view)
    setMobileMenuOpen(false)
    setQuery('')
  }

  return (
    <div className="app-shell">
      {mobileMenuOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} />}
      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); changeView('all') }}>
          <span className="brand-mark"><FileText size={19} strokeWidth={2.2} /></span>
          <span className="brand-name">note<span>flow</span></span>
        </a>
        <button className="new-note-button" onClick={openNewNote}>
          <Plus size={18} strokeWidth={2.4} /> <span>New note</span> <span className="shortcut">⌘ N</span>
        </button>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Notes navigation">
          <NavItem icon={LayoutGrid} label="All notes" count={liveNotes.length} active={activeView === 'all'} onClick={() => changeView('all')} />
          <NavItem icon={Pin} label="Pinned" count={liveNotes.filter((note) => note.pinned).length} active={activeView === 'pinned'} onClick={() => changeView('pinned')} />
          <NavItem icon={Clock3} label="Recently updated" active={activeView === 'recent'} onClick={() => changeView('recent')} />
        </nav>
        <div className="sidebar-label sidebar-label-lower">LIBRARY</div>
        <nav className="side-nav" aria-label="Library navigation">
          <NavItem icon={Trash2} label="Trash" count={trashNotes.length} active={activeView === 'trash'} onClick={() => changeView('trash')} />
        </nav>

        <div className="sidebar-bottom">
          <div className="storage-card">
            <div className="storage-icon"><Sparkles size={16} /></div>
            <div><strong>A little more clarity</strong><span>Your notes are saved on this device.</span></div>
          </div>
          <button className="theme-toggle" onClick={() => setTheme((value) => value === 'light' ? 'dark' : 'light')}>
            <span className="theme-label">{theme === 'light' ? <Sun size={16} /> : <Moon size={16} />}{theme === 'light' ? 'Light appearance' : 'Dark appearance'}</span>
            <span className={`switch ${theme === 'dark' ? 'switch-on' : ''}`}><span /></span>
          </button>
          <div className="profile-row">
            <div className="avatar">S</div>
            <div className="profile-copy"><strong>Sam Taylor</strong><span>Personal workspace</span></div>
            <MoreHorizontal size={19} className="profile-more" aria-hidden="true" />
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <button className="mobile-menu-button icon-button" aria-label="Open navigation" onClick={() => setMobileMenuOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{currentView.title}</strong></div>
          <div className="topbar-actions">
            <label className="search-box">
              <Search size={17} />
              <input ref={searchInputRef} aria-label="Search notes" placeholder="Search anything..." value={query} onChange={(event) => setQuery(event.target.value)} />
              {query ? <button className="search-clear" aria-label="Clear search" onClick={() => setQuery('')}><X size={15} /></button> : <kbd>⌘ K</kbd>}
            </label>
            <div className="topbar-avatar" aria-label="Sam Taylor profile">S</div>
          </div>
        </header>

        <section className="content-area">
          <div className="page-heading">
            <div className="page-title-group">
              <div className="eyebrow"><span className="eyebrow-dot" /> YOUR PERSONAL SPACE</div>
              <h1>{currentView.title}</h1>
              <p>{query ? `Showing results for “${query}”` : currentView.subtitle}</p>
            </div>
            {activeView !== 'trash' && (
              <button className="primary-button" onClick={openNewNote}><Plus size={18} strokeWidth={2.3} /> Create a note</button>
            )}
          </div>

          <div className="list-toolbar">
            <div className="notes-count">{activeView === 'trash' ? 'IN THE BIN' : 'YOUR COLLECTION'} <span>{visibleNotes.length.toString().padStart(2, '0')}</span></div>
            {activeView !== 'recent' && activeView !== 'trash' && (
              <div className="sort-wrap">
                <button className={`sort-button ${showSort ? 'sort-active' : ''}`} onClick={() => setShowSort((value) => !value)}>
                  <ArrowUpDown size={15} /><span>Sort: {sort === 'newest' ? 'Newest' : sort === 'oldest' ? 'Oldest' : 'A–Z'}</span><ChevronDown size={14} />
                </button>
                {showSort && (
                  <>
                    <button className="sort-dismiss" aria-label="Close sort options" onClick={() => setShowSort(false)} />
                    <div className="sort-menu">
                      {[['newest', 'Newest first', ArrowDown], ['oldest', 'Oldest first', ArrowUp], ['alphabetical', 'Alphabetical', ArrowUpDown]].map(([value, label, Icon]) => (
                        <button key={value} onClick={() => { setSort(value); setShowSort(false) }}>
                          <Icon size={15} />{label}{sort === value && <Check size={15} className="sort-check" />}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {activeView === 'trash' && trashNotes.length > 0 && (
              <button className="text-button danger-text" onClick={() => setConfirmation({ mode: 'empty' })}>Empty trash</button>
            )}
          </div>

          {visibleNotes.length ? (
            <div className="notes-grid">
              {visibleNotes.map((note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  isTrash={activeView === 'trash'}
                  onOpen={() => activeView === 'trash' ? undefined : openExistingNote(note)}
                  onPin={() => togglePin(note)}
                  onDelete={() => setConfirmation({ mode: activeView === 'trash' ? 'permanent' : 'trash', note })}
                  onRestore={() => restoreNote(note)}
                  onPermanentDelete={() => setConfirmation({ mode: 'permanent', note })}
                />
              ))}
            </div>
          ) : (
            <EmptyState view={activeView} searching={Boolean(query)} onCreate={openNewNote} onClearSearch={() => setQuery('')} />
          )}

          {visibleNotes.length > 0 && <div className="list-footer"><span>That’s everything for now.</span><span>Made for a clearer mind <span className="footer-heart">✳</span></span></div>}
        </section>
      </main>

      {editor && (
        <NoteEditor
          key={editor.id}
          initialNote={editor}
          onAutoSave={upsertNote}
          onSave={saveEditor}
          onClose={() => setEditor(null)}
        />
      )}
      {confirmation && (
        <ConfirmDialog
          confirmation={confirmation}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            if (confirmation.mode === 'trash') moveToTrash(confirmation.note)
            if (confirmation.mode === 'permanent') permanentlyDelete(confirmation.note)
            if (confirmation.mode === 'empty') {
              setNotes((current) => current.filter((note) => !note.deletedAt))
              setConfirmation(null)
              showToast('Trash emptied.')
            }
          }}
        />
      )}
      {toast && <div className={`toast toast-${toast.type}`} role="status"><CheckCircle2 size={18} /><span>{toast.message}</span><button aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button></div>}
    </div>
  )
}

function NavItem({ icon: Icon, label, count, active, onClick }) {
  return (
    <button className={`nav-item ${active ? 'nav-item-active' : ''}`} onClick={onClick}>
      <Icon size={17} strokeWidth={active ? 2 : 1.8} /><span>{label}</span>{count > 0 && <span className="nav-count">{count}</span>}
    </button>
  )
}

function NoteCard({ note, isTrash, onOpen, onPin, onDelete, onRestore, onPermanentDelete }) {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <article
      className={`note-card note-${note.color || 'default'} ${isTrash ? 'note-card-trash' : ''}`}
      onClick={onOpen}
      onKeyDown={(event) => { if (!isTrash && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onOpen() } }}
      tabIndex={isTrash ? undefined : 0}
      role={isTrash ? undefined : 'button'}
      aria-label={isTrash ? undefined : `Open note ${note.title || 'Untitled note'}`}
    >
      <div className="note-card-top">
        <span className={`note-type-mark mark-${note.color || 'default'}`}><FileText size={14} /></span>
        <div className="card-actions">
          {!isTrash && (
            <button className={`card-icon-button ${note.pinned ? 'is-pinned' : ''}`} aria-label={note.pinned ? 'Unpin note' : 'Pin note'} title={note.pinned ? 'Unpin note' : 'Pin note'} onClick={(event) => { event.stopPropagation(); onPin() }}>
              <Pin size={15} />
            </button>
          )}
          <div className="card-menu-wrap">
            <button className="card-icon-button" aria-label="More note actions" onClick={(event) => { event.stopPropagation(); setMenuOpen((value) => !value) }}><MoreHorizontal size={17} /></button>
            {menuOpen && (
              <>
                <button className="menu-dismiss" aria-label="Close note menu" onClick={(event) => { event.stopPropagation(); setMenuOpen(false) }} />
                <div className="card-menu" onClick={(event) => event.stopPropagation()}>
                  {isTrash ? (
                    <>
                      <button onClick={() => { setMenuOpen(false); onRestore() }}><Archive size={15} />Restore note</button>
                      <button className="menu-danger" onClick={() => { setMenuOpen(false); onPermanentDelete() }}><Trash2 size={15} />Delete permanently</button>
                    </>
                  ) : (
                    <button className="menu-danger" onClick={() => { setMenuOpen(false); onDelete() }}><Trash2 size={15} />Move to Trash</button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <h2>{note.title || 'Untitled note'}</h2>
      <p className="note-excerpt">{note.content || 'No additional details.'}</p>
      <div className="note-card-footer"><span><Clock3 size={13} />{noteDate(note.updatedAt)}</span>{note.pinned && !isTrash && <span className="pinned-label"><Pin size={12} />Pinned</span>}{isTrash && <span className="deleted-label">In Trash</span>}</div>
    </article>
  )
}

function EmptyState({ view, searching, onCreate, onClearSearch }) {
  const isTrash = view === 'trash'
  const isPinned = view === 'pinned'
  return (
    <div className="empty-state">
      <div className="empty-illustration">
        <div className="empty-orbit orbit-one" /><div className="empty-orbit orbit-two" />
        <div className="empty-note empty-note-back"><span /></div>
        <div className="empty-note empty-note-front"><FileText size={27} /><span /><span /><span /></div>
        <div className="empty-sparkle sparkle-one">✦</div><div className="empty-sparkle sparkle-two">✧</div>
      </div>
      <span className="empty-kicker">{searching ? 'A QUIET LITTLE CORNER' : isTrash ? 'ALL CLEAR' : isPinned ? 'SAVE YOUR FAVORITES' : 'A FRESH PAGE'}</span>
      <h2>{searching ? 'No notes found' : isTrash ? 'Nothing in the trash' : isPinned ? 'Nothing pinned just yet' : 'Your next big idea starts here'}</h2>
      <p>{searching ? 'Try another search. Your next great thought might be hiding under a different word.' : isTrash ? 'Notes you remove will find their way here. You can restore them anytime.' : isPinned ? 'Pin the notes you come back to, and they’ll be waiting right here.' : 'Capture a passing thought, plan your next move, or simply start with a blank page.'}</p>
      {searching ? <button className="secondary-button" onClick={onClearSearch}>Clear search</button> : !isTrash && !isPinned && <button className="primary-button empty-cta" onClick={onCreate}><Plus size={17} />Create your first note</button>}
    </div>
  )
}

function NoteEditor({ initialNote, onAutoSave, onSave, onClose }) {
  const [draft, setDraft] = useState(() => ({ ...initialNote }))
  const [saveState, setSaveState] = useState('saved')
  const titleRef = useRef(null)
  const autoSaveRef = useRef(onAutoSave)
  autoSaveRef.current = onAutoSave
  const hasContent = Boolean(draft.title.trim() || draft.content.trim())

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!hasContent) return
      setSaveState('saving')
      autoSaveRef.current(draft)
      setSaveState('saved')
    }, 500)
    return () => window.clearTimeout(timer)
  }, [draft, hasContent])

  useEffect(() => {
    const timer = window.setTimeout(() => titleRef.current?.focus(), 80)
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') onSave(draft)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [draft, onClose, onSave])

  function updateDraft(key, value) {
    setSaveState('saving')
    setDraft((current) => ({ ...current, [key]: value }))
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-heading">
        <div className="editor-header">
          <div className="editor-title"><span className="editor-icon"><FileText size={17} /></span><div><h2 id="editor-heading">{initialNote.isNew ? 'A new note' : 'Edit note'}</h2><span>{saveState === 'saving' ? 'Saving your changes…' : 'All changes saved'}</span></div></div>
          <button className="icon-button close-editor" aria-label="Close editor" onClick={onClose}><X size={19} /></button>
        </div>
        <div className="editor-fields">
          <input ref={titleRef} className="editor-input" aria-label="Note title" placeholder="Give your note a title" value={draft.title} maxLength={140} onChange={(event) => updateDraft('title', event.target.value)} />
          <textarea className="editor-textarea" aria-label="Note description" placeholder="Start writing…&#10;&#10;Ideas, plans, little reminders — it all belongs here." value={draft.content} maxLength={5000} onChange={(event) => updateDraft('content', event.target.value)} />
        </div>
        <div className="editor-bottom">
          <div className="color-control"><span>COLOR</span><div className="color-options">{NOTE_COLORS.map((color) => (
            <button key={color.value} className={`color-swatch swatch-${color.value} ${draft.color === color.value ? 'swatch-selected' : ''}`} aria-label={`Set ${color.name} note color`} aria-pressed={draft.color === color.value} onClick={() => updateDraft('color', color.value)}>{draft.color === color.value && <Check size={13} />}</button>
          ))}</div></div>
          <span className={`character-count ${draft.content.length > 4800 ? 'character-warning' : ''}`}>{draft.content.length.toLocaleString()} / 5,000</span>
        </div>
        <div className="editor-actions"><span className="autosave-note"><span className={`autosave-dot ${saveState}`} />Autosaves as you write</span><button className="primary-button save-button" onClick={() => onSave(draft)}>Save note <span>⌘ ↵</span></button></div>
      </section>
    </div>
  )
}

function ConfirmDialog({ confirmation, onCancel, onConfirm }) {
  const isEmpty = confirmation.mode === 'empty'
  const isPermanent = confirmation.mode === 'permanent' || isEmpty
  const title = isEmpty ? 'Empty the trash?' : isPermanent ? 'Delete this note forever?' : 'Move this note to Trash?'
  const description = isEmpty
    ? 'Every note in Trash will be permanently deleted. There’s no way to undo this.'
    : isPermanent
      ? 'This note will be deleted permanently and can’t be recovered.'
      : 'You can bring this note back anytime from your Trash.'
  return (
    <div className="modal-backdrop confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
      <section className="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className={`confirm-icon ${isPermanent ? 'confirm-icon-danger' : ''}`}><Trash2 size={20} /></div>
        <h2 id="confirm-title">{title}</h2><p>{description}</p>
        <div className="confirm-actions"><button className="secondary-button" onClick={onCancel}>Keep it</button><button className="primary-button confirm-delete" onClick={onConfirm}>{isPermanent ? 'Delete forever' : 'Move to Trash'}</button></div>
      </section>
    </div>
  )
}

export default App
