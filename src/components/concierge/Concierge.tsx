import { useCallback, useEffect, useRef, useState } from 'react'
import { askConcierge, ConciergeError, type Turn } from './ask'
import { createVoiceLoop, isSpeechSupported, type VoiceLoop, type VoiceState } from './voice'
import TextFallback from './TextFallback'
import { AskForm, Chips, MicIcon, Transcript, Wave } from './parts'
import { suggestions } from '../../data/site'
import './concierge.css'

/** Sessions are capped so an open tab cannot hold a microphone open all day. */
const SESSION_MS = 5 * 60 * 1000
/** The countdown only appears near the end — a timer running the whole time
 *  makes a conversation feel like an exam. */
const WARN_MS = 60 * 1000

const STATUS: Record<VoiceState, string> = {
  idle: 'Ready',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
}

type Screen = 'idle' | 'voice' | 'text'

/**
 * The voice agent's panel.
 *
 * One frame for all three screens, so nothing jumps when a visitor starts
 * talking or switches to typing: a title bar with the agent's state, the
 * transcript, the prepared questions, a typed-question form, and a footer with
 * the privacy note and whatever the current screen can do next.
 *
 * A question, prepared or typed, always works. Before a session it is answered
 * in writing; during a voice session it goes through the same turn machinery as
 * speech. The microphone starts from its own button and nowhere else.
 */
export default function Concierge() {
  const [screen, setScreen] = useState<Screen>('idle')
  const [supported, setSupported] = useState(false)
  const [messages, setMessages] = useState<Turn[]>([])
  const [pending, setPending] = useState<string | undefined>()

  const [state, setState] = useState<VoiceState>('idle')
  const [interim, setInterim] = useState('')
  const [partial, setPartial] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [remainingMs, setRemainingMs] = useState(SESSION_MS)

  const loopRef = useRef<VoiceLoop | null>(null)
  const historyRef = useRef<Turn[]>([])
  historyRef.current = messages
  const partialRef = useRef('')
  partialRef.current = partial

  // Feature detection has to wait for the client; on the server there is no
  // window, and rendering "unsupported" into the static HTML would be wrong for
  // most visitors.
  useEffect(() => setSupported(isSpeechSupported()), [])

  const endVoice = useCallback(() => {
    loopRef.current?.stop()
    loopRef.current = null
    setInterim('')
    setPartial('')
    setState('idle')
  }, [])

  // Stop the microphone if the component goes away for any reason — a
  // navigation, a hot reload. Nothing should outlive the widget.
  useEffect(() => () => endVoice(), [endVoice])

  /**
   * The browser refused the microphone.
   *
   * The loop stops itself when that happens, and with it the voice screen is
   * dead: its form and its prepared questions talk to a loop that no longer
   * listens or answers, and an answer that was on its way is dropped. So the
   * panel moves to the typed screen, where everything works, and takes an
   * unanswered question along to be asked there.
   */
  const micRefused = useCallback(() => {
    const last = historyRef.current.at(-1)
    const unanswered = last?.role === 'user' ? last.content : undefined
    endVoice()
    // The typed screen adds the question back when it asks it.
    if (unanswered) setMessages((prev) => (prev.at(-1)?.role === 'user' ? prev.slice(0, -1) : prev))
    setPending(unanswered)
    setError(
      'The microphone is blocked for this site, so this carries on in writing. Allow it in your browser if you would rather talk.',
    )
    setScreen('text')
  }, [endVoice])

  const startVoice = useCallback(
    () => {
      setError(null)
      // A question handed to the typed screen earlier has been asked; without
      // this it would be asked again on the way back from voice.
      setPending(undefined)
      setScreen('voice')
      setRemainingMs(SESSION_MS)

      let answer = ''
      const loop = createVoiceLoop({
        ask: (question) => {
          answer = ''
          setInterim('')
          setMessages((prev) => [...prev, { role: 'user', content: question }])
          return askConcierge(question, historyRef.current)
        },
        onAnswerToken: (token) => {
          answer += token
          setPartial(answer)
        },
        onError: (e) => {
          if (e instanceof Error && /not-allowed/.test(e.message)) return micRefused()
          setError(
            e instanceof ConciergeError
              ? e.friendly
              : 'Something went wrong. You can keep going, or type your question instead.',
          )
        },
      })

      loop.onState((next) => {
        setState(next)
        // The answer is complete once the loop returns to listening.
        if (next === 'listening' && answer.trim()) {
          const done = answer.trim()
          answer = ''
          setPartial('')
          setMessages((prev) =>
            prev.at(-1)?.content === done ? prev : [...prev, { role: 'assistant', content: done }],
          )
        }
      })
      loop.onTranscript((text, final) => setInterim(final ? '' : text))

      loopRef.current = loop
      try {
        loop.start()
      } catch {
        loopRef.current = null
        setError('I could not start the microphone. Type your question instead.')
        setScreen('text')
      }
    },
    [micRefused],
  )

  /**
   * A question asked before any session is answered in writing, whatever the
   * browser can do. Choosing a question is not asking to be listened to:
   * starting the microphone for it put a permission prompt in front of someone
   * who only wanted to read an answer, and where the microphone was blocked the
   * question was sent and its answer never shown.
   */
  const startWith = (question: string) => {
    setError(null)
    setPending(question)
    setScreen('text')
  }

  /**
   * Leave voice for typing, keeping the conversation. An answer still being
   * spoken has not been added to the transcript yet (that happens when the loop
   * goes back to listening), so it is kept here; otherwise the typed screen
   * would open on a question with no answer under it.
   */
  const toTyping = () => {
    const spoken = partialRef.current.trim()
    endVoice()
    if (spoken) setMessages((prev) => [...prev, { role: 'assistant', content: spoken }])
    setPending(undefined)
    setScreen('text')
  }

  /** Back to the start. The pending question goes too, or the next session would ask it again. */
  const end = () => {
    endVoice()
    setScreen('idle')
    setMessages([])
    setPending(undefined)
    setError(null)
  }

  // Session cap.
  useEffect(() => {
    if (screen !== 'voice') return
    const deadline = Date.now() + SESSION_MS
    const tick = setInterval(() => {
      const left = deadline - Date.now()
      setRemainingMs(left)
      if (left <= 0) {
        toTyping()
        setError('That is five minutes: the voice session has ended. You can keep going by typing.')
      }
    }, 1000)
    return () => clearInterval(tick)
    // toTyping is left out on purpose: it only touches refs and state setters,
    // and listing it would restart the five minutes on every render.
  }, [screen])

  const showTimer = screen === 'voice' && remainingMs <= WARN_MS
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const status = screen === 'voice' ? STATUS[state] : screen === 'text' ? 'Typed' : STATUS.idle

  return (
    <section className="cg" aria-labelledby="cg-title">
      <header className="cg-top">
        <h3 className="cg-title" id="cg-title">
          <MicIcon />
          Interview my AI
        </h3>
        <p className="cg-state" data-state={screen === 'voice' ? state : 'idle'}>
          <Wave />
          {status}
        </p>
      </header>

      {/* The typed screen shows its own errors, beside the turn that caused them. */}
      {error && (
        <div className="cg-alert" role="alert">
          {error}
        </div>
      )}

      {screen === 'idle' && (
        <>
          <div className="cg-log">
            <p className="cg-intro">
              {supported
                ? 'Ask about his experience out loud. It answers from his CV, this site, and his project write-ups, and you can talk over it.'
                : 'Ask about his experience. It answers from his CV, this site, and his project write-ups.'}
            </p>
            {supported && (
              <button type="button" className="btn cg-start" onClick={() => startVoice()}>
                <MicIcon />
                <span>Start talking</span>
              </button>
            )}
          </div>
          <Chips items={suggestions} onPick={startWith} />
          <AskForm onAsk={startWith} />
        </>
      )}

      {screen === 'voice' && (
        <>
          <Transcript
            messages={messages}
            partial={partial}
            interim={interim}
            empty={<p className="cg-intro">Go ahead, ask about his experience. You can interrupt at any time.</p>}
          />
          <Chips items={suggestions} onPick={(q) => loopRef.current?.sendText(q)} />
          <AskForm onAsk={(q) => loopRef.current?.sendText(q)} />
        </>
      )}

      {screen === 'text' && (
        <TextFallback
          messages={messages}
          setMessages={setMessages}
          suggestions={suggestions}
          autoFocus
          initialQuestion={pending}
        />
      )}

      <footer className="cg-foot">
        <PrivacyNote voice={supported && screen !== 'text'} missing={!supported && screen === 'text'} />
        {screen !== 'idle' && (
          <div className="cg-actions">
            {showTimer && (
              <span className="cg-timer" role="timer">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} left
              </span>
            )}
            {screen === 'voice' && (
              <button type="button" className="btn btn--line btn--sm" onClick={toTyping}>
                Type instead
              </button>
            )}
            {screen === 'text' && supported && (
              <button type="button" className="btn btn--line btn--sm" onClick={() => startVoice()}>
                Switch to voice
              </button>
            )}
            <button type="button" className="btn btn--line btn--sm" onClick={end}>
              {screen === 'voice' ? 'End call' : 'End'}
            </button>
          </div>
        )}
      </footer>
    </section>
  )
}

/**
 * The honest cost of free transport.
 *
 * Chromium's SpeechRecognition is not on-device: it streams microphone audio to
 * Google's servers. A visitor pressing a microphone button on a personal site
 * deserves to be told that before they speak, not in a policy page.
 */
function PrivacyNote({ voice, missing }: { voice: boolean; missing: boolean }) {
  return (
    <p className="cg-note">
      {missing &&
        'This browser has no speech recognition, so the voice loop is unavailable here. It works in Chrome and Edge. '}
      {voice &&
        'Speech recognition runs through your browser’s provider: in Chrome and Edge that means audio is sent to Google. Speech output is generated on your device. '}
      Questions go to a server function that answers from a fixed dossier. No conversation is
      stored, here or anywhere else.
    </p>
  )
}
