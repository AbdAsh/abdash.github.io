import { useCallback, useEffect, useRef, useState } from 'react'
import { askConcierge, ConciergeError, type Turn } from './ask'
import { AskForm, Chips, Transcript } from './parts'

/**
 * The typed concierge.
 *
 * Reached two ways: automatically when the browser has no SpeechRecognition
 * (Safari and Firefox, which is most of the non-Chromium web), and by choice
 * from the voice panel's toggle for anyone who cannot talk out loud right now.
 * It is the same endpoint and the same agent — only the transport differs.
 */
export default function TextFallback({
  messages,
  setMessages,
  suggestions,
  autoFocus = false,
  initialQuestion,
}: {
  messages: Turn[]
  setMessages: (update: (prev: Turn[]) => Turn[]) => void
  suggestions: readonly string[]
  autoFocus?: boolean
  initialQuestion?: string
}) {
  const [partial, setPartial] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const historyRef = useRef<Turn[]>(messages)
  historyRef.current = messages

  // "End" unmounts this panel while an answer may still be streaming. Without
  // this guard the answer landed in the conversation that had just been cleared.
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const ask = useCallback(
    async (question: string) => {
      setError(null)
      setBusy(true)
      setMessages((prev) => [...prev, { role: 'user', content: question }])

      let answer = ''
      try {
        for await (const token of askConcierge(question, historyRef.current)) {
          if (!alive.current) return
          answer += token
          setPartial(answer)
        }
        if (answer.trim() && alive.current) {
          setMessages((prev) => [...prev, { role: 'assistant', content: answer.trim() }])
        }
      } catch (e) {
        if (!alive.current) return
        setError(
          e instanceof ConciergeError ? e.friendly : 'Something went wrong. Try again in a moment.',
        )
      } finally {
        if (alive.current) {
          setPartial('')
          setBusy(false)
        }
      }
    },
    [setMessages],
  )

  // Fire a question the visitor chose before this panel existed (a prepared
  // question or a typed one on the idle card), exactly once.
  const fired = useRef(false)
  useEffect(() => {
    if (initialQuestion && !fired.current) {
      fired.current = true
      void ask(initialQuestion)
    }
  }, [initialQuestion, ask])

  return (
    <>
      {error && (
        <div className="cg-alert" role="alert">
          {error}
        </div>
      )}

      <Transcript
        messages={messages}
        partial={partial}
        empty={
          <p className="cg-intro">
            Ask about his experience. It answers from his CV, this site, and his project write-ups.
          </p>
        }
      />
      <Chips items={suggestions} onPick={(q) => void ask(q)} disabled={busy} />
      <AskForm onAsk={(q) => void ask(q)} busy={busy} autoFocus={autoFocus} />
    </>
  )
}
