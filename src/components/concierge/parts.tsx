import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from 'react'
import type { Turn } from './ask'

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
 * `partial` is the answer still streaming, `interim` what the visitor is saying
 * right now. With nothing to show it renders `empty` instead, so the panel
 * never collapses to a blank box.
 */
export function Transcript({
  messages,
  partial = '',
  interim = '',
  empty,
}: {
  messages: Turn[]
  partial?: string
  interim?: string
  empty?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)

  // Keep the newest words in view as they arrive.
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight })
  }, [messages, partial, interim])

  const nothing = !messages.length && !partial && !interim

  return (
    <div className="cg-log" ref={ref} role="log" aria-live="polite" aria-label="Transcript">
      {messages.map((m, i) => (
        <div key={i} className={`cg-msg cg-msg-${m.role}`}>
          <span className="cg-who">{m.role === 'user' ? 'You' : 'Agent'}</span>
          <p>{m.content}</p>
        </div>
      ))}
      {partial && (
        <div className="cg-msg cg-msg-assistant cg-caret">
          <span className="cg-who">Agent</span>
          <p>{partial}</p>
        </div>
      )}
      {interim && <p className="cg-interim">{interim}</p>}
      {nothing && empty}
    </div>
  )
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

/** A typed question. Present on every screen, because not everyone can or wants to talk. */
export function AskForm({
  onAsk,
  busy = false,
  autoFocus = false,
}: {
  onAsk: (question: string) => void
  busy?: boolean
  autoFocus?: boolean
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
        <button className="btn" type="submit" disabled={busy || !draft.trim()}>
          <span>{busy ? 'Sending' : 'Send'}</span>
          <SendIcon />
        </button>
      </div>
    </form>
  )
}
