import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type SubmitEvent } from 'react'
import type { Turn } from './ask'
import type { VoiceState } from './voice'

/**
 * The pieces of the agent's panel that the voice screen and the typed screen
 * both draw: the transcript, the prepared questions and the question form.
 *
 * They hold no conversation state. Whoever renders them decides what a question
 * does: start a voice session, go through the running voice loop, or be sent as
 * a typed turn.
 */

/* Icons: Lucide, the family the rest of the page uses. Decorative, so hidden from assistive technology. */

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

export function MicIcon() {
  return (
    <Glyph>
      <path d="M12 19v3" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <rect x="9" y="2" width="6" height="13" rx="3" />
    </Glyph>
  )
}

export function SendIcon() {
  return (
    <Glyph>
      <path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z" />
      <path d="M20.7 3.3 9.34 14.66" />
    </Glyph>
  )
}

export function MinimizeIcon() {
  return (
    <Glyph>
      <path d="M5 12h14" />
    </Glyph>
  )
}

export function CloseIcon() {
  return (
    <Glyph>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Glyph>
  )
}

/**
 * The agent's face: an illustration of Abdulrahman, with a ring that shows what
 * the agent is doing. The ring pulses while it listens, turns while it thinks,
 * and swells with the voice while it speaks (the voice sets `--level` on an
 * ancestor). Decorative: the state is also said in words beside it.
 */
export function Avatar({ size, state = 'idle' }: { size: number; state?: VoiceState }) {
  return (
    <span className="cg-face" data-state={state} style={{ '--face': `${size}px` } as CSSProperties} aria-hidden="true">
      <img
        src="/avatar-192.webp"
        srcSet="/avatar-192.webp 192w, /avatar-384.webp 384w"
        sizes={`${size}px`}
        width={size}
        height={size}
        alt=""
        decoding="async"
      />
    </span>
  )
}

/** The twelve bars beside the agent's state. They move only while it is speaking. */
export function Wave() {
  return (
    <span className="cg-wave" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  )
}

/**
 * The conversation so far.
 *
 * `partial` is the answer still coming, `interim` what the visitor is saying
 * right now. `live` keeps a bubble for the agent's answer while it thinks and
 * speaks, so the conversation does not jump when the first words arrive. With
 * `pace`, an answer is typed out at reading speed instead of landing all at
 * once, as the network delivers it (a whole answer in well under a second).
 * With nothing to show it renders `empty` instead, so the panel never
 * collapses to a blank box.
 *
 * The answer being written and the message it becomes are the same element:
 * both are in one list, keyed by the place the message will take, so it
 * carries on typing out across the moment it is finished. (Keys only match
 * within one list: rendered beside the list, the finished answer was a new
 * element and typed itself out again from nothing.)
 */
export function Transcript({
  messages,
  partial = '',
  interim = '',
  empty,
  live = false,
  pace = false,
}: {
  messages: Turn[]
  partial?: string
  interim?: string
  empty?: ReactNode
  live?: boolean
  pace?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  /** Whether the visitor has scrolled up to read, in which case the log stays put. */
  const pinned = useRef(true)
  /** Messages already in the conversation when this was first shown. Anything
   *  after them arrived while it was on screen, and is typed out. A cleared
   *  conversation starts the count again. */
  const before = useRef(messages.length)
  if (messages.length < before.current) before.current = messages.length

  // Keep the newest words in view as they arrive, including words typed out
  // after the last render.
  useEffect(() => {
    const log = ref.current
    if (!log) return
    const follow = () => {
      if (pinned.current) log.scrollTo({ top: log.scrollHeight })
    }
    const onScroll = () => {
      pinned.current = log.scrollHeight - log.scrollTop - log.clientHeight < 24
    }
    follow()
    const watch = new MutationObserver(follow)
    watch.observe(log, { childList: true, subtree: true, characterData: true })
    log.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      watch.disconnect()
      log.removeEventListener('scroll', onScroll)
    }
  }, [])

  const showLive = live || Boolean(partial)
  const nothing = !messages.length && !showLive && !interim

  return (
    <div
      className="cg-log"
      ref={ref}
      role="log"
      aria-live="polite"
      aria-busy={showLive || undefined}
      aria-label="Transcript"
    >
      {[
        ...messages.map((m, i) => (
          <Message key={i} role={m.role} text={m.content} pace={pace} fresh={i >= before.current} />
        )),
        ...(showLive
          ? [<Message key={messages.length} role="assistant" text={partial} pace={pace} fresh live />]
          : []),
      ]}
      {interim && <p className="cg-interim">{interim}</p>}
      {nothing && empty}
    </div>
  )
}

function Message({
  role,
  text,
  pace,
  fresh,
  live = false,
}: {
  role: Turn['role']
  text: string
  pace: boolean
  /** It arrived while the transcript was on screen. */
  fresh: boolean
  live?: boolean
}) {
  const shown = useTypedOut(text, pace && role === 'assistant', fresh)
  const typing = shown.length < text.length
  return (
    <div className={`cg-msg cg-msg-${role}${live || typing ? ' cg-caret' : ''}`}>
      <span className="cg-who">{role === 'user' ? 'You' : 'Agent'}</span>
      {shown ? (
        <p>{shown}</p>
      ) : (
        <p className="cg-dots" aria-label="Thinking">
          <i />
          <i />
          <i />
        </p>
      )}
    </div>
  )
}

/** Characters a tick, and how often it ticks: about 60 a second, faster when far behind. */
const TYPE_TICK_MS = 33
const reducedMotion = () =>
  typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduced'

/**
 * `text`, typed out from where it was when this element first showed it. Only
 * text that arrives while it is on screen is typed out: a message from earlier
 * in the conversation is shown whole.
 */
function useTypedOut(text: string, enabled: boolean, fresh: boolean): string {
  const [count, setCount] = useState(() => (enabled && fresh && !reducedMotion() ? 0 : text.length))
  const shownRef = useRef('')
  // A different message in this place: start it from the beginning.
  const restart = enabled && !text.startsWith(shownRef.current)
  const at = restart ? 0 : Math.min(count, text.length)

  useEffect(() => {
    if (restart) setCount(0)
  }, [restart])

  useEffect(() => {
    if (!enabled || at >= text.length) return
    if (reducedMotion()) {
      setCount(text.length)
      return
    }
    const timer = setInterval(() => {
      setCount((c) => {
        const behind = text.length - c
        return behind <= 0 ? c : c + Math.max(2, Math.ceil(behind / 24))
      })
    }, TYPE_TICK_MS)
    return () => clearInterval(timer)
  }, [enabled, at, text.length])

  const shown = enabled ? text.slice(0, at) : text
  shownRef.current = shown
  return shown
}

/** The prepared questions. One press asks one. */
export function Chips({
  items,
  onPick,
  disabled = false,
}: {
  items: readonly string[]
  onPick: (question: string) => void
  disabled?: boolean
}) {
  const label = useId()
  return (
    <div className="cg-ask">
      <span className="cg-label" id={label}>
        Prepared questions
      </span>
      <div className="cg-chips" role="group" aria-labelledby={label}>
        {items.map((q) => (
          <button key={q} type="button" className="cg-chip" onClick={() => onPick(q)} disabled={disabled}>
            {q}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The microphone, beside the question field: on to talk, off to carry on in writing. */
export interface MicToggle {
  on: boolean
  toggle: () => void
}

/**
 * A typed question. Present on every screen, because not everyone can or wants
 * to talk. Where the page can listen, the microphone sits beside it.
 */
export function AskForm({
  onAsk,
  busy = false,
  autoFocus = false,
  mic,
}: {
  onAsk: (question: string) => void
  busy?: boolean
  autoFocus?: boolean
  mic?: MicToggle
}) {
  const [draft, setDraft] = useState('')
  const input = useId()

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const question = draft.trim()
    if (!question || busy) return
    setDraft('')
    onAsk(question)
  }

  return (
    <form className="cg-ask" onSubmit={submit} autoComplete="off">
      <label className="cg-label" htmlFor={input}>
        Or type a question
      </label>
      <div className="cg-form">
        <input
          id={input}
          className="cg-input"
          type="text"
          dir="auto"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about his experience"
          maxLength={500}
          autoFocus={autoFocus}
          disabled={busy}
        />
        {mic && (
          <button
            type="button"
            className="cg-mic"
            aria-pressed={mic.on}
            aria-label={mic.on ? 'Turn the microphone off and carry on in writing' : 'Talk instead of typing'}
            title={mic.on ? 'Microphone on' : 'Talk'}
            onClick={mic.toggle}
          >
            <MicIcon />
          </button>
        )}
        <button className="btn" type="submit" disabled={busy || !draft.trim()}>
          <span>{busy ? 'Sending' : 'Send'}</span>
          <SendIcon />
        </button>
      </div>
    </form>
  )
}
