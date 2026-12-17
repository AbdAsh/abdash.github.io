import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  createBrowserRecognition,
  createBrowserSynthesis,
  createVoiceLoop,
  freshSpeech,
  isSpeechSupported,
  RecognitionError,
  speechOutput,
  type RecognitionBackend,
  type RecognitionEvent,
  type SynthesisBackend,
  type VoiceState,
} from './voice'

/* ════════════════════════════════════════════════════════════════════════
   Fake backends.

   The whole point of this file is that the two bugs which make a hand-built
   voice loop feel broken — Chromium's spurious `onend`, and the loop hearing
   its own synthesised speech — are invisible without a fake recognition
   backend you can drive frame by frame. A real microphone cannot be made to
   misbehave on demand.

   The sequences marked "recorded" below are not invented. They are what
   Chrome 155 delivered on 2026-12-11 when a synthetic voice, and the loop's
   own speech fed back as an echo, were played into its microphone.
   ═══════════════════════════════════════════════════════════════════════ */

class FakeRecognition implements RecognitionBackend {
  pace?: RecognitionBackend['pace']
  startCalls = 0
  stopCalls = 0
  abortCalls = 0
  running = false

  onresult: ((e: RecognitionEvent) => void) | null = null
  onend: (() => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null

  start(): void {
    // The real API throws InvalidStateError if start() is called while running.
    // The loop must never do that, so make it loud here.
    if (this.running) throw new Error('InvalidStateError: recognition already started')
    this.running = true
    this.startCalls++
  }

  stop(): void {
    this.stopCalls++
    this.running = false
  }

  abort(): void {
    this.abortCalls++
    this.running = false
  }

  emit(transcript: string, confidence: number, isFinal: boolean): void {
    this.onresult?.({ transcript, confidence, isFinal })
  }

  /** An interim result in one piece. A browser that does not say how settled
   *  the text is reports 0 here. */
  emitInterim(transcript: string, confidence = 0.9): void {
    this.emit(transcript, confidence, false)
  }

  /**
   * An interim result as Chrome delivers it: the text not yet final, in pieces,
   * each with its stability. Recorded values are 0.9 for an opening Chrome has
   * stopped revising and 0.01 for the tail it is still changing.
   */
  emitParts(parts: Array<[transcript: string, stability: number]>): void {
    this.onresult?.({
      transcript: parts.map(([text]) => text).join(''),
      confidence: Math.max(...parts.map(([, stability]) => stability)),
      isFinal: false,
      parts: parts.map(([transcript, confidence]) => ({ transcript, confidence })),
    })
  }

  fail(error: string): void {
    this.onerror?.({ error })
  }

  emitFinal(transcript: string, confidence = 0.95): void {
    this.emit(transcript, confidence, true)
  }

  /** Chromium ends the recognition session on its own schedule, mid-turn. */
  spuriousEnd(): void {
    this.running = false
    this.onend?.()
  }
}

class FakeSynthesis implements SynthesisBackend {
  spoken: string[] = []
  cancels = 0
  cancelledAt: number | null = null
  /** Answers it was told to get ready for, sentences handed over ahead of their
   *  turn, and answers it was told are complete. */
  begins = 0
  prepared: string[] = []
  finishes = 0
  /** How far into each sentence it has got, reported as a voice that knows would. */
  progress: Array<(said: number) => void> = []
  private pending: (() => void)[] = []

  begin(): void {
    this.begins++
  }

  prepare(text: string): void {
    this.prepared.push(text)
  }

  end(): void {
    this.finishes++
  }

  speak(text: string, onDone: () => void, onProgress?: (said: number) => void): void {
    this.spoken.push(text)
    this.pending.push(onDone)
    this.progress.push(onProgress ?? (() => {}))
  }

  cancel(): void {
    this.cancels++
    this.cancelledAt = Date.now()
    this.pending = []
  }

  /** Hands over the sentences in flight, for a test to report on when it likes. */
  takePending(): Array<() => void> {
    const taken = this.pending
    this.pending = []
    return taken
  }

  get speaking(): boolean {
    return this.pending.length > 0
  }

  /** Simulate the current utterance reaching its end. */
  finish(): void {
    this.pending.shift()?.()
  }

  /** Drain every queued utterance, as a real synthesiser eventually would. */
  finishAll(limit = 20): void {
    for (let i = 0; i < limit && this.speaking; i++) this.finish()
  }
}

function scriptedAsk(tokens: string[]) {
  const calls: string[] = []
  const fn = (question: string): AsyncIterable<string> => {
    calls.push(question)
    return (async function* () {
      for (const t of tokens) yield t
    })()
  }
  return Object.assign(fn, { calls })
}

const ANSWER = [
  'Abdulrahman ',
  'is a senior frontend engineer. ',
  'He works in Istanbul.',
]

function harness(opts: { tokens?: string[]; silenceMs?: number; fallback?: boolean } = {}) {
  const recognition = new FakeRecognition()
  /** What the loop listens through when the browser's recogniser cannot. */
  const fallback = new FakeRecognition()
  const synthesis = new FakeSynthesis()
  const ask = scriptedAsk(opts.tokens ?? ANSWER)
  const states: VoiceState[] = []
  const transcripts: Array<{ text: string; final: boolean }> = []
  /** What of the answer the loop said had been spoken, each time it said so. */
  const said: string[] = []
  const errors: unknown[] = []
  const moves = { made: 0, told: 0 }

  const loop = createVoiceLoop({
    ask,
    silenceMs: opts.silenceMs ?? 900,
    createRecognition: () => recognition,
    createSynthesis: () => synthesis,
    onError: (e) => errors.push(e),
    onSpoken: (text) => said.push(text),
    ...(opts.fallback
      ? {
          fallbackRecognition: () => {
            moves.made++
            return fallback
          },
          onFallback: () => moves.told++,
        }
      : {}),
  })
  loop.onState((s) => states.push(s))
  loop.onTranscript((text, final) => transcripts.push({ text, final }))

  return { loop, recognition, fallback, moves, synthesis, ask, states, transcripts, said, errors }
}

/** Runs one full turn up to the point where the loop is speaking the answer. */
async function driveToSpeaking(h: ReturnType<typeof harness>, question = 'tell me about recto') {
  h.loop.start()
  h.recognition.emitFinal(question)
  await vi.advanceTimersByTimeAsync(900)
  expect(h.loop.state).toBe('speaking')
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

/* ═══════════════════════════════════════════════════════════════════════ */

describe('voice loop', () => {
  it('moves idle → listening → thinking → speaking → listening across one turn', async () => {
    const h = harness()

    expect(h.loop.state).toBe('idle')

    h.loop.start()
    expect(h.loop.state).toBe('listening')
    expect(h.recognition.startCalls).toBe(1)

    h.recognition.emitInterim('what does he')
    h.recognition.emitFinal('what does he do')

    // Sustained silence is what ends the turn.
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual(['what does he do'])
    expect(h.synthesis.spoken.length).toBeGreaterThan(0)

    // Let every queued utterance play out.
    h.synthesis.finishAll()

    expect(h.states).toEqual(['listening', 'thinking', 'speaking', 'listening'])
  })

  it('speaks the answer in sentence-sized chunks so speech starts before the stream ends', async () => {
    const h = harness()
    await driveToSpeaking(h, 'who is he')

    // The first sentence must already be at the synthesiser, not the whole answer.
    expect(h.synthesis.spoken[0]).toBe('Abdulrahman is a senior frontend engineer.')
    h.synthesis.finishAll()
    expect(h.synthesis.spoken).toEqual([
      'Abdulrahman is a senior frontend engineer.',
      'He works in Istanbul.',
    ])
  })

  it('ends a turn on sustained silence, not on the API onend event', async () => {
    const h = harness()
    h.loop.start()

    h.recognition.emitFinal('who is he')

    // Chromium fires onend mid-turn. That is not the user finishing.
    h.recognition.spuriousEnd()
    await vi.advanceTimersByTimeAsync(890)
    expect(h.ask.calls).toEqual([])

    // The silence timer, and only the silence timer, closes the turn.
    await vi.advanceTimersByTimeAsync(20)
    expect(h.ask.calls).toEqual(['who is he'])
  })

  it('restarts recognition after a spurious onend without emitting a turn', async () => {
    const h = harness()
    h.loop.start()
    expect(h.recognition.startCalls).toBe(1)

    h.recognition.emitInterim('tell me about')
    h.recognition.spuriousEnd()

    // Restarted, still listening, no turn emitted.
    expect(h.recognition.startCalls).toBe(2)
    expect(h.recognition.running).toBe(true)
    expect(h.loop.state).toBe('listening')
    expect(h.ask.calls).toEqual([])

    // Audio captured after the restart still belongs to the same turn.
    h.recognition.emitFinal('tell me about recto')
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual(['tell me about recto'])
  })

  it('keeps restarting across repeated spurious onends while the loop is active', async () => {
    const h = harness()
    h.loop.start()

    // Recorded: Chrome ends a session about 14.5 s after it last heard anything,
    // with no error.
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(14_500)
      h.recognition.spuriousEnd()
    }

    expect(h.recognition.startCalls).toBe(6)
    expect(h.loop.state).toBe('listening')
    expect(h.ask.calls).toEqual([])
    expect(h.errors).toEqual([])
  })

  it('does not restart recognition after stop()', async () => {
    const h = harness()
    h.loop.start()
    h.loop.stop()

    expect(h.loop.state).toBe('idle')
    expect(h.recognition.abortCalls).toBe(1)

    h.recognition.spuriousEnd()
    expect(h.recognition.startCalls).toBe(1)
    expect(h.loop.state).toBe('idle')
  })

  it('cancels synthesis within 200ms when the user speaks over it', async () => {
    const h = harness()
    await driveToSpeaking(h)

    const t0 = Date.now()
    h.recognition.emitInterim('actually wait', 0.9)

    expect(h.synthesis.cancels).toBe(1)
    expect(h.synthesis.cancelledAt! - t0).toBeLessThan(200)
    expect(h.loop.state).toBe('listening')
  })

  it('carries the interrupting words into the new turn', async () => {
    const h = harness()
    await driveToSpeaking(h)

    h.recognition.emitInterim('actually wait', 0.9)
    h.recognition.emitFinal('actually wait tell me about asksheet', 0.95)
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls[1]).toBe('actually wait tell me about asksheet')
  })

  it('abandons the interrupted answer instead of speaking it later', async () => {
    const h = harness()
    await driveToSpeaking(h)
    const spokenBefore = h.synthesis.spoken.length

    h.recognition.emitInterim('actually wait', 0.9)
    // Whatever the old turn had queued must never reach the synthesiser.
    await vi.advanceTimersByTimeAsync(50)
    expect(h.synthesis.spoken.length).toBe(spokenBefore)
    expect(h.loop.state).toBe('listening')
  })

  it('does not treat its own synthesised audio as user speech', async () => {
    const h = harness()
    await driveToSpeaking(h)
    expect(h.synthesis.spoken[0]).toBe('Abdulrahman is a senior frontend engineer.')

    // (a) The specified guard: a low-confidence result while answering is the
    //     loop hearing itself, not the visitor.
    h.recognition.emitInterim('abdulrahman is a senior', 0.2)
    expect(h.synthesis.cancels).toBe(0)
    expect(h.loop.state).toBe('speaking')

    // (b) Chromium reports confidence 0 on interim results, so the floor alone
    //     would either block every barge-in or let every echo through. When
    //     confidence is unknown, our own words coming back are recognisable by
    //     content.
    h.recognition.emitInterim('abdulrahman is a senior frontend engineer', 0)
    expect(h.synthesis.cancels).toBe(0)
    expect(h.loop.state).toBe('speaking')

    // (c) Unknown confidence but words we are not saying: a real interruption.
    h.recognition.emitInterim('stop stop stop', 0)
    expect(h.synthesis.cancels).toBe(1)
    expect(h.loop.state).toBe('listening')
  })

  it('never lets echoed audio become the next question', async () => {
    const h = harness()
    await driveToSpeaking(h)

    h.recognition.emitFinal('abdulrahman is a senior frontend engineer', 0.2)
    h.synthesis.finishAll()
    expect(h.loop.state).toBe('listening')

    // The echo must not be sitting in the buffer waiting to be asked.
    await vi.advanceTimersByTimeAsync(2000)
    expect(h.ask.calls).toEqual(['tell me about recto'])
  })

  it('drops duplicate final results for the same utterance', async () => {
    const h = harness()
    h.loop.start()

    h.recognition.emitFinal('what does he do')
    // Chromium re-delivers the same final around a session restart.
    h.recognition.spuriousEnd()
    h.recognition.emitFinal('what does he do')
    h.recognition.emitFinal('What does he do.')

    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual(['what does he do'])
  })

  it('still joins genuinely different finals within one turn', async () => {
    const h = harness()
    h.loop.start()

    h.recognition.emitFinal('what does he do')
    h.recognition.emitFinal('at cybernetic labs')
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual(['what does he do at cybernetic labs'])
  })

  it('reports interim and final transcripts to the UI', async () => {
    const h = harness()
    h.loop.start()

    h.recognition.emitInterim('what does')
    h.recognition.emitFinal('what does he do')

    expect(h.transcripts).toEqual([
      { text: 'what does', final: false },
      { text: 'what does he do', final: true },
    ])
  })

  it('does not fire a turn when the silence timer expires with nothing said', async () => {
    const h = harness()
    h.loop.start()

    await vi.advanceTimersByTimeAsync(5000)
    expect(h.ask.calls).toEqual([])
    expect(h.loop.state).toBe('listening')
  })

  it('routes typed questions through the same turn machinery', async () => {
    const h = harness()
    h.loop.start()

    h.loop.sendText('what does he do')
    await vi.advanceTimersByTimeAsync(0)

    expect(h.ask.calls).toEqual(['what does he do'])
    h.synthesis.finishAll()
    expect(h.loop.state).toBe('listening')
  })

  it('recovers to listening when the answer stream fails', async () => {
    const recognition = new FakeRecognition()
    const synthesis = new FakeSynthesis()
    const errors: unknown[] = []
    const loop = createVoiceLoop({
      ask: () =>
        (async function* () {
          throw new Error('rate limited')
          // eslint-disable-next-line no-unreachable
          yield ''
        })(),
      createRecognition: () => recognition,
      createSynthesis: () => synthesis,
      onError: (e) => errors.push(e),
    })

    loop.start()
    recognition.emitFinal('who is he')
    await vi.advanceTimersByTimeAsync(900)

    expect(errors).toHaveLength(1)
    expect(loop.state).toBe('listening')
  })

  it('stop() cancels synthesis and leaves nothing running', async () => {
    const h = harness()
    await driveToSpeaking(h)

    h.loop.stop()

    expect(h.synthesis.cancels).toBe(1)
    expect(h.recognition.abortCalls).toBe(1)
    expect(h.recognition.running).toBe(false)
    expect(h.loop.state).toBe('idle')
  })
})

/* ═══════════════════════════════════════════════════════════════════════ */

const KNOWN =
  'what does he do at his current job ' +
  'He is a senior engineer who builds document tools and voice agents. ' +
  'His latest project lets people chat with their own documents. ' +
  'He works mostly with TypeScript and Python. ' +
  'Since 2019 he has shipped six apps, including QuerySheet and GraphNote.'

describe('freshSpeech', () => {
  it('finds nothing new in the loop’s own words (recorded)', () => {
    for (const heard of [
      ' he is a senior engineer who builds document tools and voice agents',
      ' his latest project lets people chat with their own documents',
      ' he works mostly with typescript and python',
      // The recogniser spaces names its own way.
      ' since 2019 he has shipped six apps including query sheet and graph note',
      // Two sentences can arrive as one phrase.
      ' his latest project lets people chat with their own documents he works mostly with typescript and python',
    ]) {
      expect(freshSpeech(heard, KNOWN), heard).toEqual({ text: '', echoed: true })
    }
  })

  it('finds nothing new in own words cut off mid-word (recorded)', () => {
    for (const heard of [' he is a Sen', ' he is a senior engine', ' his latest project let', ' he works mostly with typ']) {
      expect(freshSpeech(heard, KNOWN), heard).toEqual({ text: '', echoed: true })
    }
  })

  it('finds nothing new in the question just asked, which the recogniser may still be finishing', () => {
    expect(freshSpeech('what does he do at his current job', KNOWN)).toEqual({ text: '', echoed: true })
  })

  it('leaves over a word the recogniser got wrong (recorded)', () => {
    expect(freshSpeech(' he is a senior engineer who built', KNOWN)).toEqual({ text: 'built', echoed: true })
  })

  it('separates a visitor’s words from the loop’s own before them (recorded)', () => {
    const heard = ' his latest project lets people chat with their own documents what about the other one'
    expect(freshSpeech(heard, KNOWN)).toEqual({ text: 'what about the other one', echoed: true })
  })

  it('keeps the visitor’s words as they were said', () => {
    const heard = 'He works mostly with TypeScript and Python. What about Rust, then?'
    expect(freshSpeech(heard, KNOWN)).toEqual({ text: 'What about Rust, then?', echoed: true })
  })

  it('takes a visitor on their own as all new (recorded)', () => {
    for (const heard of [' wait stop what about the other one', ' tell me about the document check project', ' stop']) {
      expect(freshSpeech(heard, KNOWN), heard).toEqual({ text: heard.trim(), echoed: false })
    }
  })

  it('does not take a short opening that happens to match for the loop’s own voice', () => {
    expect(freshSpeech('he is that so', KNOWN)).toEqual({ text: 'he is that so', echoed: false })
    expect(freshSpeech('and what about rust', KNOWN)).toEqual({ text: 'and what about rust', echoed: false })
  })

  it('needs an exact match before calling something very short its own', () => {
    expect(freshSpeech('he', KNOWN)).toEqual({ text: '', echoed: true })
    expect(freshSpeech('hey', KNOWN)).toEqual({ text: 'hey', echoed: false })
  })

  it('does not swallow a question that leads into words the answer used', () => {
    // The loop's own words come first in a phrase. A visitor's lead-in is not
    // a mishearing of them, however well the rest matches.
    for (const heard of [
      'what is his latest project called',
      'is typescript his main language',
      'which document tools does he build',
      'does he work mostly with python',
    ]) {
      expect(freshSpeech(heard, KNOWN), heard).toEqual({ text: heard, echoed: false })
    }
  })

  it('does not swallow a question that turns the answer’s own statement round', () => {
    // "He is a senior engineer." "Is he a senior engineer?" A short first word
    // found somewhere in a sentence is not enough to forgive what follows it.
    for (const heard of ['is he a senior engineer', 'is his latest project open source']) {
      expect(freshSpeech(heard, KNOWN), heard).toEqual({ text: heard, echoed: false })
    }
  })

  it('still knows its own sentence when the first word is one letter out', () => {
    expect(freshSpeech('this latest project lets people chat', KNOWN)).toEqual({ text: '', echoed: true })
    expect(freshSpeech('He works mostly with type script and Python', KNOWN)).toEqual({ text: '', echoed: true })
  })

  it('takes a few words for its own when they open one of its sentences', () => {
    const lines = ['He is a senior engineer who builds document tools.', 'His latest project lets people chat.']
    expect(freshSpeech('he is a stop', lines)).toEqual({ text: 'stop', echoed: true })
    expect(freshSpeech('his latest is he open to relocating', lines)).toEqual({ text: 'is he open to relocating', echoed: true })
    // Not when they only turn up somewhere inside one.
    expect(freshSpeech('a senior what', lines)).toEqual({ text: 'a senior what', echoed: false })
  })

  it('takes everything as new when the loop has said nothing', () => {
    expect(freshSpeech('what does he do', '')).toEqual({ text: 'what does he do', echoed: false })
  })
})

/* ═══════════════════════════════════════════════════════════════════════ */

describe('the loop against what Chrome really sends', () => {
  const SPOKEN = [
    'He is a senior engineer who builds document tools and voice agents. ',
    'His latest project lets people chat with their own documents. ',
    'He works mostly with TypeScript and Python.',
  ]
  const QUESTION = 'what does he do at his current job'

  it('does not interrupt itself when the microphone hears its own voice (recorded)', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)

    h.recognition.emitParts([[' he', 0.01]])
    h.recognition.emitParts([[' he is a Sen', 0.01]])
    h.recognition.emitParts([[' he is a senior engine', 0.01]])
    // This is the one that stopped it: a settled opening of its own sentence.
    h.recognition.emitParts([[' he', 0.9], [' is a senior engine', 0.01]])
    h.recognition.emitParts([[' he is a senior', 0.9], [' engineer who built', 0.01]])
    h.recognition.emitParts([[' he is a senior engineer who', 0.9], [' built', 0.01]])
    h.recognition.emitFinal(' he is a senior engineer who built', 0.87)

    expect(h.synthesis.cancels).toBe(0)
    expect(h.loop.state).toBe('speaking')
  })

  it('does not take the end of its own answer, arriving once it is quiet, for a question (recorded)', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.synthesis.finish()
    h.synthesis.finish() // on to the third sentence

    h.recognition.emitParts([[' he works mostly with typescript', 0.9], [' and python', 0.01]])
    h.synthesis.finishAll()
    expect(h.loop.state).toBe('listening')

    // 270 ms and 470 ms after the last utterance ended.
    await vi.advanceTimersByTimeAsync(270)
    h.recognition.emitParts([[' he works mostly with typescript and', 0.9], [' python', 0.01]])
    await vi.advanceTimersByTimeAsync(200)
    h.recognition.emitFinal(' he works mostly with typescript and python', 0.95)

    await vi.advanceTimersByTimeAsync(3000)
    expect(h.ask.calls).toEqual([QUESTION])
    expect(h.transcripts.filter((t) => t.text.includes('python'))).toEqual([])
  })

  it('hears a visitor as usual once its own voice has died away', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.synthesis.finishAll()

    await vi.advanceTimersByTimeAsync(4000)
    // Even words the answer used: by now they can only be the visitor's.
    h.recognition.emitFinal('typescript and python', 0.95)
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual([QUESTION, 'typescript and python'])
  })

  it('lets a visitor talk over it through the speakers, and opens the turn with their words alone (recorded)', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.synthesis.finish() // on to the second sentence
    const own = ' his latest project lets people chat with their own documents'

    h.recognition.emitParts([[own, 0.9]])
    expect(h.synthesis.cancels).toBe(0)

    // The visitor's words first appear in the part Chrome is still changing.
    h.recognition.emitParts([[own, 0.9], [' what about the other one', 0.01]])
    expect(h.synthesis.cancels).toBe(0)

    h.recognition.emitParts([[own + ' what about the other one', 0.9]])
    expect(h.synthesis.cancels).toBe(1)
    expect(h.loop.state).toBe('listening')
    expect(h.transcripts.at(-1)).toEqual({ text: 'what about the other one', final: false })

    h.recognition.emitFinal(own + ' what about the other one', 0.9)
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual([QUESTION, 'what about the other one'])
  })

  it('asks nothing when the recogniser withdraws the words that interrupted (recorded)', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.synthesis.finish() // on to the second sentence
    const own = ' his latest project lets people chat with their own documents'

    h.recognition.emitParts([[own + ' what about the other one', 0.9]])
    expect(h.loop.state).toBe('listening')
    // Chrome's final for the phrase came back without them.
    h.recognition.emitFinal(own, 0.97)

    expect(h.transcripts.at(-1)).toEqual({ text: '', final: false })
    await vi.advanceTimersByTimeAsync(3000)
    expect(h.ask.calls).toEqual([QUESTION])
  })

  it('does not mistake the echo of an answer it has just dropped for the visitor', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.recognition.emitParts([[' he is a senior engineer who', 0.9], [' builds', 0.01]])

    // A typed question cuts the answer off, and the recogniser is still
    // finishing what it heard of it.
    h.loop.sendText('what about rust')
    h.recognition.emitFinal(' he is a senior engineer who builds document', 0.94)
    await vi.advanceTimersByTimeAsync(3000)

    expect(h.synthesis.cancels).toBe(1)
    expect(h.ask.calls).toEqual([QUESTION, 'what about rust'])
  })

  it('does not ask a question twice when the recogniser finishes it late', async () => {
    const h = harness({ tokens: SPOKEN })
    h.loop.start()

    h.recognition.emitParts([['what does he do at his current', 0.9], [' job', 0.01]])
    // No final within the silence window: the turn closes on what was heard.
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual([QUESTION])

    h.recognition.emitFinal(QUESTION, 0.96)

    await vi.advanceTimersByTimeAsync(3000)
    expect(h.synthesis.cancels).toBe(0)
    expect(h.ask.calls).toEqual([QUESTION])
  })

  it('does not ask a question twice when the answer fails and the final comes after', async () => {
    const recognition = new FakeRecognition()
    const asked: string[] = []
    const loop = createVoiceLoop({
      ask: (question) => {
        asked.push(question)
        return (async function* () {
          throw new Error('rate limited')
          // eslint-disable-next-line no-unreachable
          yield ''
        })()
      },
      createRecognition: () => recognition,
      createSynthesis: () => new FakeSynthesis(),
      onError: () => {},
    })
    loop.start()

    recognition.emitParts([['what does he do at his current', 0.9], [' job', 0.01]])
    await vi.advanceTimersByTimeAsync(900)
    expect(loop.state).toBe('listening')

    recognition.emitFinal(QUESTION, 0.96)
    await vi.advanceTimersByTimeAsync(3000)
    expect(asked).toEqual([QUESTION])
  })

  it('does not ask a phrase a third time when it was cut into two turns and its final comes last', async () => {
    // Results that stall for longer than the silence window, as on a bad
    // connection: the turn closes on half a phrase, twice, and then the
    // recogniser delivers the whole of it.
    const h = harness({ tokens: SPOKEN })
    h.loop.start()

    h.recognition.emitParts([['what does he do', 0.9]])
    await vi.advanceTimersByTimeAsync(900)
    h.recognition.emitParts([['what does he do at his current job', 0.9]])
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual(['what does he do', 'at his current job'])

    h.recognition.emitFinal('what does he do at his current job', 0.96)
    await vi.advanceTimersByTimeAsync(3000)
    expect(h.ask.calls).toEqual(['what does he do', 'at his current job'])
  })

  it('takes words added after the turn closed as a new turn', async () => {
    const h = harness({ tokens: SPOKEN })
    h.loop.start()

    h.recognition.emitParts([['what does he do', 0.9]])
    await vi.advanceTimersByTimeAsync(900)
    h.recognition.emitFinal('what does he do when a project is late', 0.95)

    expect(h.loop.state).toBe('listening')
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual(['what does he do', 'when a project is late'])
  })

  it('stops for a single clear word, and does not send it as a question (recorded)', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)

    // One word never reaches a settled interim: Chrome sent this, then the final.
    h.recognition.emitParts([[' stop', 0.01]])
    expect(h.synthesis.cancels).toBe(0)
    h.recognition.emitFinal(' stop', 0.96)
    expect(h.synthesis.cancels).toBe(1)
    expect(h.loop.state).toBe('listening')

    await vi.advanceTimersByTimeAsync(3000)
    expect(h.ask.calls).toEqual([QUESTION])
    expect(h.loop.state).toBe('listening')
    expect(h.transcripts.at(-1)).toEqual({ text: '', final: true })
  })

  it('still asks when "stop" or "wait" opens a real question (recorded)', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)

    h.recognition.emitParts([[' wait', 0.9], [' stop what', 0.01]])
    h.recognition.emitFinal(' wait stop what about the other one', 0.97)
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual([QUESTION, 'wait stop what about the other one'])
  })

  it('stops speaking when told to, keeps listening, and is not fooled by its own last words', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.recognition.emitParts([[' he is a senior engineer who', 0.9], [' builds', 0.01]])

    // The button: the sure way to interrupt when it cannot hear over its own voice.
    h.loop.interrupt()
    expect(h.synthesis.cancels).toBe(1)
    expect(h.loop.state).toBe('listening')

    h.recognition.emitFinal(' he is a senior engineer who builds document', 0.94)
    await vi.advanceTimersByTimeAsync(3000)
    expect(h.ask.calls).toEqual([QUESTION])

    // And the rest of the answer it dropped never reaches the synthesiser.
    expect(h.synthesis.spoken).toEqual(['He is a senior engineer who builds document tools and voice agents.'])
  })

  it('has nothing to interrupt when it is only listening', () => {
    const h = harness()
    h.loop.start()
    h.recognition.emitInterim('what does')

    h.loop.interrupt()

    expect(h.synthesis.cancels).toBe(0)
    expect(h.transcripts.at(-1)).toEqual({ text: 'what does', final: false })
  })

  it('hears a follow-up that mentions what the answer just said, whole and once', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.synthesis.finish()
    h.synthesis.finish() // on to the third sentence
    h.recognition.emitParts([[' he works mostly with typescript', 0.9], [' and python', 0.01]])
    h.synthesis.finishAll()
    h.recognition.emitFinal(' he works mostly with typescript and python', 0.95)

    // A second later, as people do. One result every 300 ms, then the final.
    await vi.advanceTimersByTimeAsync(1000)
    for (const soFar of [' what', ' what is', ' what is his', ' what is his latest', ' what is his latest project', ' what is his latest project called']) {
      h.recognition.emitParts([[soFar, 0.01]])
      await vi.advanceTimersByTimeAsync(300)
    }
    h.recognition.emitFinal(' what is his latest project called', 0.95)
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual([QUESTION, 'what is his latest project called'])
  })

  it('hears the same follow-up when it starts the moment the answer ends', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.synthesis.finishAll()

    await vi.advanceTimersByTimeAsync(300)
    for (const soFar of [' does he', ' does he work mostly', ' does he work mostly with python']) {
      h.recognition.emitParts([[soFar, 0.9]])
      await vi.advanceTimersByTimeAsync(300)
    }
    h.recognition.emitFinal(' does he work mostly with python', 0.95)
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual([QUESTION, 'does he work mostly with python'])
  })

  it('hears a question said over the answer that mentions it, whole and once', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)

    // Headphones: nothing of the answer comes back.
    h.recognition.emitParts([[' what', 0.9], [' is his', 0.01]])
    expect(h.synthesis.cancels).toBe(0) // one word could as well be its own, misheard
    h.recognition.emitParts([[' what is', 0.9], [' his latest', 0.01]])
    expect(h.synthesis.cancels).toBe(1)
    h.recognition.emitParts([[' what is his latest project', 0.9], [' called', 0.01]])
    h.recognition.emitFinal(' what is his latest project called', 0.95)
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual([QUESTION, 'what is his latest project called'])
  })

  it('does not close a turn on its first words while the phrase is still growing', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)
    h.synthesis.finish()
    h.synthesis.finish() // on to the third sentence
    h.recognition.emitParts([[' he works mostly with typescript', 0.9]])
    h.synthesis.finishAll()

    // The visitor comes in on the tail of the answer, in the same phrase.
    h.recognition.emitParts([[' he works mostly with typescript and python and what about rust', 0.9]])
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(400)
      // A result that adds nothing of theirs: the recogniser going over its own words again.
      h.recognition.emitParts([[' he works mostly with typescript and python', 0.9], [' and', 0.01]])
    }
    expect(h.ask.calls).toEqual([QUESTION])

    h.recognition.emitFinal(' he works mostly with typescript and python and what about rust for the backend', 0.95)
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual([QUESTION, 'and what about rust for the backend'])
  })

  it('stops for "stop" said over its own voice, and sends nothing (speakers)', async () => {
    for (const own of [' he is a', ' he is a senior engineer']) {
      const h = harness({ tokens: SPOKEN })
      await driveToSpeaking(h, QUESTION)

      h.recognition.emitParts([[own, 0.9], [' stop', 0.01]])
      expect(h.synthesis.cancels, own).toBe(0)
      h.recognition.emitFinal(`${own} stop`, 0.95)
      expect(h.synthesis.cancels, own).toBe(1)

      await vi.advanceTimersByTimeAsync(3000)
      expect(h.ask.calls, own).toEqual([QUESTION])
      expect(h.loop.state, own).toBe('listening')
    }
  })

  it('asks only the visitor’s part of a phrase that opens with a few of its own words', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)

    h.recognition.emitParts([[' he is a is he open to relocating', 0.9], [' abroad', 0.01]])
    expect(h.loop.state).toBe('listening')
    h.recognition.emitFinal(' he is a is he open to relocating abroad', 0.95)
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual([QUESTION, 'is he open to relocating abroad'])
  })

  it('does not stop when the first word of its own sentence comes back one letter out', async () => {
    const h = harness({ tokens: ['His latest project lets people chat with their own documents. ', 'He works mostly with Python.'] })
    // A question with no "this" hiding in it ("at his", "project his").
    await driveToSpeaking(h, 'tell me about him')

    h.recognition.emitParts([[' this', 0.9], [' latest project', 0.01]])
    h.recognition.emitParts([[' this latest project', 0.9], [' lets people', 0.01]])
    h.recognition.emitFinal(' this latest project lets people chat with their own documents', 0.93)

    expect(h.synthesis.cancels).toBe(0)
    expect(h.loop.state).toBe('speaking')
  })

  it('takes a final the browser gives no confidence for as a guess it may still replace', async () => {
    // Chrome on Android: each revision of a phrase is marked final, with
    // confidence 0 until the last.
    const h = harness()
    h.loop.start()

    h.recognition.emitFinal('what did he', 0)
    h.recognition.emitFinal('what did he build at cyber', 0)
    h.recognition.emitFinal('what did he build at cybernetic labs', 0.92)
    await vi.advanceTimersByTimeAsync(900)

    expect(h.ask.calls).toEqual(['what did he build at cybernetic labs'])
  })

  it('lets a prepared question replace words still being said, and their final with them', async () => {
    const h = harness({ tokens: SPOKEN })
    h.loop.start()

    h.recognition.emitParts([[' what did he', 0.9], [' study', 0.01]])
    await vi.advanceTimersByTimeAsync(300)
    h.loop.sendText('Which languages does he speak?')
    await vi.advanceTimersByTimeAsync(100)
    h.recognition.emitFinal(' what did he study', 0.95)
    await vi.advanceTimersByTimeAsync(3000)

    expect(h.synthesis.cancels).toBe(0)
    expect(h.ask.calls).toEqual(['Which languages does he speak?'])
  })

  it('is not put out of step by a voice that reports a cancelled sentence late', async () => {
    const recognition = new FakeRecognition()
    const synthesis = new FakeSynthesis()
    const loop = createVoiceLoop({
      // The second sentence of an answer arrives a little after the first.
      ask: () =>
        (async function* () {
          yield 'He is a senior engineer. '
          await new Promise((resolve) => setTimeout(resolve, 200))
          yield 'He works mostly with Python.'
        })(),
      createRecognition: () => recognition,
      createSynthesis: () => synthesis,
    })
    loop.start()
    loop.sendText('Who is he?')
    await vi.advanceTimersByTimeAsync(50)
    const dropped = synthesis.takePending()

    loop.sendText('And what does he use?')
    await vi.advanceTimersByTimeAsync(50)
    expect(synthesis.spoken).toHaveLength(2)
    // Only now does the voice say the first answer's sentence was cut off.
    for (const done of dropped) done()
    await vi.advanceTimersByTimeAsync(300)

    // The new answer's first sentence is still being said: its second waits.
    expect(synthesis.spoken).toHaveLength(2)
    expect(loop.state).toBe('speaking')
    synthesis.finish()
    expect(synthesis.spoken).toHaveLength(3)
  })

  it('does not stop for a scrap of sound', async () => {
    const h = harness({ tokens: SPOKEN })
    await driveToSpeaking(h, QUESTION)

    h.recognition.emitFinal(' uh', 0.9)
    h.recognition.emitFinal(' oh', 0.9)

    expect(h.synthesis.cancels).toBe(0)
    expect(h.loop.state).toBe('speaking')
  })

  it('goes on saying the sentence it was on when the answer breaks off, then listens', async () => {
    const recognition = new FakeRecognition()
    const synthesis = new FakeSynthesis()
    const errors: unknown[] = []
    const loop = createVoiceLoop({
      ask: () =>
        (async function* () {
          yield 'He is a senior engineer. '
          throw new Error('connection lost')
        })(),
      createRecognition: () => recognition,
      createSynthesis: () => synthesis,
      onError: (e) => errors.push(e),
    })

    loop.start()
    recognition.emitFinal('who is he')
    await vi.advanceTimersByTimeAsync(900)

    expect(errors).toHaveLength(1)
    // Not "listening" while its own voice is still in the room.
    expect(synthesis.speaking).toBe(true)
    expect(loop.state).toBe('speaking')

    synthesis.finish()
    expect(loop.state).toBe('listening')
  })
})

/* ═══════════════════════════════════════════════════════════════════════ */

describe('recognition that fails', () => {
  it('waits before trying again after an error', async () => {
    const h = harness()
    h.loop.start()

    h.recognition.fail('network')
    h.recognition.spuriousEnd()
    expect(h.recognition.startCalls).toBe(1)

    await vi.advanceTimersByTimeAsync(300)
    expect(h.recognition.startCalls).toBe(2)
    expect(h.loop.state).toBe('listening')
  })

  it('gives up, and says so, after three failures with nothing heard', async () => {
    const h = harness()
    h.loop.start()

    for (let i = 0; i < 3; i++) {
      h.recognition.fail('network')
      h.recognition.spuriousEnd()
      await vi.advanceTimersByTimeAsync(2000)
    }

    expect(h.loop.state).toBe('idle')
    expect(h.recognition.startCalls).toBe(3)
    const last = h.errors.at(-1)
    expect(last).toBeInstanceOf(RecognitionError)
    // Named for what kept going wrong, so the panel can say it in words.
    expect(last).toMatchObject({ code: 'network', fatal: true })

    // And stays stopped.
    await vi.advanceTimersByTimeAsync(10_000)
    expect(h.recognition.startCalls).toBe(3)
  })

  it('counts a session that dies at once, without a word or an error, as a failure', async () => {
    const h = harness()
    h.loop.start()

    for (let i = 0; i < 3; i++) {
      // Each session lasts 50 ms. The wait after it is only long enough for the
      // retry: a session left running longer would not have died at once.
      await vi.advanceTimersByTimeAsync(50)
      h.recognition.spuriousEnd()
      await vi.advanceTimersByTimeAsync(700)
    }

    expect(h.loop.state).toBe('idle')
    expect(h.errors.at(-1)).toMatchObject({ code: 'unavailable', fatal: true })
  })

  it('does not count a session that listened for a while and heard nothing', async () => {
    const h = harness()
    h.loop.start()

    for (let i = 0; i < 6; i++) {
      await vi.advanceTimersByTimeAsync(1500)
      h.recognition.spuriousEnd()
    }

    expect(h.loop.state).toBe('listening')
    expect(h.recognition.startCalls).toBe(7)
  })

  it('starts counting again once something is heard', async () => {
    const h = harness()
    h.loop.start()

    for (let i = 0; i < 4; i++) {
      h.recognition.fail('network')
      h.recognition.spuriousEnd()
      await vi.advanceTimersByTimeAsync(2000)
      if (i % 2 === 1) h.recognition.emitInterim('hello there')
    }

    expect(h.loop.state).toBe('listening')
  })

  it('stops at once when there is no microphone (recorded)', () => {
    // Chrome 155 on a machine with no audio input: this error 200 ms after start(), then end.
    const h = harness()
    h.loop.start()

    h.recognition.fail('audio-capture')
    h.recognition.spuriousEnd()

    expect(h.loop.state).toBe('idle')
    expect(h.recognition.startCalls).toBe(1)
    expect(h.errors).toHaveLength(1)
    expect(h.errors[0]).toBeInstanceOf(RecognitionError)
    expect(h.errors[0]).toMatchObject({ code: 'audio-capture', fatal: true })
  })

  it('stops at once when the microphone is refused', () => {
    const h = harness()
    h.loop.start()

    h.recognition.fail('not-allowed')

    expect(h.loop.state).toBe('idle')
    expect(h.errors[0]).toBeInstanceOf(RecognitionError)
    expect(h.errors[0]).toMatchObject({ code: 'not-allowed', fatal: true })
    expect((h.errors[0] as Error).message).toBe('speech recognition: not-allowed')
  })
})

describe('listening elsewhere when the browser cannot', () => {
  // Recorded from a visitor's desktop Chrome on 2026-12-16: the recogniser
  // opened the microphone and then gave up, every time.
  //   14 start · 328 audiostart · 874 error network · 874 end
  function chromeCannotReachItsService(r: FakeRecognition): void {
    r.fail('network')
    r.spuriousEnd()
  }

  it('moves to the fallback at the browser’s first network failure, and listens there', async () => {
    const h = harness({ fallback: true })
    h.loop.start()
    chromeCannotReachItsService(h.recognition)

    expect(h.moves).toEqual({ made: 1, told: 1 })
    expect(h.fallback.startCalls).toBe(1)
    expect(h.loop.state).toBe('listening')
    expect(h.errors).toEqual([])

    h.fallback.emitInterim('what does he do', 0)
    h.fallback.emitFinal('What does he do at Apex Health?', 1)
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual(['What does he do at Apex Health?'])
  })

  it('lets go of the browser’s recogniser when it moves, and hears nothing more from it', async () => {
    const h = harness({ fallback: true })
    h.loop.start()
    h.recognition.fail('network')
    expect(h.recognition.abortCalls).toBe(1)

    // What the old recogniser does next is not the loop's business any more.
    h.recognition.spuriousEnd()
    h.recognition.emitFinal('tell me about recto')
    await vi.advanceTimersByTimeAsync(2000)
    expect(h.recognition.startCalls).toBe(1)
    expect(h.ask.calls).toEqual([])
    expect(h.fallback.startCalls).toBe(1)
  })

  it('moves when the browser has no speech service it may use', () => {
    for (const error of ['service-not-allowed', 'language-not-supported']) {
      const h = harness({ fallback: true })
      h.loop.start()
      h.recognition.fail(error)
      h.recognition.spuriousEnd()
      expect(h.fallback.startCalls, error).toBe(1)
      expect(h.loop.state, error).toBe('listening')
    }
  })

  it('moves after three sessions that die at once, instead of giving up', async () => {
    const h = harness({ fallback: true })
    h.loop.start()
    for (let i = 0; i < 3; i++) {
      await vi.advanceTimersByTimeAsync(50)
      h.recognition.spuriousEnd()
      await vi.advanceTimersByTimeAsync(700)
    }
    expect(h.fallback.startCalls).toBe(1)
    expect(h.loop.state).toBe('listening')
    expect(h.errors).toEqual([])
  })

  it('does not move for a microphone that is refused or missing: the fallback needs it too', () => {
    for (const error of ['not-allowed', 'audio-capture']) {
      const h = harness({ fallback: true })
      h.loop.start()
      h.recognition.fail(error)
      expect(h.moves.made, error).toBe(0)
      expect(h.loop.state, error).toBe('idle')
      expect(h.errors[0], error).toMatchObject({ code: error, fatal: true })
    }
  })

  it('moves only once, and gives up with what went wrong when the fallback cannot listen either', async () => {
    const h = harness({ fallback: true })
    h.loop.start()
    chromeCannotReachItsService(h.recognition)

    for (let i = 0; i < 3; i++) {
      h.fallback.fail('network')
      h.fallback.spuriousEnd()
      await vi.advanceTimersByTimeAsync(2000)
    }
    expect(h.moves.made).toBe(1)
    expect(h.loop.state).toBe('idle')
    expect(h.errors.at(-1)).toMatchObject({ code: 'network', fatal: true })
  })

  it('gives up at once when the hosted listening is switched off or at its limit', () => {
    for (const error of ['voice-off', 'voice-limit']) {
      const h = harness({ fallback: true })
      h.loop.start()
      chromeCannotReachItsService(h.recognition)
      h.fallback.fail(error)
      expect(h.loop.state, error).toBe('idle')
      expect(h.errors.at(-1), error).toMatchObject({ code: error, fatal: true })
    }
  })

  it('carries a question the browser had started hearing over to the fallback', async () => {
    const h = harness({ fallback: true })
    h.loop.start()
    h.recognition.emitInterim('what does he', 0.9)
    chromeCannotReachItsService(h.recognition)
    h.fallback.emitFinal('what does he do', 1)
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual(['what does he do'])
  })

  it('starts the next voice session on the browser’s recogniser again', () => {
    const h = harness({ fallback: true })
    h.loop.start()
    chromeCannotReachItsService(h.recognition)
    h.loop.stop()
    expect(h.fallback.abortCalls).toBe(1)

    h.loop.start()
    expect(h.recognition.startCalls).toBe(2)
    expect(h.fallback.startCalls).toBe(1)
  })
})

describe('a recogniser that sets its own pace', () => {
  // Recorded on the live site on 2026-12-17, through ElevenLabs, for a 2.3 s
  // question: partials 1.6 s and 2.6 s after the visitor began, the same text
  // again at 3.4 s, and the commit at 4.0 s. With the loop's 0.9 s of silence
  // after the first partial, the turn closed on "What does he do?" and the rest
  // of the sentence was asked as a second question.
  function hosted(h: ReturnType<typeof harness>) {
    h.fallback.pace = { afterInterim: 2000, afterFinal: 300 }
  }

  it('waits out the gap between a slow recogniser’s partials, and asks the question whole', async () => {
    const h = harness({ fallback: true })
    hosted(h)
    h.loop.start()
    h.recognition.fail('network')

    h.fallback.emitInterim('What does he do?', 0)
    await vi.advanceTimersByTimeAsync(980)
    h.fallback.emitInterim('What does he do at his current job?', 0)
    await vi.advanceTimersByTimeAsync(1420)
    expect(h.ask.calls).toEqual([])

    h.fallback.emitFinal('What does he do at his current job?', 1)
    await vi.advanceTimersByTimeAsync(299)
    expect(h.ask.calls).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(h.ask.calls).toEqual(['What does he do at his current job?'])
  })

  it('still closes the turn on partials alone if the commit never comes', async () => {
    const h = harness({ fallback: true })
    hosted(h)
    h.loop.start()
    h.recognition.fail('network')

    h.fallback.emitInterim('tell me about recto', 0)
    await vi.advanceTimersByTimeAsync(1999)
    expect(h.ask.calls).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(h.ask.calls).toEqual(['tell me about recto'])
  })

  it('keeps its own silence for a recogniser that sets no pace', async () => {
    const h = harness()
    h.loop.start()
    h.recognition.emitInterim('tell me about recto', 0.9)
    await vi.advanceTimersByTimeAsync(900)
    expect(h.ask.calls).toEqual(['tell me about recto'])
  })
})

describe('a voice that speaks the answer as it arrives', () => {
  it('gets the voice ready as soon as a question is asked, before any of the answer is back', async () => {
    const h = harness()
    h.loop.start()
    h.recognition.emitFinal('who is he')
    await vi.advanceTimersByTimeAsync(899)
    expect(h.synthesis.begins).toBe(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(h.synthesis.begins).toBe(1)
  })

  it('hands each sentence over as soon as it is known, while an earlier one is still being said', async () => {
    const h = harness()
    await driveToSpeaking(h, 'who is he')

    expect(h.synthesis.spoken).toEqual(['Abdulrahman is a senior frontend engineer.'])
    expect(h.synthesis.prepared).toEqual(['Abdulrahman is a senior frontend engineer.', 'He works in Istanbul.'])
    expect(h.synthesis.finishes).toBe(1)
  })

  it('says what has been spoken so far, word by word as the voice reports it', async () => {
    const h = harness()
    await driveToSpeaking(h, 'who is he')

    h.synthesis.progress[0]('Abdulrahman is'.length)
    expect(h.said.at(-1)).toBe('Abdulrahman is')
    h.synthesis.finish()
    expect(h.said.at(-1)).toBe('Abdulrahman is a senior frontend engineer.')
    h.synthesis.progress[1]('He works'.length)
    expect(h.said.at(-1)).toBe('Abdulrahman is a senior frontend engineer. He works')
  })

  it('shows a sentence whole once it is said, from a voice that reports no progress', async () => {
    const h = harness()
    await driveToSpeaking(h, 'who is he')
    expect(h.said).toEqual([])
    h.synthesis.finishAll()
    expect(h.said).toEqual([
      'Abdulrahman is a senior frontend engineer.',
      'Abdulrahman is a senior frontend engineer. He works in Istanbul.',
    ])
  })

  it('does not report progress backwards, or past the sentence', async () => {
    const h = harness()
    await driveToSpeaking(h, 'who is he')
    h.synthesis.progress[0](20)
    h.synthesis.progress[0](12)
    h.synthesis.progress[0](500)
    expect(h.said).toEqual(['Abdulrahman is a sen', 'Abdulrahman is a senior frontend engineer.'])
  })

  it('starts the spoken text afresh with each answer, and ignores a sentence that reports after its answer was dropped', async () => {
    const h = harness()
    await driveToSpeaking(h, 'who is he')
    const late = h.synthesis.progress[0]
    h.loop.interrupt()
    late(11)
    expect(h.said).toEqual([])

    h.recognition.emitFinal('where does he work')
    await vi.advanceTimersByTimeAsync(900)
    h.synthesis.progress.at(-1)?.('Abdulrahman'.length)
    expect(h.said).toEqual(['Abdulrahman'])
    expect(h.synthesis.begins).toBe(2)
  })
})

/* ═══════════════════════════════════════════════════════════════════════ */

/** A browser recogniser that records what was made, so a test can fire its events. */
function fakeRecognitionClass() {
  const made: Array<{ onresult: ((e: unknown) => void) | null }> = []
  class Native {
    lang = ''
    continuous = false
    interimResults = false
    maxAlternatives = 0
    onresult: ((e: unknown) => void) | null = null
    onend: (() => void) | null = null
    onerror: ((e: unknown) => void) | null = null
    /** What each start() was given: nothing, or the microphone to listen to. */
    starts: unknown[][] = []
    constructor() {
      made.push(this)
    }
    start(...args: unknown[]) {
      this.starts.push(args)
    }
    stop() {}
    abort() {}
  }
  return { Native, made }
}

const browserResult = (isFinal: boolean, transcript: string, confidence: number) =>
  Object.assign([{ transcript, confidence }], { isFinal })

describe('the browser recogniser', () => {
  afterEach(() => vi.unstubAllGlobals())

  function listen() {
    const { Native, made } = fakeRecognitionClass()
    vi.stubGlobal('window', { webkitSpeechRecognition: Native, speechSynthesis: {} })
    const backend = createBrowserRecognition()
    const got: RecognitionEvent[] = []
    backend.onresult = (e) => got.push(e)
    return { native: made[0], got }
  }

  it('hands over unfinished text whole, with the pieces Chrome sent it in (recorded)', () => {
    const { native, got } = listen()

    native.onresult?.({
      resultIndex: 0,
      results: [browserResult(false, 'what does he do', 0.9), browserResult(false, ' at his current job', 0.01)],
    })

    expect(got).toEqual([
      {
        transcript: 'what does he do at his current job',
        confidence: 0.9,
        isFinal: false,
        parts: [
          { transcript: 'what does he do', confidence: 0.9 },
          { transcript: ' at his current job', confidence: 0.01 },
        ],
      },
    ])
  })

  it('hands over each new final once, then whatever is still unfinished', () => {
    const { native, got } = listen()

    native.onresult?.({
      resultIndex: 1,
      results: [
        browserResult(true, 'what does he do', 0.96),
        browserResult(true, ' tell me about the project', 0.94),
        browserResult(false, ' and', 0.01),
      ],
    })

    expect(got).toEqual([
      { transcript: ' tell me about the project', confidence: 0.94, isFinal: true },
      { transcript: ' and', confidence: 0.01, isFinal: false, parts: [{ transcript: ' and', confidence: 0.01 }] },
    ])
  })

  it('listens to the cleaned microphone it is given, while that is live', () => {
    const { Native, made } = fakeRecognitionClass()
    vi.stubGlobal('window', { webkitSpeechRecognition: Native, speechSynthesis: {} })
    const track = { kind: 'audio', readyState: 'live' }
    let current: typeof track | null = track
    const backend = createBrowserRecognition('en-US', () => current as unknown as MediaStreamTrack)
    backend.start()
    track.readyState = 'ended'
    backend.start()
    current = null
    backend.start()
    expect((made[0] as unknown as { starts: unknown[][] }).starts).toEqual([[track], [], []])
  })

  it('makes one question of a phrase Chrome delivered in two pieces', async () => {
    const { Native, made } = fakeRecognitionClass()
    vi.stubGlobal('window', { webkitSpeechRecognition: Native, speechSynthesis: {} })
    const ask = scriptedAsk(ANSWER)
    const loop = createVoiceLoop({ ask, createSynthesis: () => new FakeSynthesis() })
    loop.start()

    made[0].onresult?.({
      resultIndex: 0,
      results: [browserResult(false, 'what does he do', 0.9), browserResult(false, ' at his current job', 0.01)],
    })
    await vi.advanceTimersByTimeAsync(900)

    expect(ask.calls).toEqual(['what does he do at his current job'])
    loop.stop()
  })
})

/* ═══════════════════════════════════════════════════════════════════════ */

class FakeUtterance {
  lang = ''
  rate = 1
  voice: unknown = null
  onstart: (() => void) | null = null
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(public text: string) {}
}

function fakeSpeechSynthesis(voices: Array<{ name: string; lang: string; localService: boolean; default?: boolean }> = []) {
  const spoken: FakeUtterance[] = []
  const synth = {
    spoken,
    cancels: 0,
    speak: (u: FakeUtterance) => void spoken.push(u),
    cancel: () => void synth.cancels++,
    getVoices: () => voices,
  }
  vi.stubGlobal('window', { speechSynthesis: synth })
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
  return synth
}

const ONLINE = { name: 'Google US English', lang: 'en-US', localService: false }
const ON_DEVICE = { name: 'Samantha', lang: 'en-US', localService: true }
const GERMAN = { name: 'Anna', lang: 'de-DE', localService: true }

describe('the browser voice', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reports back once when an utterance ends, and leaves nothing ticking', async () => {
    const synth = fakeSpeechSynthesis([ON_DEVICE])
    const done = vi.fn()
    createBrowserSynthesis().speak('He works in Istanbul.', done)

    synth.spoken[0].onstart?.()
    synth.spoken[0].onend?.()
    await vi.advanceTimersByTimeAsync(120_000)

    expect(done).toHaveBeenCalledTimes(1)
    expect(synth.cancels).toBe(0)
  })

  it('reports back when an utterance never starts', async () => {
    const synth = fakeSpeechSynthesis([ONLINE])
    const done = vi.fn()
    createBrowserSynthesis().speak('He works in Istanbul.', done)

    await vi.advanceTimersByTimeAsync(3900)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)

    expect(done).toHaveBeenCalledTimes(1)
    // Whatever is stuck in the browser's queue goes with it.
    expect(synth.cancels).toBe(1)
  })

  it('reports back when an utterance starts and never ends', async () => {
    const synth = fakeSpeechSynthesis([ONLINE])
    const done = vi.fn()
    createBrowserSynthesis().speak('He works in Istanbul.', done)
    synth.spoken[0].onstart?.()

    // Recorded: about 70 ms a character at this rate. This allows several times that.
    await vi.advanceTimersByTimeAsync(4000)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(60_000)

    expect(done).toHaveBeenCalledTimes(1)
    expect(synth.cancels).toBe(1)
  })

  it('does not let a cancelled sentence’s clock cut off the next one', async () => {
    // A browser that says nothing about a sentence it was told to drop.
    const synth = fakeSpeechSynthesis([ON_DEVICE])
    const voice = createBrowserSynthesis()
    const first = vi.fn()
    voice.speak('He works in Istanbul.', first)
    synth.spoken[0].onstart?.()

    voice.cancel()
    expect(first).toHaveBeenCalledTimes(1)
    expect(synth.cancels).toBe(1)

    voice.speak('He builds voice agents and document tools for a living.', () => {})
    synth.spoken[1].onstart?.()
    await vi.advanceTimersByTimeAsync(9000) // past the first sentence's limit, inside the second's

    expect(synth.cancels).toBe(1)
  })

  it('prefers the visitor’s own default voice to the first one in the list', () => {
    // A Mac set to a British voice lists novelty voices first among the American ones.
    const albert = { name: 'Albert', lang: 'en-US', localService: true }
    const daniel = { name: 'Daniel', lang: 'en-GB', localService: true, default: true }
    const synth = fakeSpeechSynthesis([albert, daniel])
    createBrowserSynthesis().speak('Hello.', () => {})
    expect(synth.spoken[0].voice).toBe(daniel)
  })

  it('prefers a natural-sounding voice to the robotic ones installed on the device', () => {
    // Recorded owner complaint, 2026-12-17: the on-device voice sounds robotic.
    const synth = fakeSpeechSynthesis([GERMAN, ON_DEVICE, ONLINE])
    createBrowserSynthesis().speak('Hello.', () => {})
    expect(synth.spoken[0].voice).toBe(ONLINE)
    expect(synth.spoken[0].lang).toBe('en-US')
  })

  it('takes Edge’s natural voices first of all', () => {
    const natural = { name: 'Microsoft Ava Online (Natural) - English (United States)', lang: 'en-US', localService: false }
    const david = { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true, default: true }
    const synth = fakeSpeechSynthesis([david, ONLINE, natural])
    createBrowserSynthesis().speak('Hello.', () => {})
    expect(synth.spoken[0].voice).toBe(natural)
  })

  it('takes a voice on the device when it is the only one for the language', () => {
    const synth = fakeSpeechSynthesis([GERMAN, ON_DEVICE])
    createBrowserSynthesis().speak('Hello.', () => {})
    expect(synth.spoken[0].voice).toBe(ON_DEVICE)
  })

  it('leaves the choice to the browser when it has no voice for the language', () => {
    const synth = fakeSpeechSynthesis([GERMAN])
    createBrowserSynthesis().speak('Hello.', () => {})
    expect(synth.spoken[0].voice).toBeNull()
  })

  it('reports the words said so far from the browser’s word boundaries', () => {
    const synth = fakeSpeechSynthesis([ON_DEVICE])
    const said: number[] = []
    createBrowserSynthesis().speak('He works in Istanbul.', () => {}, (n) => said.push(n))
    const u = synth.spoken[0] as FakeUtterance & { onboundary?: (e: { charIndex: number; charLength?: number }) => void }
    u.onstart?.()
    u.onboundary?.({ charIndex: 0, charLength: 2 })
    u.onboundary?.({ charIndex: 3, charLength: 5 })
    expect(said).toEqual([2, 8])
  })

  it('estimates how far it has got for a voice that reports no word boundaries, and never runs ahead of the end', async () => {
    const synth = fakeSpeechSynthesis([ONLINE])
    const said: number[] = []
    const text = 'He works in Istanbul.'
    createBrowserSynthesis().speak(text, () => {}, (n) => said.push(n))
    synth.spoken[0].onstart?.()
    await vi.advanceTimersByTimeAsync(700)
    expect(said.at(-1)).toBeGreaterThan(5)
    expect(said.at(-1)).toBeLessThan(text.length)
    await vi.advanceTimersByTimeAsync(5000)
    expect(said.at(-1)).toBeLessThan(text.length)
    synth.spoken[0].onend?.()
    expect(said.at(-1)).toBe(text.length)
  })

  it('says where the speech will be made', () => {
    fakeSpeechSynthesis([GERMAN, ON_DEVICE])
    expect(speechOutput()).toBe('device')

    fakeSpeechSynthesis([GERMAN, ONLINE, ON_DEVICE])
    expect(speechOutput()).toBe('online')

    // Recorded: Chrome on Linux with no speech engine installed lists only online voices.
    fakeSpeechSynthesis([ONLINE])
    expect(speechOutput()).toBe('online')

    fakeSpeechSynthesis([])
    expect(speechOutput()).toBe('none')
  })
})

describe('isSpeechSupported', () => {
  it('is false when the browser has no speech APIs', () => {
    expect(isSpeechSupported()).toBe(false)
  })

  it('is true only when both recognition and synthesis exist', () => {
    vi.stubGlobal('window', { webkitSpeechRecognition: function () {}, speechSynthesis: {} })
    expect(isSpeechSupported()).toBe(true)

    vi.stubGlobal('window', { webkitSpeechRecognition: function () {} })
    expect(isSpeechSupported()).toBe(false)

    vi.stubGlobal('window', { speechSynthesis: {} })
    expect(isSpeechSupported()).toBe(false)

    vi.unstubAllGlobals()
  })

  it('is false in Safari, whose recogniser this loop was not built for', () => {
    // Safari has had webkitSpeechRecognition since 14.1; the spec sends it to typing.
    vi.stubGlobal('window', { webkitSpeechRecognition: function () {}, speechSynthesis: {} })

    vi.stubGlobal('navigator', { vendor: 'Apple Computer, Inc.' })
    expect(isSpeechSupported()).toBe(false)

    vi.stubGlobal('navigator', { vendor: 'Google Inc.' })
    expect(isSpeechSupported()).toBe(true)

    vi.unstubAllGlobals()
  })
})
