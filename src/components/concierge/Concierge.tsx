import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { askConcierge, ConciergeError, type Turn } from './ask'
import {
  createBrowserRecognition,
  createBrowserSynthesis,
  createVoiceLoop,
  isSpeechSupported,
  RecognitionError,
  speechOutput,
  type VoiceLoop,
  type VoiceState,
  type VoiceTrace,
} from './voice'
import { createHostedRecognition, openMicrophone } from './listen'
import { createNaturalSynthesis, primeAudio, speakingLevel, type SpeakCode } from './speak'
import { micErrorCode, openCleanMicrophone, type CleanMicrophone } from './mic'
import TextFallback from './TextFallback'
import { AskForm, Avatar, Chips, CloseIcon, MicIcon, Transcript, Wave } from './parts'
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

export type Screen = 'idle' | 'voice' | 'text'

/** What the panel is doing, for the launcher outside it. */
export interface ConciergeStatus {
  screen: Screen
  state: VoiceState
}

/** What the launcher and the Interview card can ask of the panel. */
export interface ConciergeApi {
  /** Start a voice session. Call it from the visitor's click, so the page may play sound. */
  startVoice(): void
  /** Put the cursor in the question field. */
  focusInput(): void
  /** The panel is being closed: the microphone goes off, the conversation stays. */
  pause(): void
}

/** Why a voice session ended on the typed screen, said to the visitor. */
const WHY_TYPED = {
  blocked:
    'The microphone is blocked for this site, so this carries on in writing. Allow it in your browser if you would rather talk.',
  missing: 'No microphone was found, so this carries on in writing.',
  unreachable:
    'Speech recognition could not reach its service from this network, so this carries on in writing.',
  limit: 'Voice has reached its limit for now, so this carries on in writing.',
  unavailable: 'Speech recognition is not responding in this browser, so this carries on in writing.',
} as const

/** Whose voice says the answers: ElevenLabs', or the browser's, and why. */
type VoiceOut = { which: 'natural' | 'browser'; why?: SpeakCode }

/**
 * For tuning the loop against a real microphone. With
 * `localStorage.setItem('voice-trace', '1')`, everything the recogniser reports
 * and what the loop made of it is kept in `window.__voiceTrace` and logged.
 */
function tracer(): ((entry: VoiceTrace) => void) | undefined {
  try {
    if (window.localStorage.getItem('voice-trace') !== '1') return undefined
  } catch {
    return undefined
  }
  const log: unknown[] = ((window as unknown as { __voiceTrace?: unknown[] }).__voiceTrace ??= [])
  return (entry) => {
    log.push({ at: Math.round(performance.now()), ...entry })
    console.debug('[voice]', entry.state, entry.verdict, JSON.stringify(entry.heard), entry.kept ?? '')
  }
}

/**
 * The voice agent's panel.
 *
 * One frame for all three screens, so nothing jumps when a visitor starts
 * talking or switches to typing: a title bar with the agent's face and state,
 * the transcript, the prepared questions, a typed-question form, and a footer
 * with the privacy note and whatever the current screen can do next.
 *
 * A question, prepared or typed, always works. Before a session it is answered
 * in writing; during a voice session it goes through the same turn machinery as
 * speech. The microphone starts from its own button and nowhere else.
 *
 * It lives in the floating assistant (Assistant.tsx), which opens and closes it
 * and shows its state on the launcher.
 */
export default function Concierge({
  apiRef,
  onStatus,
  onClose,
  note,
}: {
  apiRef?: Ref<ConciergeApi>
  onStatus?: (status: ConciergeStatus) => void
  onClose?: () => void
  /** A line under the title, in the page's language: that the agent answers in English. */
  note?: { text: string; lang: string }
}) {
  const [screen, setScreen] = useState<Screen>('idle')
  const [supported, setSupported] = useState(false)
  const [messages, setMessages] = useState<Turn[]>([])
  const [pending, setPending] = useState<string | undefined>()

  /** Where the browser's own voice would make speech: what the privacy note may say. */
  const [output, setOutput] = useState<ReturnType<typeof speechOutput>>('none')
  /** Whose voice has been saying the answers this session. */
  const [voiceOut, setVoiceOut] = useState<VoiceOut | null>(null)
  /** Whether the voice session moved to hosted listening, which the note has to say. */
  const [hosted, setHosted] = useState(false)
  /** The microphone is being opened: the browser may be asking the visitor. */
  const [starting, setStarting] = useState(false)

  const [state, setState] = useState<VoiceState>('idle')
  const [interim, setInterim] = useState('')
  /** As much of the answer as has been said aloud. */
  const [partial, setPartial] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [remainingMs, setRemainingMs] = useState(SESSION_MS)

  const rootRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLDivElement>(null)
  const loopRef = useRef<VoiceLoop | null>(null)
  const micRef = useRef<CleanMicrophone | null>(null)
  /** Counts voice sessions, so a microphone that opens after its session ended is let go. */
  const sessionRef = useRef(0)
  const historyRef = useRef<Turn[]>([])
  historyRef.current = messages
  /**
   * Adds turns to the conversation during a voice session.
   *
   * The ref is brought up to date here and not on the next render, because a
   * question can follow an answer within the same tick (an answer cut short by
   * a typed question) and has to be sent with that answer in its history.
   */
  const append = useCallback((...turns: Turn[]) => {
    if (turns.length === 0) return
    historyRef.current = [...historyRef.current, ...turns]
    setMessages(historyRef.current)
  }, [])
  /** The whole of the answer the voice screen is on, said or not yet said. */
  const answerRef = useRef('')
  /** What the typed screen is showing of an answer that has not finished arriving. */
  const typedPartialRef = useRef('')
  /** The request for the answer in flight on the voice screen, so it can be dropped. */
  const requestRef = useRef<AbortController | null>(null)

  // Feature detection has to wait for the client; on the server there is no
  // window, and rendering "unsupported" into the static HTML would be wrong for
  // most visitors.
  useEffect(() => setSupported(isSpeechSupported()), [])

  // A browser lists its voices late, and says so with an event.
  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth) return
    const read = () => setOutput(speechOutput())
    read()
    synth.addEventListener?.('voiceschanged', read)
    return () => synth.removeEventListener?.('voiceschanged', read)
  }, [])

  useEffect(() => {
    onStatus?.({ screen, state })
  }, [onStatus, screen, state])

  // The avatar's ring follows the loudness of the natural voice. Set as a CSS
  // variable on the assistant, so the launcher's face moves too, without a
  // render sixty times a second.
  useEffect(() => {
    const host = (rootRef.current?.closest('.as') as HTMLElement | null) ?? rootRef.current
    if (!host || state !== 'speaking') {
      host?.style.setProperty('--level', '0')
      return
    }
    let frame = 0
    const step = () => {
      host.style.setProperty('--level', speakingLevel().toFixed(3))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      host.style.setProperty('--level', '0')
    }
  }, [state])

  const endVoice = useCallback(() => {
    sessionRef.current += 1
    loopRef.current?.stop()
    loopRef.current = null
    micRef.current?.close()
    micRef.current = null
    // Nobody is waiting for that answer any more; stop reading it.
    requestRef.current?.abort()
    requestRef.current = null
    answerRef.current = ''
    setStarting(false)
    setInterim('')
    setPartial('')
    setState('idle')
  }, [])

  // Stop the microphone if the component goes away for any reason — a
  // navigation, a hot reload. Nothing should outlive the widget.
  useEffect(() => () => endVoice(), [endVoice])

  /**
   * Listening is not going to work here: the browser refused the microphone,
   * there is no microphone, or recognition keeps failing.
   *
   * A voice screen that cannot hear is worse than no voice screen. The loop has
   * stopped itself by the time it reports any of these, so the form and the
   * prepared questions there talk to something that no longer answers. So the
   * panel moves to the typed screen, where everything works, says why, and
   * takes an unanswered question along to be asked there.
   */
  const leaveVoice = useCallback(
    (why: keyof typeof WHY_TYPED) => {
      const last = historyRef.current.at(-1)
      // Only a question still waiting for its answer. One the visitor stopped
      // has had its request dropped, and is not theirs to have asked again.
      const unanswered = requestRef.current && last?.role === 'user' ? last.content : undefined
      endVoice()
      // The typed screen adds the question back when it asks it.
      if (unanswered) setMessages((prev) => (prev.at(-1)?.role === 'user' ? prev.slice(0, -1) : prev))
      setPending(unanswered)
      setError(WHY_TYPED[why])
      setScreen('text')
    },
    [endVoice],
  )

  const startVoice = useCallback(() => {
    // From the visitor's click: the one moment the page may start playing sound.
    primeAudio()

    // Coming from the typed screen with an answer still arriving: keep what has
    // arrived, as `toTyping` keeps what was being spoken. The typed screen is
    // about to go, and its request with it.
    const typed = typedPartialRef.current.trim()
    typedPartialRef.current = ''
    if (typed) setMessages((prev) => [...prev, { role: 'assistant', content: typed }])

    setError(null)
    // A question handed to the typed screen earlier has been asked; without
    // this it would be asked again on the way back from voice.
    setPending(undefined)
    setScreen('voice')
    setRemainingMs(SESSION_MS)
    setHosted(false)
    setStarting(true)

    const session = (sessionRef.current += 1)
    void (async () => {
      // The microphone first, through the browser's noise suppression and echo
      // cancellation, so the recogniser hears the visitor and not the room.
      let mic: CleanMicrophone | null = null
      try {
        mic = await openCleanMicrophone()
      } catch (e) {
        if (session !== sessionRef.current) return
        const code = micErrorCode(e)
        if (code === 'not-allowed') return leaveVoice('blocked')
        if (code === 'audio-capture') return leaveVoice('missing')
        // Anything else: the recogniser opens the microphone itself, as it always did.
      }
      if (session !== sessionRef.current) {
        mic?.close()
        return
      }
      micRef.current = mic
      setStarting(false)

      const loop = createVoiceLoop({
        ask: (question) => {
          // A question typed or chosen over an answer interrupts it, and the loop
          // goes straight on to the new one. It never passes through "listening",
          // which is where an answer is added to the transcript, so the answer
          // that was cut short is added here. Without this it was lost: missing
          // from the transcript and from the history the model is sent, while its
          // text sat on screen as if it were the reply to the new question.
          const cutShort = answerRef.current.trim()
          answerRef.current = ''
          if (cutShort) append({ role: 'assistant', content: cutShort })
          const history = historyRef.current

          setInterim('')
          setPartial('')
          setError(null)
          append({ role: 'user', content: question })

          requestRef.current?.abort()
          const request = new AbortController()
          requestRef.current = request
          return askConcierge(question, history, { signal: request.signal })
        },
        onAnswerToken: (token) => {
          answerRef.current += token
        },
        // The captions keep pace with the voice, not with the network.
        onSpoken: (text) => setPartial(text),
        onError: (e) => {
          if (e instanceof RecognitionError) {
            // One failure is a hiccup, and the loop tries again by itself. It
            // reports a fatal one when listening is not going to work here.
            if (!e.fatal) return
            if (e.code === 'not-allowed' || e.code === 'service-not-allowed') return leaveVoice('blocked')
            if (e.code === 'audio-capture') return leaveVoice('missing')
            if (e.code === 'network') return leaveVoice('unreachable')
            if (e.code === 'voice-limit') return leaveVoice('limit')
            return leaveVoice('unavailable')
          }
          setError(
            e instanceof ConciergeError
              ? e.friendly
              : 'Something went wrong. You can keep going, or type your question instead.',
          )
        },
        onTrace: tracer(),
        createRecognition: () => createBrowserRecognition('en-US', () => micRef.current?.track ?? null),
        // Where the browser's recogniser cannot reach its service (it fails
        // with `network` a second after it starts), listen through ElevenLabs.
        fallbackRecognition: () =>
          createHostedRecognition({ microphone: () => openMicrophone(micRef.current?.stream) }),
        onFallback: () => setHosted(true),
        createSynthesis: () =>
          createNaturalSynthesis({
            fallback: () => createBrowserSynthesis(),
            onVoice: (which, why) => setVoiceOut({ which, why }),
          }),
      })

      loop.onState((next) => {
        setState(next)
        // The answer is complete once the loop returns to listening.
        if (next === 'listening' && answerRef.current.trim()) {
          const done = answerRef.current.trim()
          answerRef.current = ''
          setPartial('')
          if (historyRef.current.at(-1)?.content !== done) append({ role: 'assistant', content: done })
        }
      })
      loop.onTranscript((text, final) => setInterim(final ? '' : text))

      loopRef.current = loop
      try {
        loop.start()
      } catch {
        loopRef.current = null
        micRef.current?.close()
        micRef.current = null
        setError('I could not start the microphone. Type your question instead.')
        setScreen('text')
      }
    })()
  }, [append, leaveVoice])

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
   * goes back to listening), so it is kept here, whole; otherwise the typed
   * screen would open on a question with no answer under it.
   */
  const toTyping = useCallback(() => {
    const spoken = answerRef.current.trim()
    endVoice()
    if (spoken) setMessages((prev) => [...prev, { role: 'assistant', content: spoken }])
    setPending(undefined)
    setScreen('text')
  }, [endVoice])

  /**
   * Stop the answer and go on listening. Talking over it does the same when the
   * recogniser can make the visitor out, which over loud speakers it often
   * cannot; this always works.
   */
  const stopAnswer = () => {
    loopRef.current?.interrupt()
    requestRef.current?.abort()
    requestRef.current = null
  }

  /** Back to the start. The pending question goes too, or the next session would ask it again. */
  const end = () => {
    endVoice()
    typedPartialRef.current = ''
    setScreen('idle')
    setMessages([])
    setPending(undefined)
    setError(null)
  }

  const screenRef = useRef(screen)
  screenRef.current = screen
  useImperativeHandle(
    apiRef,
    () => ({
      startVoice: () => {
        if (screenRef.current !== 'voice' && isSpeechSupported()) startVoice()
      },
      focusInput: () => inputRef.current?.querySelector<HTMLInputElement>('.cg-input')?.focus(),
      pause: () => {
        if (screenRef.current === 'voice') toTyping()
      },
    }),
    [startVoice, toTyping],
  )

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
  const status =
    screen === 'voice' ? (starting ? 'Starting' : STATUS[state]) : screen === 'text' ? 'Typed' : STATUS.idle
  const faceState = screen === 'voice' ? state : 'idle'

  return (
    <section
      className="cg"
      ref={rootRef}
      aria-labelledby="cg-title"
      data-voice={voiceOut?.which === 'browser' ? 'browser' : 'natural'}
    >
      <header className="cg-top">
        <Avatar size={44} state={faceState} />
        <div className="cg-head">
          <h3 className="cg-title" id="cg-title">
            Abdulrahman’s AI
          </h3>
          <p className="cg-state" data-state={screen === 'voice' ? state : 'idle'}>
            <Wave />
            {status}
          </p>
        </div>
        {onClose && (
          <button type="button" className="cg-close" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        )}
      </header>
      {note && (
        <p className="cg-lang" lang={note.lang} dir="auto">
          {note.text}
        </p>
      )}

      {/* The typed screen shows its own errors, beside the turn that caused them. */}
      {error && (
        <div className="cg-alert" role="alert">
          {error}
        </div>
      )}

      <div className="cg-body" ref={inputRef}>
        {screen === 'idle' && (
          <>
            <div className="cg-log cg-hello">
              <Avatar size={76} />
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
              live={state === 'thinking' || state === 'speaking'}
              empty={
                <p className="cg-intro">
                  Go ahead, ask about his experience. You can talk over it to interrupt; if it does not hear you
                  over its own voice, press Stop.
                </p>
              }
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
            onQuestion={() => setError(null)}
            onPartial={(text) => {
              typedPartialRef.current = text
            }}
          />
        )}
      </div>

      <footer className="cg-foot">
        <PrivacyNote
          voice={supported && screen !== 'text'}
          missing={!supported && screen === 'text'}
          hosted={hosted && screen === 'voice'}
          output={output}
          voiceOut={voiceOut}
        />
        {screen !== 'idle' && (
          <div className="cg-actions">
            {showTimer && (
              <span className="cg-timer" role="timer">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} left
              </span>
            )}
            {screen === 'voice' && (
              // Always there, so the row does not shift as the agent starts and stops.
              <button
                type="button"
                className="btn btn--line btn--sm"
                onClick={stopAnswer}
                disabled={state !== 'thinking' && state !== 'speaking'}
              >
                Stop
              </button>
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
 * the browser maker's servers. A visitor pressing a microphone button on a
 * personal site deserves to be told that before they speak, not in a policy
 * page. Where those servers cannot be reached the audio goes to ElevenLabs
 * instead, and the note says so before and while it does. Answers are spoken in
 * an ElevenLabs voice, so their text goes there; where that voice cannot be
 * had, the browser speaks them, on the device when it has a voice of its own
 * and through its provider when it does not.
 */
function PrivacyNote({
  voice,
  missing,
  hosted,
  output,
  voiceOut,
}: {
  voice: boolean
  missing: boolean
  hosted: boolean
  output: ReturnType<typeof speechOutput>
  voiceOut: VoiceOut | null
}) {
  const browserVoice =
    output === 'device'
      ? 'a voice on your device'
      : output === 'online'
        ? 'your browser’s provider, which is sent the text of each answer'
        : 'your browser'
  return (
    <p className="cg-note">
      {missing && 'The voice loop runs in Chrome and Edge, so in this browser the conversation is typed. '}
      {voice &&
        hosted &&
        'Your browser could not reach its own speech service, so your audio is going to ElevenLabs to be transcribed. '}
      {voice &&
        !hosted &&
        'Speech recognition runs through your browser’s provider, so your audio is sent to its servers: in Chrome, Google’s, or ElevenLabs’ where Google’s cannot be reached. '}
      {voice &&
        voiceOut?.which !== 'browser' &&
        `Answers are spoken in an ElevenLabs voice, so their text goes to ElevenLabs; where that voice is unavailable, by ${browserVoice}. `}
      {voice &&
        voiceOut?.which === 'browser' &&
        `${voiceOut.why === 'limit' ? 'The ElevenLabs voice has reached its limit for today, so answers' : 'Answers'} are spoken by ${browserVoice}. `}
      Questions go to a server function that answers from a fixed dossier. No conversation is stored, here or
      anywhere else.
    </p>
  )
}
