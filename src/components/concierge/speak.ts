/**
 * The natural voice: answers spoken by ElevenLabs instead of the browser.
 *
 * The browser's own voices are robotic on most desktops (the owner's
 * complaint, 2026-12-17). This speaks through ElevenLabs' streaming
 * text-to-speech instead: a WebSocket the page opens itself with a single-use
 * token from the `concierge-speak` function, one connection per answer, so the
 * text goes straight to ElevenLabs and the API key stays on the server.
 *
 * It fits the loop's voice interface. The connection is opened while the model
 * is still thinking (`begin`), each sentence is sent the moment the loop knows
 * it (`prepare`), and its audio is kept until the loop says it is that
 * sentence's turn (`speak`). The audio comes with the time each character is
 * said, so the captions can show the words as they are heard.
 *
 * There is no other voice (the owner, 2026-12-18: the browser's are too
 * robotic). Where this one cannot be had (not set up, the day's allowance
 * spent, the connection lost, audio that never comes) the sentence is shown in
 * writing without a voice, and the panel is told so it can say why.
 */

import type { SocketLike } from './listen'
import type { SynthesisBackend } from './voice'

export const SPEAK_ENDPOINT = 'https://jayflvpyrdvqhmftiokp.supabase.co/functions/v1/concierge-speak'
const STREAM_URL = 'wss://api.elevenlabs.io/v1/text-to-speech'
const SAMPLE_RATE = 24000
/** How long a sentence whose turn has come may wait for its audio. Measured:
 *  the first audio of an answer comes 0.5 to 0.85 s after connecting. */
const STALL_MS = 4000
/** How far a piece's first letter time may fall short of the audio before it and
 *  still be read as counting on from it. Pieces' own times start within a few
 *  tens of milliseconds of their start. */
const TIMES_SLACK_MS = 250

export interface SpeakTicket {
  token: string
  voiceId: string
  model: string
}

/**
 * No natural voice. `off`: it is not set up. `limit`: this visitor, or the
 * whole site, has used today's allowance, or the account is out of credit.
 * `failed`: anything else, worth trying again with the next answer.
 */
export type SpeakCode = 'off' | 'limit' | 'failed'

export class SpeakError extends Error {
  constructor(readonly code: SpeakCode) {
    super(`natural voice: ${code}`)
    this.name = 'SpeakError'
  }
}

/** One single-use token for speaking one answer, from the site's own function. */
export async function fetchSpeakTicket(fetchImpl: typeof fetch = fetch): Promise<SpeakTicket> {
  let res: Response
  try {
    // No body and no custom headers, so the browser sends it without a preflight.
    res = await fetchImpl(SPEAK_ENDPOINT, { method: 'POST' })
  } catch {
    throw new SpeakError('failed')
  }
  // 403: a page the function does not serve, such as a local copy of the site.
  if (res.status === 503 || res.status === 403) throw new SpeakError('off')
  if (res.status === 429) throw new SpeakError('limit')
  if (!res.ok) throw new SpeakError('failed')
  let body: Partial<Record<keyof SpeakTicket, unknown>>
  try {
    body = (await res.json()) as typeof body
  } catch {
    throw new SpeakError('failed')
  }
  const { token, voiceId, model } = body ?? {}
  if (typeof token !== 'string' || !token || typeof voiceId !== 'string' || typeof model !== 'string') {
    throw new SpeakError('failed')
  }
  return { token, voiceId, model }
}

/* ── sound ──────────────────────────────────────────────────────────────── */

/** Where the audio is played: a clock in seconds, and a way to play samples on it. */
export interface AudioOut {
  now(): number
  /** Plays the samples no earlier than `at`, and says when they start and end. */
  play(samples: Float32Array, sampleRate: number, at: number): { start: number; end: number; stop(): void }
}

let context: AudioContext | null = null
let meter: AnalyserNode | null = null

/**
 * Makes sure the page may play sound. Call it from the visitor's click on
 * "Start talking": a page may only start audio in answer to the visitor.
 */
export function primeAudio(): void {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => {})
  } catch {
    context = null
  }
}

/** The page's speaker, through a meter the avatar reads to move with the voice. */
export function webAudioOut(): AudioOut {
  primeAudio()
  const ctx = context
  if (!ctx) throw new Error('This browser cannot play audio from a page')
  if (!meter) {
    meter = ctx.createAnalyser()
    meter.fftSize = 512
    meter.connect(ctx.destination)
  }
  const out = meter
  return {
    now: () => ctx.currentTime,
    play(samples, sampleRate, at) {
      const buffer = ctx.createBuffer(1, samples.length, sampleRate)
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(out)
      const start = Math.max(at, ctx.currentTime)
      source.start(start)
      return {
        start,
        end: start + buffer.duration,
        stop: () => {
          try {
            source.stop()
          } catch {
            // Already over.
          }
          source.disconnect()
        },
      }
    },
  }
}

/** How loud the natural voice is right now, from 0 to about 1, for the avatar. */
export function speakingLevel(): number {
  if (!meter) return 0
  const data = new Float32Array(meter.fftSize)
  meter.getFloatTimeDomainData(data)
  let sum = 0
  for (const v of data) sum += v * v
  return Math.min(1, Math.sqrt(sum / data.length) * 4)
}

function decodePcm(base64: string): Float32Array {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  const samples = new Float32Array(bytes.length >> 1)
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 0x8000
  return samples
}

/* ── the voice ──────────────────────────────────────────────────────────── */

export interface NaturalOptions {
  ticket?: () => Promise<SpeakTicket>
  socket?: (url: string) => SocketLike
  audio?: () => AudioOut
  /** Whether answers are being spoken, and why not when they are not. */
  onVoice?: (which: 'natural' | 'none', why?: SpeakCode) => void
}

/** A piece of audio, as it came, with the timing of each of its letters (not spaces). */
interface Chunk {
  samples: Float32Array
  /** [start, duration] in ms into this piece, for each letter in it. */
  letters: Array<[number, number]>
  /** The answer's count of letters before this piece. */
  first: number
}

interface Turn {
  onDone: () => void
  onProgress?: (said: number) => void
  said: number
  ticker: ReturnType<typeof setInterval> | null
  doneTimer: ReturnType<typeof setTimeout> | null
  stallTimer: ReturnType<typeof setTimeout> | null
  over: boolean
}

interface Sentence {
  text: string
  /** The answer's letters before this sentence, and up to its end. */
  from: number
  to: number
  /** The sentence's length up to each of its letters, so a count of letters said
   *  becomes a count of characters. */
  ends: number[]
  turn: Turn | null
  /** Shown in writing, without a voice. */
  unvoiced: boolean
}

/**
 * One answer. Its audio is one stream: ElevenLabs cuts it into pieces that do
 * not keep to the sentences (recorded 2026-12-17: a piece carried the end of one
 * sentence and the start of the next), so the pieces are played back to back
 * from the first sentence's turn, and each sentence's progress and end are read
 * off the timing of its own letters, wherever they fell.
 */
interface Answer {
  socket: SocketLike | null
  open: boolean
  failed: boolean
  ended: boolean
  finalSeen: boolean
  sentences: Sentence[]
  /** Letters of text sent or queued. */
  letters: number
  /** Letters of audio received. */
  received: number
  /** Pieces received and not yet scheduled: the stream has not started. */
  waiting: Chunk[]
  playing: boolean
  /** Where the scheduled audio ends, on the audio clock. */
  cursor: number
  sounds: Array<{ stop(): void }>
  /** When each letter received starts and ends, on the audio clock, once scheduled. */
  starts: number[]
  stops: number[]
  /** Seconds of audio received so far, and where in it the letter times count from. */
  streamed: number
  origin: number
}

const isLetter = (c: string) => !/\s/.test(c)

export function createNaturalSynthesis(opts: NaturalOptions = {}): SynthesisBackend {
  const getTicket = opts.ticket ?? (() => fetchSpeakTicket())
  const makeSocket = opts.socket ?? ((url: string) => new WebSocket(url) as unknown as SocketLike)
  const makeAudio = opts.audio ?? webAudioOut

  let audio: AudioOut | null = null
  const out = () => (audio ??= makeAudio())

  /** Set once the natural voice is not coming back this visit. */
  let disabled: SpeakCode | null = null
  let answer: Answer | null = null
  let voiceTold: string | null = null

  function tell(which: 'natural' | 'none', why?: SpeakCode): void {
    const key = `${which}:${why ?? ''}`
    if (key === voiceTold) return
    voiceTold = key
    opts.onVoice?.(which, why)
  }

  function send(a: Answer, message: object): void {
    if (a.open && a.socket) a.socket.send(JSON.stringify(message))
  }

  function newAnswer(): Answer {
    const a: Answer = {
      socket: null,
      open: false,
      failed: false,
      ended: false,
      finalSeen: false,
      sentences: [],
      letters: 0,
      received: 0,
      waiting: [],
      playing: false,
      cursor: 0,
      sounds: [],
      starts: [],
      stops: [],
      streamed: 0,
      origin: 0,
    }
    if (disabled) {
      a.failed = true
      tell('none', disabled)
      return a
    }
    getTicket().then(
      (ticket) => {
        if (answer !== a || a.failed) return
        connect(a, ticket)
      },
      (e: unknown) => {
        if (answer !== a) return
        fail(a, e instanceof SpeakError ? e.code : 'failed')
      },
    )
    return a
  }

  function connect(a: Answer, ticket: SpeakTicket): void {
    const params = new URLSearchParams({
      model_id: ticket.model,
      output_format: `pcm_${SAMPLE_RATE}`,
      sync_alignment: 'true',
      inactivity_timeout: '60',
      single_use_token: ticket.token,
    })
    let socket: SocketLike
    try {
      socket = makeSocket(`${STREAM_URL}/${encodeURIComponent(ticket.voiceId)}/stream-input?${params}`)
    } catch {
      fail(a, 'failed')
      return
    }
    a.socket = socket
    socket.onopen = () => {
      if (answer !== a || a.failed) return
      a.open = true
      tell('natural')
      send(a, { text: ' ', voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: 1 } })
      for (const s of a.sentences) send(a, { text: `${s.text} `, flush: true })
      if (a.ended) send(a, { text: '' })
    }
    socket.onmessage = (e) => {
      if (answer !== a || a.failed) return
      let message: Record<string, unknown>
      try {
        message = JSON.parse(String(e.data)) as Record<string, unknown>
      } catch {
        return
      }
      if (typeof message.audio === 'string' && message.audio) return receive(a, message)
      if (message.isFinal) {
        a.finalSeen = true
        return settle(a)
      }
      if (message.error || message.message_type === 'error') {
        // Out of credit ends the natural voice for the visit, and so does a key
        // it will not take. Anything else (a timeout, a hiccup) is this answer only.
        const said = JSON.stringify(message).toLowerCase()
        fail(
          a,
          /quota|credit|insufficient/.test(said)
            ? 'limit'
            : /unauthori[sz]ed|invalid_api_key|permission|auth_error/.test(said)
              ? 'off'
              : 'failed',
        )
      }
    }
    socket.onerror = () => {
      if (answer === a && !a.finalSeen) fail(a, 'failed')
    }
    socket.onclose = () => {
      if (answer !== a) return
      a.open = false
      // Closed after the last of the audio, or before it. An answer with nothing
      // to say has no audio to wait for.
      if (a.ended && (a.finalSeen || a.sentences.length === 0)) settle(a)
      else fail(a, 'failed')
    }
  }

  function receive(a: Answer, message: Record<string, unknown>): void {
    const alignment = message.alignment as
      | { chars?: string[]; charStartTimesMs?: number[]; charDurationsMs?: number[] }
      | null
      | undefined
    const chars = alignment?.chars ?? []
    const starts = alignment?.charStartTimesMs ?? []
    const lengths = alignment?.charDurationsMs ?? []
    const chunk: Chunk = { samples: decodePcm(message.audio as string), letters: [], first: a.received }
    // Letter times count from the start of this piece (as documented) or run on from earlier
    // pieces (as recorded, 2026-12-18), perhaps starting again at a sentence. A piece whose
    // first time is about the audio since the times last started counts on from there.
    const at = a.streamed
    const since = (at - a.origin) * 1000
    const runsOn = since > 0 && starts.length > 0 && (starts[0] ?? 0) >= since - TIMES_SLACK_MS
    if (!runsOn) a.origin = at
    const shift = runsOn ? since : 0
    a.streamed += chunk.samples.length / SAMPLE_RATE
    // One entry per character as the service counts them: whole code points.
    for (let i = 0; i < chars.length; i++) {
      if (isLetter(chars[i])) chunk.letters.push([Math.max(0, (starts[i] ?? 0) - shift), lengths[i] ?? 0])
    }
    a.received += chunk.letters.length
    a.waiting.push(chunk)
    if (a.playing) schedule(a)
    for (const s of a.sentences) if (s.turn && !s.turn.over) follow(a, s)
  }

  /** Plays what has come, after what is already playing. */
  function schedule(a: Answer): void {
    for (const chunk of a.waiting.splice(0)) {
      const sound = out().play(chunk.samples, SAMPLE_RATE, a.cursor)
      a.cursor = sound.end
      a.sounds.push(sound)
      chunk.letters.forEach(([start, length], i) => {
        a.starts[chunk.first + i] = sound.start + start / 1000
        a.stops[chunk.first + i] = sound.start + (start + length) / 1000
      })
    }
  }

  /** The service has sent all it will. */
  function settle(a: Answer): void {
    for (const s of a.sentences) if (s.turn && !s.turn.over) follow(a, s)
  }

  function fail(a: Answer, why: SpeakCode): void {
    if (a.failed) return
    a.failed = true
    if (why === 'off' || why === 'limit') disabled = why
    tell('none', why)
    closeSocket(a)
    for (const s of a.sentences) if (s.turn && !s.turn.over) follow(a, s)
  }

  function closeSocket(a: Answer): void {
    const socket = a.socket
    a.socket = null
    a.open = false
    if (!socket) return
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null
    try {
      socket.close()
    } catch {
      // Already closed.
    }
  }

  /** No more audio is coming for this answer. */
  const finished = (a: Answer) => a.failed || a.finalSeen

  /**
   * Works out where a sentence whose turn it is stands: done once its last
   * letter has been heard, shown in writing if none of its audio came and none
   * will, and otherwise waiting, with a limit on how long.
   */
  function follow(a: Answer, s: Sentence): void {
    const turn = s.turn
    if (!turn || turn.over) return
    const have = Math.min(a.received, s.to) - s.from
    if (have <= 0 && s.to > s.from && finished(a)) return unvoice(s)
    const whole = a.received >= s.to
    const lastLetter = Math.min(a.received, s.to) - 1
    if (whole || finished(a)) {
      // Everything of it there will be is here. Done when the last of it has been heard.
      const end = lastLetter >= s.from ? (a.stops[lastLetter] ?? null) : out().now()
      if (end === null) return // Not scheduled yet: the stream has not reached it.
      if (turn.stallTimer !== null) clearTimeout(turn.stallTimer)
      turn.stallTimer = null
      if (turn.doneTimer !== null) clearTimeout(turn.doneTimer)
      turn.doneTimer = setTimeout(
        () => {
          if (turn.over) return
          turn.over = true
          clearTurn(s)
          turn.onProgress?.(s.text.length)
          turn.onDone()
        },
        Math.max(0, (end - out().now()) * 1000),
      )
      return
    }
    // More of it is to come. If it stops coming, the connection is no use for this answer.
    if (turn.stallTimer !== null) clearTimeout(turn.stallTimer)
    turn.stallTimer = setTimeout(
      () => {
        if (turn.over || answer !== a) return
        fail(a, 'failed')
      },
      STALL_MS + Math.max(0, (a.cursor - out().now()) * 1000),
    )
  }

  /** A sentence with no voice: on screen whole, and over, on the next tick. */
  function unvoice(s: Sentence): void {
    const turn = s.turn
    if (!turn || turn.over) return
    turn.over = true
    clearTurn(s)
    s.unvoiced = true
    setTimeout(() => {
      turn.onProgress?.(s.text.length)
      turn.onDone()
    }, 0)
  }

  function clearTurn(s: Sentence): void {
    const turn = s.turn
    if (!turn) return
    if (turn.ticker !== null) clearInterval(turn.ticker)
    if (turn.doneTimer !== null) clearTimeout(turn.doneTimer)
    if (turn.stallTimer !== null) clearTimeout(turn.stallTimer)
    turn.ticker = turn.doneTimer = turn.stallTimer = null
  }

  /** How many of a sentence's letters have been heard, as a count of its characters. */
  function tick(a: Answer, s: Sentence): void {
    const turn = s.turn
    if (!turn || turn.over || !turn.onProgress) return
    const now = out().now()
    let heard = 0
    for (let i = s.from; i < Math.min(a.received, s.to); i++) {
      const start = a.starts[i]
      if (start === undefined || start > now) break
      heard = i - s.from + 1
    }
    const said = heard > 0 ? s.ends[heard - 1] : 0
    if (said > turn.said) {
      turn.said = said
      turn.onProgress(said)
    }
  }

  function addSentence(a: Answer, text: string): Sentence {
    // Letters by code point, as the service counts characters, so an emoji is
    // one letter here as it is there; `ends` are still offsets into the string.
    const ends: number[] = []
    let at = 0
    for (const ch of text) {
      at += ch.length
      if (isLetter(ch)) ends.push(at)
    }
    const s: Sentence = { text, from: a.letters, to: a.letters + ends.length, ends, turn: null, unvoiced: false }
    a.letters = s.to
    a.sentences.push(s)
    send(a, { text: `${text} `, flush: true })
    return s
  }

  /** Lets go of an answer: its sounds stop and its connection closes. */
  function drop(a: Answer): void {
    closeSocket(a)
    a.failed = true
    for (const sound of a.sounds) sound.stop()
    for (const s of a.sentences) {
      const turn = s.turn
      if (!turn) continue
      clearTurn(s)
      if (!turn.over && !s.unvoiced) {
        turn.over = true
        // Reported as over, so nothing waits on a sentence that will not be heard.
        turn.onDone()
      }
    }
  }

  return {
    begin() {
      if (answer) drop(answer)
      answer = newAnswer()
    },
    prepare(text) {
      answer ??= newAnswer()
      addSentence(answer, text)
    },
    end() {
      if (!answer || answer.ended) return
      answer.ended = true
      send(answer, { text: '' })
    },
    speak(text, onDone, onProgress) {
      answer ??= newAnswer()
      const a = answer
      const s = a.sentences.find((x) => !x.turn && x.text === text) ?? addSentence(a, text)
      s.turn = { onDone, onProgress, said: 0, ticker: null, doneTimer: null, stallTimer: null, over: false }
      // Nothing of it came, and nothing will: it is shown without a voice.
      if (a.failed && a.received <= s.from && s.to > s.from) return unvoice(s)
      if (!a.playing) {
        try {
          a.cursor = out().now()
        } catch {
          fail(a, 'failed')
          return unvoice(s)
        }
        a.playing = true
        schedule(a)
      }
      s.turn.ticker = setInterval(() => tick(a, s), 50)
      follow(a, s)
    },
    cancel() {
      if (answer) drop(answer)
      answer = null
    },
  }
}
