/**
 * How the voice loop hears: ElevenLabs' realtime transcription.
 *
 * Reached by a WebSocket the page opens itself with a single-use token from the
 * `concierge-listen` function, so the audio goes straight to ElevenLabs and the
 * API key stays on the server. It used to stand in only where Chrome's own
 * recogniser could not reach Google's service (recorded on a visitor's desktop
 * Chrome, 2026-12-16); since 2026-12-18 it is the only one, at the owner's
 * choice: one company hears and speaks, and it works in every browser with a
 * microphone, not only in Chrome and Edge.
 *
 * It presents the same small interface as the browser's recogniser, so the
 * loop's turn-taking, echo guard and barge-in run unchanged on top of it. Words
 * still being heard come as interim results with no figure for how settled they
 * are (the loop then judges them by content, as it does for any browser that
 * reports none), and words the service commits come as finals.
 */

import type { RecognitionBackend } from './voice'

export const LISTEN_ENDPOINT = 'https://jayflvpyrdvqhmftiokp.supabase.co/functions/v1/concierge-listen'
const REALTIME_URL = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime'
const DEFAULT_MODEL = 'scribe_v2_realtime'

/**
 * When a turn is over, with this service.
 *
 * Measured on the live site on 2026-12-17: for a 2.3 s question the partials
 * came 1.6 s and 2.6 s after the visitor began, and the commit 1.75 s after
 * they stopped, at the service's default of 1.5 s of quiet. The loop's 0.9 s
 * after a partial closed the turn in the gap between the two partials. So: the
 * service commits after `COMMIT_AFTER_SECS` of quiet, close to the 0.9 s the
 * loop waits with Chrome's recogniser, and the loop waits out two seconds after
 * a partial but only a moment after a commit, which already means the visitor
 * has stopped.
 */
const COMMIT_AFTER_SECS = '0.8'
const PACE = { afterInterim: 2000, afterFinal: 300 }

export interface ListenTicket {
  token: string
  model: string
}

/**
 * No session could be had. `voice-off`: hosted listening is not set up, or the
 * service will not take this account's tokens. `voice-limit`: this visitor, or
 * the whole site, has used what it may. `network`: anything else, worth trying
 * again.
 */
export type ListenCode = 'voice-off' | 'voice-limit' | 'network'

export class ListenError extends Error {
  constructor(readonly code: ListenCode) {
    super(`hosted listening: ${code}`)
    this.name = 'ListenError'
  }
}

/** One single-use token for one realtime session, from the site's own function. */
export async function fetchListenTicket(fetchImpl: typeof fetch = fetch): Promise<ListenTicket> {
  let res: Response
  try {
    // No body and no custom headers, so the browser sends it without a preflight.
    res = await fetchImpl(LISTEN_ENDPOINT, { method: 'POST' })
  } catch {
    throw new ListenError('network')
  }
  if (res.status === 503) throw new ListenError('voice-off')
  if (res.status === 429) throw new ListenError('voice-limit')
  if (!res.ok) throw new ListenError('network')

  let body: { token?: unknown; model?: unknown }
  try {
    body = (await res.json()) as typeof body
  } catch {
    throw new ListenError('network')
  }
  if (typeof body?.token !== 'string' || !body.token) throw new ListenError('network')
  return { token: body.token, model: typeof body.model === 'string' && body.model ? body.model : DEFAULT_MODEL }
}

/** Whether this browser can listen this way: a microphone, an audio worklet to
 *  turn it into PCM, and a WebSocket. Chrome, Edge, Safari and Firefox can. */
export function canListen(): boolean {
  if (typeof window === 'undefined' || !window) return false
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof AudioWorkletNode === 'function' &&
    typeof WebSocket === 'function'
  )
}

/* ── the microphone ─────────────────────────────────────────────────────── */

/** The visitor's microphone as 16-bit PCM, in chunks of about a tenth of a second. */
export interface Microphone {
  readonly sampleRate: number
  onChunk: ((pcm: Int16Array) => void) | null
  close(): void
}

/** The PCM rates the service takes. */
const RATES = new Set([8000, 16000, 22050, 24000, 44100, 48000])

/** Runs on the audio thread: float samples in, 16-bit chunks out to the page. */
const WORKLET = `
class PcmChunks extends AudioWorkletProcessor {
  constructor(options) {
    super()
    this.size = options.processorOptions.chunk
    this.buffer = new Int16Array(this.size)
    this.filled = 0
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        const v = Math.max(-1, Math.min(1, channel[i]))
        this.buffer[this.filled++] = v < 0 ? v * 0x8000 : v * 0x7fff
        if (this.filled === this.size) {
          this.port.postMessage(this.buffer.buffer, [this.buffer.buffer])
          this.buffer = new Int16Array(this.size)
          this.filled = 0
        }
      }
    }
    return true
  }
}
registerProcessor('pcm-chunks', PcmChunks)
`

/**
 * Opens the microphone for hosted listening.
 *
 * The browser does the resampling: an AudioContext asked for 16 kHz resamples
 * the microphone properly, which a hand-written resampler would do worse. An
 * engine that will not connect a microphone to a context at another rate gets
 * its own rate, which the service also takes.
 *
 * Noise suppression and echo cancellation are asked for (see mic.ts). The
 * loop's own guard against hearing its voice still applies on top.
 */
export async function openMicrophone(shared?: MediaStream): Promise<Microphone> {
  // The voice session's cleaned microphone where there is one: it belongs to
  // the session, which stops it. Otherwise one of its own, as clean.
  const stream =
    shared ??
    (await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    }))
  const release = () => {
    if (!shared) stream.getTracks().forEach((track) => track.stop())
  }

  let context: AudioContext
  let source: MediaStreamAudioSourceNode
  try {
    context = new AudioContext({ sampleRate: 16000 })
    source = context.createMediaStreamSource(stream)
  } catch {
    context = new AudioContext()
    source = context.createMediaStreamSource(stream)
  }

  try {
    if (!RATES.has(context.sampleRate)) throw new DOMException(`No PCM format at ${context.sampleRate} Hz`, 'NotSupportedError')
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
    try {
      await context.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  } catch (e) {
    release()
    void context.close()
    throw e
  }

  const node = new AudioWorkletNode(context, 'pcm-chunks', {
    numberOfInputs: 1,
    numberOfOutputs: 0,
    processorOptions: { chunk: Math.round(context.sampleRate / 10) },
  })
  const microphone: Microphone = {
    sampleRate: context.sampleRate,
    onChunk: null,
    close() {
      microphone.onChunk = null
      node.port.onmessage = null
      source.disconnect()
      release()
      void context.close()
    },
  }
  node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => microphone.onChunk?.(new Int16Array(e.data))
  source.connect(node)
  // Started from the visitor's click on "Start talking", so the page may play.
  if (context.state === 'suspended') await context.resume().catch(() => {})
  return microphone
}

/* ── the session ────────────────────────────────────────────────────────── */

/** The parts of a WebSocket this uses, so tests can stand one in. */
export interface SocketLike {
  send(data: string): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((e: { data: unknown }) => void) | null
  onclose: (() => void) | null
  onerror: (() => void) | null
}

export interface HostedOptions {
  ticket?: () => Promise<ListenTicket>
  microphone?: () => Promise<Microphone>
  socket?: (url: string) => SocketLike
  /** What the visitor is expected to speak. The panel is in English on both pages. */
  language?: string
}

/** The service's refusals, by what the visitor can do about them: nothing today, or nothing at all. */
const AT_LIMIT = new Set(['quota_exceeded', 'rate_limited', 'resource_exhausted'])
const SWITCHED_OFF = new Set(['auth_error', 'unaccepted_terms'])
const FAILED = new Set([
  'error',
  'transcriber_error',
  'input_error',
  'invalid_request',
  'chunk_size_exceeded',
  'queue_overflow',
  'commit_throttled',
  'insufficient_audio_activity',
])

function base64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

function microphoneCode(e: unknown): string {
  const name = (e as { name?: unknown })?.name
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'not-allowed' : 'audio-capture'
}

interface Session {
  socket: SocketLike | null
  open: boolean
  reported: boolean
  ended: boolean
  /** The last interim text passed on, so a repeat of it is not news. */
  heard: string
}

/**
 * A recogniser backed by ElevenLabs' realtime transcription.
 *
 * Each `start()` is one session: a new single-use ticket, and a socket the
 * service closes when the ticket's time is up, which the loop treats like any
 * recogniser ending its session (it starts another). The microphone is opened
 * once, on the first start, and kept until `abort()`, so a new session neither
 * prompts again nor loses the start of a sentence.
 */
export function createHostedRecognition(opts: HostedOptions = {}): RecognitionBackend {
  const getTicket = opts.ticket ?? (() => fetchListenTicket())
  const getMicrophone = opts.microphone ?? openMicrophone
  const makeSocket = opts.socket ?? ((url: string) => new WebSocket(url) as unknown as SocketLike)
  const language = opts.language ?? 'en'

  let microphone: Microphone | null = null
  let session: Session | null = null
  /** Bumped by abort, so an attempt still on its way knows it is not wanted. */
  let generation = 0

  const backend: RecognitionBackend = { start, stop, abort, pace: PACE, onresult: null, onend: null, onerror: null }

  function fail(s: Session, code: string): void {
    if (s.reported || s.ended) return
    s.reported = true
    backend.onerror?.({ error: code })
  }

  function end(s: Session): void {
    if (s.ended) return
    s.ended = true
    s.open = false
    if (microphone) microphone.onChunk = null
    if (session === s) session = null
    backend.onend?.()
  }

  function hear(s: Session, data: unknown): void {
    let message: { message_type?: unknown; text?: unknown }
    try {
      message = JSON.parse(String(data)) as typeof message
    } catch {
      return
    }
    const type = String(message.message_type ?? '')
    if (type === 'partial_transcript') {
      const text = String(message.text ?? '').trim()
      if (!text || text === s.heard) return
      s.heard = text
      backend.onresult?.({ transcript: text, confidence: 0, isFinal: false })
    } else if (type === 'committed_transcript') {
      s.heard = ''
      const text = String(message.text ?? '').trim()
      if (text) backend.onresult?.({ transcript: text, confidence: 1, isFinal: true })
    } else if (AT_LIMIT.has(type)) {
      fail(s, 'voice-limit')
    } else if (SWITCHED_OFF.has(type)) {
      fail(s, 'voice-off')
    } else if (FAILED.has(type)) {
      fail(s, 'network')
    }
    // session_started, session_time_limit_exceeded (the socket closes next, and
    // that is the end of the session) and anything newer: nothing to do.
  }

  async function open(mine: number, s: Session): Promise<void> {
    // The ticket first: when hosted listening is off or spent, the visitor is
    // not asked for their microphone for nothing.
    let ticket: ListenTicket
    try {
      ticket = await getTicket()
    } catch (e) {
      if (mine !== generation) return
      fail(s, e instanceof ListenError ? e.code : 'network')
      return end(s)
    }
    if (mine !== generation) return

    if (!microphone) {
      let opened: Microphone
      try {
        opened = await getMicrophone()
      } catch (e) {
        if (mine !== generation) return
        fail(s, microphoneCode(e))
        return end(s)
      }
      if (mine !== generation) return opened.close()
      microphone = opened
    }
    const mic = microphone
    const query = new URLSearchParams({
      model_id: ticket.model,
      token: ticket.token,
      audio_format: `pcm_${mic.sampleRate}`,
      commit_strategy: 'vad',
      vad_silence_threshold_secs: COMMIT_AFTER_SECS,
      language_code: language,
    })

    let socket: SocketLike
    try {
      socket = makeSocket(`${REALTIME_URL}?${query}`)
    } catch {
      fail(s, 'network')
      return end(s)
    }
    s.socket = socket
    socket.onopen = () => {
      if (mine !== generation || s.ended) return
      s.open = true
      mic.onChunk = (pcm) => {
        if (!s.open) return
        socket.send(
          JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: base64(pcm), commit: false, sample_rate: mic.sampleRate }),
        )
      }
    }
    socket.onmessage = (e) => {
      if (mine === generation && !s.ended) hear(s, e.data)
    }
    socket.onerror = () => {
      if (mine === generation) fail(s, 'network')
    }
    socket.onclose = () => {
      if (mine === generation) end(s)
    }
  }

  function start(): void {
    // Like the browser's recogniser, one session at a time; the loop only
    // starts another once it has been told this one ended.
    if (session) return
    const s: Session = { socket: null, open: false, reported: false, ended: false, heard: '' }
    session = s
    void open(generation, s)
  }

  function stop(): void {
    const s = session
    if (!s) return
    if (s.socket) {
      s.socket.close()
      return
    }
    // Still opening: drop the attempt, and say the session is over.
    generation += 1
    end(s)
  }

  function abort(): void {
    generation += 1
    const s = session
    session = null
    if (s) {
      s.ended = true
      s.open = false
      s.socket?.close()
    }
    microphone?.close()
    microphone = null
  }

  return backend
}
