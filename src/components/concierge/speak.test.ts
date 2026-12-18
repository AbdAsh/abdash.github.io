import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { SocketLike } from './listen'
import {
  createNaturalSynthesis,
  fetchSpeakTicket,
  SpeakError,
  SPEAK_ENDPOINT,
  type AudioOut,
  type SpeakTicket,
} from './speak'

/* ── stand-ins ──────────────────────────────────────────────────────────── */

class FakeSocket implements SocketLike {
  sent: Array<Record<string, unknown>> = []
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
  open(): void {
    this.onopen?.()
  }
  say(message: object): void {
    this.onmessage?.({ data: JSON.stringify(message) })
  }
  /** The service closed the connection from its side. */
  drop(): void {
    this.closed = true
    this.onclose?.()
  }
  /** The texts sent after the opening space, in order. */
  get texts(): string[] {
    return this.sent.slice(1).map((m) => m.text as string)
  }
}

/** An audio clock that runs on the test's fake time, and remembers what it was asked to play. */
class FakeAudio implements AudioOut {
  played: Array<{ seconds: number; start: number; end: number; stopped: boolean }> = []
  now(): number {
    return Date.now() / 1000
  }
  play(samples: Float32Array, sampleRate: number, at: number) {
    const start = Math.max(at, this.now())
    const entry = { seconds: samples.length / sampleRate, start, end: start + samples.length / sampleRate, stopped: false }
    this.played.push(entry)
    return { start: entry.start, end: entry.end, stop: () => void (entry.stopped = true) }
  }
}

/** Base64 of 16-bit PCM silence lasting `seconds` at 24 kHz. */
function pcm(seconds: number): string {
  return Buffer.alloc(Math.round(seconds * 24000) * 2).toString('base64')
}

/** One audio message for `text`, its characters spread evenly over `seconds`. Times start at
 *  `fromMs`: 0 for times within the message, or the audio already sent for times from the start. */
function audioFor(text: string, seconds: number, fromMs = 0) {
  const chars = [...text]
  const step = (seconds * 1000) / chars.length
  return {
    audio: pcm(seconds),
    alignment: {
      chars,
      charStartTimesMs: chars.map((_, i) => Math.round(fromMs + i * step)),
      charDurationsMs: chars.map(() => Math.round(step)),
    },
  }
}

const S1 = 'Abdulrahman is a senior engineer.'
const S2 = 'He works in Istanbul.'

function rig(over: { ticket?: () => Promise<SpeakTicket> } = {}) {
  const sockets: FakeSocket[] = []
  const audio = new FakeAudio()
  const tickets = { asked: 0 }
  const told: Array<[string, string | undefined]> = []
  const voice = createNaturalSynthesis({
    ticket:
      over.ticket ??
      (() => {
        tickets.asked++
        return Promise.resolve({ token: `sutkn_${tickets.asked}`, voiceId: 'voice-1', model: 'eleven_flash_v2_5' })
      }),
    socket: (url) => {
      const socket = new FakeSocket(url)
      sockets.push(socket)
      return socket
    },
    audio: () => audio,
    onVoice: (which, why) => told.push([which, why]),
  })
  const socket = () => sockets.at(-1) as FakeSocket
  return { voice, sockets, socket, audio, tickets, told }
}

/** Starts an answer and lets the ticket arrive and the connection open. */
async function connected(r: ReturnType<typeof rig>) {
  r.voice.begin?.()
  await vi.advanceTimersByTimeAsync(0)
  r.socket().open()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
})
afterEach(() => vi.useRealTimers())

/* ── the ticket ─────────────────────────────────────────────────────────── */

describe('fetchSpeakTicket', () => {
  const answer = (status: number, body: unknown = {}) => () => Promise.resolve(Response.json(body, { status }))

  it('asks the site’s own function, without a preflight, and hands back the token and the voice', async () => {
    const calls: Array<[string, RequestInit | undefined]> = []
    const ticket = await fetchSpeakTicket((url, init) => {
      calls.push([String(url), init])
      return Promise.resolve(Response.json({ token: 'sutkn_x', voiceId: 'v', model: 'm' }))
    })
    expect(ticket).toEqual({ token: 'sutkn_x', voiceId: 'v', model: 'm' })
    expect(calls).toEqual([[SPEAK_ENDPOINT, { method: 'POST' }]])
  })

  it('says why there is no natural voice', async () => {
    await expect(fetchSpeakTicket(answer(503))).rejects.toEqual(new SpeakError('off'))
    await expect(fetchSpeakTicket(answer(403))).rejects.toEqual(new SpeakError('off'))
    await expect(fetchSpeakTicket(answer(429))).rejects.toEqual(new SpeakError('limit'))
    await expect(fetchSpeakTicket(answer(502))).rejects.toEqual(new SpeakError('failed'))
    await expect(fetchSpeakTicket(answer(200, {}))).rejects.toEqual(new SpeakError('failed'))
    await expect(fetchSpeakTicket(() => Promise.reject(new TypeError('offline')))).rejects.toEqual(new SpeakError('failed'))
  })
})

/* ── the voice ──────────────────────────────────────────────────────────── */

describe('the natural voice', () => {
  it('connects while the model is thinking, with the ticket, to the voice it names', async () => {
    const r = rig()
    r.voice.begin?.()
    expect(r.tickets.asked).toBe(1)
    await vi.advanceTimersByTimeAsync(0)

    const url = new URL(r.socket().url)
    expect(url.origin + url.pathname).toBe('wss://api.elevenlabs.io/v1/text-to-speech/voice-1/stream-input')
    expect(url.searchParams.get('single_use_token')).toBe('sutkn_1')
    expect(url.searchParams.get('model_id')).toBe('eleven_flash_v2_5')
    expect(url.searchParams.get('output_format')).toBe('pcm_24000')
    expect(url.searchParams.get('sync_alignment')).toBe('true')

    expect(r.socket().sent).toEqual([])
    r.socket().open()
    expect(r.socket().sent[0]).toMatchObject({ text: ' ' })
    expect(r.told).toEqual([['natural', undefined]])
  })

  it('sends each sentence the moment it is known, and closes the stream when the answer is complete', async () => {
    const r = rig()
    r.voice.begin?.()
    r.voice.prepare?.(S1)
    await vi.advanceTimersByTimeAsync(0)
    r.socket().open()
    expect(r.socket().texts).toEqual([`${S1} `])
    expect(r.socket().sent[1]).toMatchObject({ flush: true })

    r.voice.prepare?.(S2)
    expect(r.socket().texts).toEqual([`${S1} `, `${S2} `])
    r.voice.end?.()
    expect(r.socket().texts).toEqual([`${S1} `, `${S2} `, ''])
  })

  it('plays a sentence when its turn comes, and reports back once it has been heard', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.socket().say(audioFor(`${S1} `, 2))

    const done = vi.fn()
    r.voice.speak(S1, done)
    expect(r.audio.played).toHaveLength(1)
    expect(r.audio.played[0].start).toBe(1000)

    await vi.advanceTimersByTimeAsync(1900)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(150)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('captions each sentence from the letters’ own timing when ElevenLabs’ audio pieces cross sentence boundaries (recorded)', async () => {
    // Recorded 2026-12-17: one piece of audio carried the end of a sentence and the
    // start of the next. Filed under the first sentence, the next one's words were
    // said without a caption, and the caption stood still for seven seconds.
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.voice.prepare?.(S2)
    const all = `${S1} ${S2} `
    const cut = S1.length - 6 // inside S1's last word
    r.socket().say(audioFor(all.slice(0, cut), 2))
    r.socket().say(audioFor(all.slice(cut), 2))

    const first = vi.fn()
    const saidFirst: number[] = []
    r.voice.speak(S1, first, (n) => saidFirst.push(n))
    await vi.advanceTimersByTimeAsync(2100)
    expect(first).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(400)
    expect(first).toHaveBeenCalledTimes(1)
    expect(saidFirst.at(-1)).toBe(S1.length)

    const second = vi.fn()
    const saidSecond: number[] = []
    r.voice.speak(S2, second, (n) => saidSecond.push(n))
    await vi.advanceTimersByTimeAsync(600)
    expect(saidSecond.at(-1)).toBeGreaterThan(2)
    expect(saidSecond.at(-1)).toBeLessThan(S2.length)
    await vi.advanceTimersByTimeAsync(1200)
    expect(second).toHaveBeenCalledTimes(1)
    expect(saidSecond.at(-1)).toBe(S2.length)
    // Nothing was played twice, and nothing waited for its sentence's turn.
    expect(r.audio.played.map((p) => [p.start, p.end])).toEqual([
      [1000, 1002],
      [1002, 1004],
    ])
  })

  it('reads letter times counted from the start of the answer, as the service sends them (recorded)', async () => {
    // Recorded 2026-12-18, Brian on the live site: every piece's letter times ran on from the
    // pieces before it (the documentation says they are per piece). Read as per piece, the
    // captions fell further behind at each join and the answer was "spoken" for 11 s after
    // the audio ended.
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.voice.prepare?.(S2)
    const all = `${S1} ${S2} `
    const cut = 16
    r.socket().say(audioFor(all.slice(0, cut), 1, 0))
    r.socket().say(audioFor(all.slice(cut, S1.length + 1), 1, 1000))
    r.socket().say(audioFor(all.slice(S1.length + 1), 2, 2000))

    const first = vi.fn()
    r.voice.speak(S1, first)
    await vi.advanceTimersByTimeAsync(2050)
    expect(first).toHaveBeenCalledTimes(1)

    const second = vi.fn()
    const said: number[] = []
    r.voice.speak(S2, second, (n) => said.push(n))
    await vi.advanceTimersByTimeAsync(1000)
    expect(said.at(-1)).toBeGreaterThan(5)
    expect(said.at(-1)).toBeLessThan(S2.length)
    await vi.advanceTimersByTimeAsync(1000)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('reads letter times that start again at a new sentence, too', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.voice.prepare?.(S2)
    const half = Math.floor(`${S1} `.length / 2)
    r.socket().say(audioFor(`${S1} `.slice(0, half), 1, 0))
    r.socket().say(audioFor(`${S1} `.slice(half), 1, 1000))
    r.socket().say(audioFor(`${S2} `, 1.5, 0))

    const first = vi.fn()
    r.voice.speak(S1, first)
    await vi.advanceTimersByTimeAsync(2050)
    expect(first).toHaveBeenCalledTimes(1)
    const second = vi.fn()
    r.voice.speak(S2, second)
    await vi.advanceTimersByTimeAsync(1500)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('plays the answer as one stream: audio that arrives late follows straight on from what came before', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.voice.prepare?.(S2)
    const half = `${S1} `.length / 2
    r.socket().say(audioFor(`${S1} `.slice(0, half), 1))
    expect(r.audio.played).toHaveLength(0)

    const first = vi.fn()
    r.voice.speak(S1, first)
    r.socket().say(audioFor(`${S1} `.slice(half), 1))
    r.socket().say(audioFor(`${S2} `, 1.5))
    expect(r.audio.played.map((p) => [p.start, p.end])).toEqual([
      [1000, 1001],
      [1001, 1002],
      [1002, 1003.5],
    ])

    await vi.advanceTimersByTimeAsync(2050)
    expect(first).toHaveBeenCalledTimes(1)
    const second = vi.fn()
    r.voice.speak(S2, second)
    expect(r.audio.played).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(1600)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('does not call a sentence heard while the rest of its audio is still to come', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.socket().say(audioFor(`${S1} `.slice(0, 10), 0.5))
    const done = vi.fn()
    r.voice.speak(S1, done)
    await vi.advanceTimersByTimeAsync(1500)
    expect(done).not.toHaveBeenCalled()
    r.socket().say(audioFor(`${S1} `.slice(10), 0.5))
    await vi.advanceTimersByTimeAsync(600)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('reports the words as they are heard, from the timings sent with the audio', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.socket().say(audioFor(`${S1} `, 3.4))
    const said: number[] = []
    r.voice.speak(S1, () => {}, (n) => said.push(n))

    await vi.advanceTimersByTimeAsync(1000)
    const early = said.at(-1) ?? 0
    expect(early).toBeGreaterThan(5)
    expect(early).toBeLessThan(15)
    await vi.advanceTimersByTimeAsync(2500)
    expect(said.at(-1)).toBe(S1.length)
    expect([...said].sort((a, b) => a - b)).toEqual(said)
  })

  it('stops the sound at once when cancelled, and plays nothing that arrives after', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.voice.prepare?.(S2)
    r.socket().say(audioFor(`${S1} `, 2))
    r.voice.speak(S1, () => {})

    r.voice.cancel()
    expect(r.audio.played.every((p) => p.stopped)).toBe(true)
    expect(r.socket().closed).toBe(true)
    r.socket().say(audioFor(`${S2} `, 1))
    expect(r.audio.played).toHaveLength(1)
  })

  it('reports a sentence it was speaking when cancelled as over, once', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.socket().say(audioFor(`${S1} `, 2))
    const done = vi.fn()
    r.voice.speak(S1, done)
    r.voice.cancel()
    expect(done).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('opens a new connection with a new ticket for the next answer', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.voice.end?.()
    r.socket().say(audioFor(`${S1} `, 1))
    r.socket().say({ isFinal: true })
    r.socket().drop()
    r.voice.speak(S1, () => {})
    await vi.advanceTimersByTimeAsync(1100)

    r.voice.begin?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(r.tickets.asked).toBe(2)
    expect(r.sockets).toHaveLength(2)
    expect(new URL(r.socket().url).searchParams.get('single_use_token')).toBe('sutkn_2')
  })
})

/** A sentence shown without a voice: over at once, the whole of it on screen, nothing played. */
async function unvoiced(r: ReturnType<typeof rig>, text: string) {
  const done = vi.fn()
  const said: number[] = []
  r.voice.speak(text, done, (n) => said.push(n))
  await vi.advanceTimersByTimeAsync(0)
  return { done, said }
}

describe('when the natural voice cannot be had', () => {
  it('shows the answer in writing when it is not set up, and stops asking for the rest of the visit', async () => {
    const r = rig({ ticket: () => Promise.reject(new SpeakError('off')) })
    r.voice.begin?.()
    r.voice.prepare?.(S1)
    await vi.advanceTimersByTimeAsync(0)
    const { done, said } = await unvoiced(r, S1)
    expect(done).toHaveBeenCalledTimes(1)
    expect(said.at(-1)).toBe(S1.length)
    expect(r.audio.played).toEqual([])
    expect(r.told).toEqual([['none', 'off']])

    let asked = 0
    const again = rig({
      ticket: () => {
        asked++
        return Promise.reject(new SpeakError('limit'))
      },
    })
    again.voice.begin?.()
    await vi.advanceTimersByTimeAsync(0)
    again.voice.begin?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(asked).toBe(1)
    expect(again.told).toEqual([['none', 'limit']])
  })

  it('tries again with the next answer after a ticket that failed for no lasting reason', async () => {
    let asked = 0
    const r = rig({
      ticket: () => {
        asked++
        return asked === 1
          ? Promise.reject(new SpeakError('failed'))
          : Promise.resolve({ token: 't', voiceId: 'v', model: 'm' })
      },
    })
    r.voice.begin?.()
    await vi.advanceTimersByTimeAsync(0)
    const { done } = await unvoiced(r, S1)
    expect(done).toHaveBeenCalledTimes(1)
    r.voice.begin?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(asked).toBe(2)
    expect(r.sockets).toHaveLength(1)
  })

  it('shows what is left of an answer in writing when the connection drops', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.voice.prepare?.(S2)
    r.socket().say(audioFor(`${S1} `, 1))
    r.socket().drop()

    const first = vi.fn()
    r.voice.speak(S1, first)
    expect(r.audio.played).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1100)
    expect(first).toHaveBeenCalledTimes(1)

    const { done, said } = await unvoiced(r, S2)
    expect(done).toHaveBeenCalledTimes(1)
    expect(said.at(-1)).toBe(S2.length)
    expect(r.audio.played).toHaveLength(1)
    expect(r.told.at(-1)).toEqual(['none', 'failed'])
  })

  it('does not wait for ever for audio that never comes', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    const done = vi.fn()
    r.voice.speak(S1, done)
    await vi.advanceTimersByTimeAsync(3900)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(done).toHaveBeenCalledTimes(1)
    expect(r.socket().closed).toBe(true)
  })

  it('does not take a passing error from the service for the end of the allowance', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.socket().say({ error: 'input_timeout_exceeded', message: 'No text was received in time.' })
    const { done } = await unvoiced(r, S1)
    expect(done).toHaveBeenCalledTimes(1)
    expect(r.told.at(-1)).toEqual(['none', 'failed'])
    r.voice.begin?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(r.tickets.asked).toBe(2)
  })

  it('lets an answer with nothing to say end quietly', async () => {
    const r = rig()
    await connected(r)
    r.voice.end?.()
    r.socket().drop()
    expect(r.told).toEqual([['natural', undefined]])
  })

  it('counts letters as the service does, so an emoji does not throw out the timing', async () => {
    const r = rig()
    await connected(r)
    const text = 'Great work 👍 here.'
    r.voice.prepare?.(text)
    r.socket().say(audioFor(`${text} `, 1))
    const done = vi.fn()
    const said: number[] = []
    r.voice.speak(text, done, (n) => said.push(n))
    await vi.advanceTimersByTimeAsync(1100)
    expect(done).toHaveBeenCalledTimes(1)
    expect(said.at(-1)).toBe(text.length)
    expect(r.audio.played).toHaveLength(1)
  })

  it('takes a refusal from the service over the connection as the end of the natural voice for the visit', async () => {
    const r = rig()
    await connected(r)
    r.voice.prepare?.(S1)
    r.socket().say({ error: 'quota_exceeded', message: 'This request exceeds your quota.' })
    const { done } = await unvoiced(r, S1)
    expect(done).toHaveBeenCalledTimes(1)
    expect(r.told.at(-1)).toEqual(['none', 'limit'])
    r.voice.begin?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(r.tickets.asked).toBe(1)
  })
})
