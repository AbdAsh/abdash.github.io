import { describe, it, expect, vi } from 'vitest'
import type { RecognitionEvent } from './voice'
import {
  canListen,
  createHostedRecognition,
  fetchListenTicket,
  ListenError,
  LISTEN_ENDPOINT,
  type ListenTicket,
  type Microphone,
  type SocketLike,
} from './listen'

/* ── stand-ins ──────────────────────────────────────────────────────────── */

class FakeSocket implements SocketLike {
  sent: unknown[] = []
  closed = false
  onopen: (() => void) | null = null
  onmessage: ((e: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(readonly url: string) {}
  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }
  close(): void {
    if (this.closed) return
    this.closed = true
    this.onclose?.()
  }
  /** The service accepted the connection. */
  open(): void {
    this.onopen?.()
    this.say({ message_type: 'session_started', session_id: 's1', config: {} })
  }
  say(message: object): void {
    this.onmessage?.({ data: JSON.stringify(message) })
  }
  /** The service ended the session from its side. */
  drop(): void {
    this.closed = true
    this.onclose?.()
  }
}

class FakeMicrophone implements Microphone {
  onChunk: ((pcm: Int16Array) => void) | null = null
  closed = 0
  constructor(readonly sampleRate = 16000) {}
  close(): void {
    this.closed++
  }
}

function rig(over: { ticket?: () => Promise<ListenTicket>; microphone?: () => Promise<Microphone> } = {}) {
  const sockets: FakeSocket[] = []
  const microphones: FakeMicrophone[] = []
  const tickets = { asked: 0 }
  const results: RecognitionEvent[] = []
  const errors: string[] = []
  const ends = { count: 0 }

  const backend = createHostedRecognition({
    ticket:
      over.ticket ??
      (() => {
        tickets.asked++
        return Promise.resolve({ token: `sutkn_${tickets.asked}`, model: 'scribe_v2_realtime' })
      }),
    microphone:
      over.microphone ??
      (() => {
        const mic = new FakeMicrophone()
        microphones.push(mic)
        return Promise.resolve(mic)
      }),
    socket: (url) => {
      const socket = new FakeSocket(url)
      sockets.push(socket)
      return socket
    },
  })
  backend.onresult = (e) => results.push(e)
  backend.onerror = (e) => errors.push(e.error)
  backend.onend = () => ends.count++
  return { backend, sockets, microphones, tickets, results, errors, ends }
}

/** Lets the backend's promises settle. */
const settle = () => vi.waitFor(() => undefined).then(() => new Promise((done) => setTimeout(done, 0)))

/* ── the session ────────────────────────────────────────────────────────── */

describe('hosted listening', () => {
  it('opens a session with a fresh ticket, asking for English in 16 kHz audio', async () => {
    const r = rig()
    r.backend.start()
    await settle()

    expect(r.sockets).toHaveLength(1)
    const url = new URL(r.sockets[0].url)
    expect(url.origin + url.pathname).toBe('wss://api.elevenlabs.io/v1/speech-to-text/realtime')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      model_id: 'scribe_v2_realtime',
      token: 'sutkn_1',
      audio_format: 'pcm_16000',
      commit_strategy: 'vad',
      // Commits after 0.8 s of quiet, near the 0.9 s the loop waits with Chrome's
      // recogniser; the service's own default kept a visitor waiting 1.75 s.
      vad_silence_threshold_secs: '0.8',
      language_code: 'en',
    })
  })

  it('tells the loop how long its quiet lasts: long after partials, short after a commit', () => {
    // Partials come about a second apart while the visitor speaks; a commit
    // comes once the service has itself heard 0.8 s of quiet.
    expect(rig().backend.pace).toEqual({ afterInterim: 2000, afterFinal: 300 })
  })

  it('names the audio for the rate the microphone runs at', async () => {
    const r = rig({ microphone: () => Promise.resolve(new FakeMicrophone(48000)) })
    r.backend.start()
    await settle()
    expect(new URL(r.sockets[0].url).searchParams.get('audio_format')).toBe('pcm_48000')
  })

  it('sends the microphone’s audio once the session is open, and none before', async () => {
    const r = rig()
    r.backend.start()
    await settle()
    const mic = r.microphones[0]

    mic.onChunk?.(new Int16Array([1, 2]))
    expect(r.sockets[0].sent).toEqual([])

    r.sockets[0].open()
    mic.onChunk?.(new Int16Array([1, -2]))
    expect(r.sockets[0].sent).toEqual([
      // Little-endian 16-bit samples: 01 00 FE FF.
      { message_type: 'input_audio_chunk', audio_base_64: 'AQD+/w==', commit: false, sample_rate: 16000 },
    ])
  })

  it('reports words still being heard as interim results the loop judges by their content', async () => {
    const r = rig()
    r.backend.start()
    await settle()
    r.sockets[0].open()

    r.sockets[0].say({ message_type: 'partial_transcript', text: 'what does' })
    r.sockets[0].say({ message_type: 'partial_transcript', text: 'what does' })
    r.sockets[0].say({ message_type: 'partial_transcript', text: 'what does he do ' })
    r.sockets[0].say({ message_type: 'partial_transcript', text: '' })

    // An unchanged partial is not news: passed on, it would hold the loop's
    // silence timer open for as long as the service kept repeating it.
    expect(r.results).toEqual([
      { transcript: 'what does', confidence: 0, isFinal: false },
      { transcript: 'what does he do', confidence: 0, isFinal: false },
    ])
  })

  it('reports committed words as a final the loop can act on', async () => {
    const r = rig()
    r.backend.start()
    await settle()
    r.sockets[0].open()

    r.sockets[0].say({ message_type: 'partial_transcript', text: 'what does he do' })
    r.sockets[0].say({ message_type: 'committed_transcript', text: 'What does he do?' })
    r.sockets[0].say({ message_type: 'committed_transcript', text: '  ' })
    // After a commit the next partial is new speech, even if it repeats the last one.
    r.sockets[0].say({ message_type: 'partial_transcript', text: 'what does he do' })

    expect(r.results).toEqual([
      { transcript: 'what does he do', confidence: 0, isFinal: false },
      // The loop takes a final with no confidence for a guess it may replace.
      { transcript: 'What does he do?', confidence: 1, isFinal: true },
      { transcript: 'what does he do', confidence: 0, isFinal: false },
    ])
  })

  it('ends the session when the service closes it, and opens the next with a new ticket', async () => {
    const r = rig()
    r.backend.start()
    await settle()
    r.sockets[0].open()

    r.sockets[0].say({ message_type: 'session_time_limit_exceeded', error: 'Session time limit exceeded' })
    r.sockets[0].drop()
    expect(r.ends.count).toBe(1)
    expect(r.errors).toEqual([])

    r.backend.start()
    await settle()
    expect(r.tickets.asked).toBe(2)
    expect(r.sockets).toHaveLength(2)
    expect(new URL(r.sockets[1].url).searchParams.get('token')).toBe('sutkn_2')
    // One microphone for the whole voice session: no new prompt, no gap.
    expect(r.microphones).toHaveLength(1)
  })

  it('does nothing when started while a session is opening or open', async () => {
    const r = rig()
    r.backend.start()
    r.backend.start()
    await settle()
    r.sockets[0].open()
    r.backend.start()
    await settle()
    expect(r.tickets.asked).toBe(1)
    expect(r.sockets).toHaveLength(1)
  })

  it('lets the microphone go and closes the session on abort, and says nothing after', async () => {
    const r = rig()
    r.backend.start()
    await settle()
    r.sockets[0].open()

    r.backend.abort()
    expect(r.sockets[0].closed).toBe(true)
    expect(r.microphones[0].closed).toBe(1)
    expect(r.ends.count).toBe(0)

    r.sockets[0].say({ message_type: 'committed_transcript', text: 'too late' })
    expect(r.results).toEqual([])
  })

  it('opens nothing when aborted while the ticket is on its way', async () => {
    let hand: (t: ListenTicket) => void = () => {}
    const r = rig({ ticket: () => new Promise((done) => (hand = done)) })
    r.backend.start()
    r.backend.abort()
    hand({ token: 'sutkn_late', model: 'scribe_v2_realtime' })
    await settle()
    expect(r.sockets).toHaveLength(0)
    expect(r.microphones.every((mic) => mic.closed > 0)).toBe(true)
  })

  it('ends a session the connection drops, as a failure to try again', async () => {
    const r = rig()
    r.backend.start()
    await settle()
    r.sockets[0].onerror?.()
    r.sockets[0].drop()
    expect(r.errors).toEqual(['network'])
    expect(r.ends.count).toBe(1)
  })

  it('turns the service’s refusals into words the loop knows', async () => {
    const cases: Array<[string, string]> = [
      ['quota_exceeded', 'voice-limit'],
      ['rate_limited', 'voice-limit'],
      ['resource_exhausted', 'voice-limit'],
      ['auth_error', 'voice-off'],
      ['unaccepted_terms', 'voice-off'],
      ['transcriber_error', 'network'],
      ['error', 'network'],
    ]
    for (const [message_type, code] of cases) {
      const r = rig()
      r.backend.start()
      await settle()
      r.sockets[0].open()
      r.sockets[0].say({ message_type, error: 'details' })
      r.sockets[0].drop()
      expect(r.errors, message_type).toEqual([code])
      expect(r.ends.count, message_type).toBe(1)
    }
  })

  it('says a refused microphone is not allowed, and a missing one is missing', async () => {
    for (const [name, code] of [
      ['NotAllowedError', 'not-allowed'],
      ['SecurityError', 'not-allowed'],
      ['NotFoundError', 'audio-capture'],
      ['NotReadableError', 'audio-capture'],
    ]) {
      const r = rig({ microphone: () => Promise.reject(new DOMException('no', name)) })
      r.backend.start()
      await settle()
      expect(r.errors, name).toEqual([code])
      expect(r.ends.count, name).toBe(1)
      expect(r.sockets, name).toHaveLength(0)
    }
  })

  it('asks for a ticket before it opens the microphone, so a service that is off asks for nothing', async () => {
    const r = rig({ ticket: () => Promise.reject(new ListenError('voice-off')) })
    r.backend.start()
    await settle()
    expect(r.errors).toEqual(['voice-off'])
    expect(r.ends.count).toBe(1)
    expect(r.microphones).toHaveLength(0)
  })
})

/* ── the ticket ─────────────────────────────────────────────────────────── */

describe('the listening ticket', () => {
  const answer = (status: number, body: object) => () =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))

  it('asks the site’s own function for it', async () => {
    const calls: Array<[string, RequestInit | undefined]> = []
    const ticket = await fetchListenTicket((input, init) => {
      calls.push([String(input), init])
      return answer(200, { token: 'sutkn_x', model: 'scribe_v2_realtime', sessionSeconds: 300 })()
    })
    expect(ticket).toEqual({ token: 'sutkn_x', model: 'scribe_v2_realtime' })
    expect(calls[0][0]).toBe(LISTEN_ENDPOINT)
    expect(calls[0][1]?.method).toBe('POST')
  })

  it('names why there is none', async () => {
    const cases: Array<[number, object, string]> = [
      [503, { reason: 'off' }, 'voice-off'],
      [429, { reason: 'visitor' }, 'voice-limit'],
      [429, { reason: 'site' }, 'voice-limit'],
      [502, { reason: 'upstream' }, 'network'],
      [500, {}, 'network'],
      [200, { model: 'scribe_v2_realtime' }, 'network'],
    ]
    for (const [status, body, code] of cases) {
      await expect(fetchListenTicket(answer(status, body)), `${status}`).rejects.toMatchObject({ code })
    }
    await expect(fetchListenTicket(() => Promise.reject(new TypeError('Failed to fetch')))).rejects.toMatchObject({
      code: 'network',
    })
  })
})

describe('canListen', () => {
  const WS = function () {}
  const Worklet = function () {}
  const media = { getUserMedia: () => Promise.resolve({}) }

  it('is true wherever there is a microphone, an audio worklet and a WebSocket: Chrome, Edge, Safari, Firefox', () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', { mediaDevices: media })
    vi.stubGlobal('AudioWorkletNode', Worklet)
    vi.stubGlobal('WebSocket', WS)
    expect(canListen()).toBe(true)
    vi.unstubAllGlobals()
  })

  it('is false without any one of them, and on the server', () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('AudioWorkletNode', Worklet)
    vi.stubGlobal('WebSocket', WS)
    expect(canListen()).toBe(false)

    vi.stubGlobal('navigator', { mediaDevices: media })
    vi.stubGlobal('AudioWorkletNode', undefined)
    expect(canListen()).toBe(false)

    vi.stubGlobal('AudioWorkletNode', Worklet)
    vi.stubGlobal('WebSocket', undefined)
    expect(canListen()).toBe(false)

    vi.unstubAllGlobals()
    vi.stubGlobal('window', undefined)
    expect(canListen()).toBe(false)
    vi.unstubAllGlobals()
  })
})
