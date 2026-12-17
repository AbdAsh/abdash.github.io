import { useCallback, useEffect, useRef, useState } from 'react'
import Concierge, { type ConciergeApi, type ConciergeStatus } from './Concierge'
import { Avatar, CloseIcon, MicIcon } from './parts'
import { primeAudio } from './speak'
import './assistant.css'

/** The strings it needs from the page's tables (src/i18n), and English until it has read them. */
const STRINGS = {
  'as.open': 'Talk to Abdulrahman’s AI',
  'as.close': 'Close the conversation',
  'as.hint': 'Hi, I’m Abdulrahman’s AI. Ask me about his work.',
  'as.dismiss': 'Dismiss',
  'iv.english': 'The agent answers in English.',
}
type Key = keyof typeof STRINGS

/**
 * The page's language and its strings. The page embeds both languages' tables
 * and can switch language in place, rewriting `<html lang>`; this follows it.
 */
function useStrings(): { lang: string; s: (key: Key) => string } {
  const [lang, setLang] = useState('en')
  const [tables, setTables] = useState<Record<string, Record<string, string>> | null>(null)
  useEffect(() => {
    const root = document.documentElement
    try {
      setTables(JSON.parse(document.getElementById('i18n')?.textContent ?? 'null'))
    } catch {
      // No tables: English it is.
    }
    const read = () => setLang(root.lang || 'en')
    read()
    const watch = new MutationObserver(read)
    watch.observe(root, { attributes: true, attributeFilter: ['lang'] })
    return () => watch.disconnect()
  }, [])
  const s = (key: Key) => (tables?.[lang]?.[key] ?? STRINGS[key]).replace(/<[^>]+>/g, '')
  return { lang, s }
}

/** What the Interview card and other buttons on the page ask for. */
type OpenMode = 'voice' | 'text'

declare global {
  interface Window {
    /** A request to open made before the assistant was on the page. */
    __assistantOpen?: OpenMode
  }
}

const HINT_KEY = 'assistant-hint'
const HINT_AFTER_MS = 6000
const HINT_FOR_MS = 14000

/**
 * The voice agent, in the corner of every page.
 *
 * A round launcher with the agent's face opens a panel with the conversation;
 * on a phone the panel rises from the bottom. The face's ring shows what the
 * agent is doing even with the panel closed. Closing the panel turns the
 * microphone off and keeps the conversation.
 *
 * Buttons elsewhere on the page open it with an `assistant:open` event, whose
 * detail says whether to start talking. One pressed before this has loaded
 * leaves its request in `window.__assistantOpen`, which is taken up on arrival.
 */
export default function Assistant() {
  const { lang, s } = useStrings()
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [hint, setHint] = useState(false)
  const [status, setStatus] = useState<ConciergeStatus>({ screen: 'idle', state: 'idle' })
  const api = useRef<ConciergeApi>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  /** The field takes focus once the panel has opened: before that it is inert. */
  const focusOnOpen = useRef(false)

  const show = useCallback((mode?: OpenMode) => {
    // Still inside the visitor's click: the page may start sound now, and not later.
    if (mode === 'voice') primeAudio()
    setHint(false)
    if (mode === 'voice') {
      focusOnOpen.current = false
      api.current?.startVoice()
    } else if (panel.current?.inert === false) {
      // Already open: nothing will change to set the focus off.
      api.current?.focusInput()
    } else {
      focusOnOpen.current = true
    }
    setOpen(true)
  }, [])

  useEffect(() => {
    if (!open || !focusOnOpen.current) return
    focusOnOpen.current = false
    api.current?.focusInput()
  }, [open])

  /** Hides the panel. The conversation stays; the microphone goes off. */
  const close = useCallback(() => {
    api.current?.pause()
    setOpen(false)
    launcher.current?.focus()
  }, [])

  /** Hides the panel once the panel has ended the conversation. */
  const hide = useCallback(() => {
    setOpen(false)
    launcher.current?.focus()
  }, [])

  useEffect(() => {
    setReady(true)
    const onOpen = (e: Event) => {
      window.__assistantOpen = undefined
      show((e as CustomEvent<{ mode?: OpenMode }>).detail?.mode)
    }
    window.addEventListener('assistant:open', onOpen)
    const early = window.__assistantOpen
    if (early) {
      window.__assistantOpen = undefined
      show(early)
    }
    return () => window.removeEventListener('assistant:open', onOpen)
  }, [show])

  // Introduce the agent once a visit, a few seconds in, unless the visitor has
  // already found it.
  useEffect(() => {
    let seen = true
    try {
      seen = sessionStorage.getItem(HINT_KEY) === '1'
    } catch {
      // Storage refused: introduce it anyway.
      seen = false
    }
    if (seen) return
    const appear = setTimeout(() => {
      try {
        sessionStorage.setItem(HINT_KEY, '1')
      } catch {
        // Nothing to remember it in.
      }
      setHint(true)
    }, HINT_AFTER_MS)
    return () => clearTimeout(appear)
  }, [])

  useEffect(() => {
    if (!hint) return
    const gone = setTimeout(() => setHint(false), HINT_FOR_MS)
    return () => clearTimeout(gone)
  }, [hint])

  // Escape closes the panel when focus is in it.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panel.current?.contains(document.activeElement)) close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, close])

  const live = status.screen === 'voice'
  const state = live ? status.state : 'idle'

  return (
    <div className="as" data-ready={ready || undefined} data-open={open || undefined} data-state={state}>
      {hint && !open && (
        <div className="as-hint" role="status">
          <button type="button" className="as-hint__go" onClick={() => show()}>
            {s('as.hint')}
          </button>
          <button type="button" className="as-hint__x" onClick={() => setHint(false)} aria-label={s('as.dismiss')}>
            <CloseIcon />
          </button>
        </div>
      )}

      <div
        className="as-panel"
        id="as-panel"
        ref={panel}
        role="dialog"
        aria-modal="false"
        aria-labelledby="cg-title"
        inert={!open}
        lang="en"
        dir="ltr"
      >
        <Concierge
          apiRef={api}
          onStatus={setStatus}
          onMinimize={close}
          onClose={hide}
          note={lang === 'en' ? undefined : { text: s('iv.english'), lang }}
        />
      </div>

      <button
        type="button"
        className="as-launch"
        ref={launcher}
        aria-expanded={open}
        aria-controls="as-panel"
        aria-label={open ? s('as.close') : s('as.open')}
        onClick={() => (open ? close() : show())}
      >
        <Avatar size={88} state={state} />
        <span className="as-badge" data-live={live || undefined} aria-hidden="true">
          {open ? <CloseIcon /> : <MicIcon />}
        </span>
      </button>
    </div>
  )
}
