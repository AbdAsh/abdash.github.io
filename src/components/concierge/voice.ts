/**
 * The voice loop.
 *
 * This is the part of the concierge worth building carefully, because it is the
 * part being claimed: turn-taking, barge-in, silence detection and interrupt
 * handling implemented against the raw browser speech API rather than rented
 * from a hosted voice platform.
 *
 * It is written as an explicit state machine — idle → listening → thinking →
 * speaking → listening — rather than as nested callbacks, because the failure
 * modes below are only tractable when there is one place that owns "what is
 * happening right now".
 *
 * Three things make a hand-built loop feel broken. The figures quoted in this
 * file were measured against Chrome 155's recogniser and its own voice, with a
 * synthetic visitor and the loop's speech fed back into the microphone; they
 * are not assumptions about the API.
 *
 *   1. `onend` is not end-of-turn. Chromium ends the recognition session on its
 *      own schedule (about 15 s after it last heard anything). A loop that
 *      treats `onend` as "the user stopped talking" cuts people off. Here
 *      `onend` only ever means "restart recognition"; end-of-turn is decided by
 *      results plus a silence timer, and by nothing else.
 *
 *   2. Self-echo. Recognition stays active while the answer is being spoken, so
 *      that the visitor can interrupt. That means the microphone hears the
 *      synthesiser, and the recogniser transcribes it accurately and with high
 *      confidence. Without a guard the loop interrupts its own first sentence,
 *      asks itself what it just said, and does so again for as long as the
 *      panel is open. See `freshSpeech`.
 *
 *   3. One utterance, many results. The recogniser reports a phrase as it
 *      grows, in pieces, and again as a final; the final can arrive after the
 *      turn it belongs to has closed. Taken at face value that is the same
 *      question asked twice.
 */

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking'

/** One recognition result, flattened out of the browser's nested event shape. */
export interface RecognitionEvent {
  /** What was heard. For an interim result, everything not yet final, joined. */
  transcript: string
  /**
   * For a final, the recogniser's confidence in it. For an interim result,
   * whatever figure the browser attaches: Chromium on a desktop reports how
   * settled the text is (0.9 for words it has stopped revising, 0.01 for words
   * it is still changing), and a browser that does not say reports 0.
   */
  confidence: number
  isFinal: boolean
  /**
   * An interim transcript in the pieces the browser delivered it in. Chromium
   * sends a settled opening followed by a tail it is still changing.
   */
  parts?: ReadonlyArray<{ transcript: string; confidence: number }>
}

export interface RecognitionBackend {
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: RecognitionEvent) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

export interface SynthesisBackend {
  speak(text: string, onDone: () => void): void
  cancel(): void
}

/**
 * Listening went wrong.
 *
 * `code` is the browser's own (`not-allowed`, `audio-capture`, `network`, …),
 * or `unavailable` when recognition kept failing and the loop gave up. `fatal`
 * means the loop has stopped itself: listening is not going to work here, and
 * the caller should offer typing instead.
 */
export class RecognitionError extends Error {
  constructor(
    readonly code: string,
    readonly fatal: boolean,
  ) {
    super(`speech recognition: ${code}`)
    this.name = 'RecognitionError'
  }
}

/** What the loop made of one recognition result. For tuning against a real microphone. */
export interface VoiceTrace {
  state: VoiceState
  heard: string
  final: boolean
  confidence: number
  parts?: RecognitionEvent['parts']
  verdict: 'visitor' | 'own voice' | 'still changing' | 'too little' | 'interruption' | 'repeat'
  /** The words taken as the visitor's, where that is not all of them. */
  kept?: string
}

export interface VoiceLoopOptions {
  /** Streams an answer token by token. Supplied by the caller so the loop has
   *  no opinion about transport, and so tests need no network. */
  ask: (question: string) => AsyncIterable<string>
  /** How long a pause ends the visitor's turn. */
  silenceMs?: number
  /** Interim text the browser rates below this is still being revised, and is
   *  not acted on while the loop is answering. */
  settledFloor?: number
  createRecognition?: () => RecognitionBackend
  createSynthesis?: () => SynthesisBackend
  onError?: (e: unknown) => void
  /** Called with each answer token as it streams, for the on-screen transcript. */
  onAnswerToken?: (token: string) => void
  /** Called with every recognition result and what was made of it. */
  onTrace?: (entry: VoiceTrace) => void
}

export interface VoiceLoop {
  readonly state: VoiceState
  start(): void
  stop(): void
  onState(cb: (s: VoiceState) => void): () => void
  onTranscript(cb: (text: string, final: boolean) => void): () => void
  /** Ask a typed question through the same turn machinery as a spoken one. */
  sendText(text: string): void
  /**
   * Stop answering and listen. For a button: talking over the answer only
   * works when the recogniser can make the visitor out over the loop's own
   * voice, and through loud speakers it often cannot.
   */
  interrupt(): void
}

/* ── tuning ─────────────────────────────────────────────────────────────── */

const DEFAULT_SILENCE_MS = 900
const DEFAULT_SETTLED_FLOOR = 0.5

/** Below this, a "sentence" is probably an abbreviation like "Dr." — keep buffering. */
const MIN_CHUNK_CHARS = 16
/** Above this, flush at a word boundary anyway so speech is never held hostage
 *  to a model that forgot to punctuate. */
const MAX_CHUNK_CHARS = 180

const SENTENCE_ENDINGS = '.!?…'

/**
 * How long after the synthesiser goes quiet its words can still come back from
 * the recogniser. Measured: the final for the last sentence arrived 200 to
 * 500 ms after the sentence ended.
 */
const OWN_VOICE_TAIL_MS = 2500
/** How long after a turn closes the recogniser may still be finishing it. */
const QUESTION_TAIL_MS = 3000

/** In `freshSpeech`: a letter that does not match costs what two that do earn. */
const MISMATCH_COST = 2
/** …and at most this share of an opening may be mismatched for it to count as the loop's own. */
const OWN_TOLERANCE = 0.3
/** A shorter opening than this matches something the loop said by accident ("and", "he is"). */
const MIN_OWN_OPENING = 8
/** After the loop's own words, this many letters in two words or more are a visitor.
 *  Fewer is a word the recogniser got wrong. */
const MIN_NEW_LETTERS = 10
/** A single word interrupts if it is at least this long ("stop", "wait"); "uh" does not. */
const MIN_WORD_LETTERS = 4

/** A turn that is only this is a request to be quiet, not a question. */
const ONLY_AN_INTERRUPTION =
  /^(?:(?:ok|okay|hey|oh|no|please|sorry|just) )*(?:stop|wait|pause|quiet|enough|hold on|hang on|shut up|be quiet|never mind|one second|one sec|one moment|a second|a moment)(?: (?:stop|wait|it|now|there|talking|please|thanks|thank you|a second|a sec|a moment|a minute))*$/

/** A session that ends sooner than this without hearing anything did not really start. */
const QUICK_END_MS = 1000
const RETRY_MS = 300
/** This many sessions in a row that failed or died at once, and listening is not going to work. */
const MAX_BARREN_SESSIONS = 3
/** Errors no retry will cure. */
const HOPELESS = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'])

/* ── text helpers ───────────────────────────────────────────────────────── */

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Letters and digits only: how the recogniser spaces words is its own affair
 *  ("QuerySheet" comes back as "query sheet"). */
function letters(text: string): string {
  return normalise(text).replace(/ /g, '')
}

/**
 * Pulls one speakable chunk off the front of a streaming buffer, or null if the
 * buffer does not yet contain one. Chunking on sentence boundaries is what lets
 * the answer start playing before the model has finished generating it.
 */
export function takeChunk(buffer: string): { text: string; rest: string } | null {
  for (let i = MIN_CHUNK_CHARS; i < buffer.length; i++) {
    const ch = buffer[i]

    if (ch === '\n') {
      return { text: buffer.slice(0, i).trim(), rest: buffer.slice(i + 1) }
    }

    if (SENTENCE_ENDINGS.includes(ch)) {
      const next = buffer[i + 1]
      // A terminator only ends a sentence if whitespace (or nothing) follows it.
      // This is what keeps "abdash.net" and "3.5" in one piece.
      if (next === undefined || /\s/.test(next)) {
        return { text: buffer.slice(0, i + 1).trim(), rest: buffer.slice(i + 1) }
      }
    }
  }

  if (buffer.length >= MAX_CHUNK_CHARS) {
    const space = buffer.lastIndexOf(' ', MAX_CHUNK_CHARS)
    const at = space > MIN_CHUNK_CHARS ? space : MAX_CHUNK_CHARS
    return { text: buffer.slice(0, at).trim(), rest: buffer.slice(at) }
  }

  return null
}

/**
 * What in `heard` is not the loop's own words coming back.
 *
 * `known` is what the recogniser may report that the visitor did not just say:
 * the question the loop is already answering, then every sentence it has handed
 * to the synthesiser. The microphone picks the synthesiser up, and the
 * recogniser transcribes it well (finals at 0.93 to 0.97 confidence when
 * measured), so a confidence floor cannot tell the two apart. What can is that
 * the loop knows what it said.
 *
 * The loop's words come first in a phrase and a visitor's after them, because
 * the synthesiser stops when it is interrupted. So this takes off the front of
 * `heard` whatever reads as a stretch of `known`, and returns the rest. It does
 * so more than once, since one phrase can hold several stretches: the end of a
 * question, then the sentence that answered it.
 *
 * `echoed` says whether any of `heard` was the loop's own. When it is, a single
 * leftover word is more likely a mishearing than a visitor; the caller decides.
 */
export function freshSpeech(heard: string, known: string): { text: string; echoed: boolean } {
  let words = heard.trim().split(/\s+/).filter(Boolean)
  const text = letters(known)
  let echoed = false

  while (text && words.length > 0) {
    const own = ownOpening(words, text)
    if (own === 0) break
    echoed = true
    words = words.slice(own)
  }
  return { text: words.join(' '), echoed }
}

/**
 * How many of the leading `words` read as one stretch of `text`.
 *
 * The comparison is by letters, ignoring spacing, and allows for what a
 * recogniser does to speech: a wrong word, or a word cut off.
 */
function ownOpening(words: string[], text: string): number {
  /** Where each word ends, counted in letters from the start. */
  const ends: number[] = []
  let pattern = ''
  for (const word of words) {
    pattern += letters(word)
    ends.push(pattern.length)
  }
  if (!pattern) return 0

  // Approximate matching by dynamic programming (Sellers). After row i,
  // `row[j]` is the fewest edits that turn the first i letters heard into some
  // stretch of `text` ending at j; the stretch may begin anywhere. The opening
  // kept is the one whose matched letters most outweigh its edits.
  const rows = Math.min(pattern.length, Math.ceil(text.length * (1 + OWN_TOLERANCE)) + 16)
  let above = new Uint16Array(text.length + 1)
  let row = new Uint16Array(text.length + 1)
  let own = 0
  let ownEdits = 0
  let ownScore = 0
  for (let i = 1; i <= rows; i++) {
    row[0] = i
    let fewest = i
    const ch = pattern.charCodeAt(i - 1)
    for (let j = 1; j <= text.length; j++) {
      const edits = Math.min(above[j - 1] + (ch === text.charCodeAt(j - 1) ? 0 : 1), above[j] + 1, row[j - 1] + 1)
      row[j] = edits
      if (edits < fewest) fewest = edits
    }
    const score = i - MISMATCH_COST * fewest
    if (score > 0 && score >= ownScore) {
      own = i
      ownEdits = fewest
      ownScore = score
    }
    ;[above, row] = [row, above]
  }

  // A handful of letters has to match exactly: with one edit allowed, "hey"
  // would pass for "he".
  if (ownEdits > (own < 5 ? 0 : Math.floor(own * OWN_TOLERANCE))) return 0

  // A word is the loop's own only if all of it is inside the opening.
  const firstNew = ends.findIndex((end) => end > own)
  if (firstNew === -1) return words.length
  // A short opening with more after it matches by accident ("and", "he is").
  return own < MIN_OWN_OPENING ? 0 : firstNew
}

/* ── the loop ───────────────────────────────────────────────────────────── */

export function createVoiceLoop(opts: VoiceLoopOptions): VoiceLoop {
  const silenceMs = opts.silenceMs ?? DEFAULT_SILENCE_MS
  const settledFloor = opts.settledFloor ?? DEFAULT_SETTLED_FLOOR
  const makeRecognition = opts.createRecognition ?? createBrowserRecognition
  const makeSynthesis = opts.createSynthesis ?? createBrowserSynthesis

  let state: VoiceState = 'idle'
  /** True between start() and stop(). Every async continuation checks it. */
  let active = false

  let recognition: RecognitionBackend | null = null
  let synthesis: SynthesisBackend | null = null

  let silenceTimer: ReturnType<typeof setTimeout> | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null

  // Current visitor turn.
  let finalParts: string[] = []
  let interim = ''
  /** Normalised finals already accepted this turn — Chromium re-delivers them. */
  let seenFinals = new Set<string>()

  /**
   * Monotonic turn counter. Every async continuation captures the turn it was
   * started for and bails if the counter has moved on. This is what makes
   * barge-in safe: interrupting bumps the counter, and the abandoned answer's
   * in-flight stream and queued utterances become no-ops instead of racing the
   * new turn.
   */
  let turnId = 0

  // Current answer.
  let speechQueue: string[] = []
  let utteranceInFlight = false
  let streamComplete = false

  // What the recogniser may report that the visitor did not just say.
  /** The question being answered. The recogniser can still be finishing it. */
  let asked = ''
  let askedAt = 0
  /** Every sentence handed to the synthesiser for this answer. */
  let said = ''
  /** The answer before this one, while the last of it may still be on its way back. */
  let saidBefore = ''
  /** When the synthesiser last went quiet. */
  let quietAt = 0
  /** An interim result has arrived that no final has closed yet. */
  let phraseOpen = false

  // The recognition session.
  let sessionStartedAt = 0
  let sessionHeard = false
  let sessionFailed = false
  /** Sessions in a row that failed, or ended at once, without hearing anything. */
  let barrenSessions = 0

  const stateCbs = new Set<(s: VoiceState) => void>()
  const transcriptCbs = new Set<(text: string, final: boolean) => void>()

  /* ── plumbing ─────────────────────────────────────────────────────────── */

  function setState(next: VoiceState): void {
    if (state === next) return
    state = next
    for (const cb of stateCbs) cb(next)
  }

  function currentTranscript(): string {
    return [...finalParts, interim].filter(Boolean).join(' ').trim()
  }

  function emitTranscript(final: boolean): void {
    const text = currentTranscript()
    for (const cb of transcriptCbs) cb(text, final)
  }

  function clearTurnBuffer(): void {
    finalParts = []
    interim = ''
    seenFinals = new Set()
  }

  function clearSilenceTimer(): void {
    if (silenceTimer !== null) {
      clearTimeout(silenceTimer)
      silenceTimer = null
    }
  }

  function armSilenceTimer(): void {
    clearSilenceTimer()
    silenceTimer = setTimeout(endVisitorTurn, silenceMs)
  }

  function getSynthesis(): SynthesisBackend {
    synthesis ??= makeSynthesis()
    return synthesis
  }

  function trace(e: RecognitionEvent, verdict: VoiceTrace['verdict'], kept?: string): void {
    opts.onTrace?.({
      state,
      heard: e.transcript,
      final: e.isFinal,
      confidence: e.confidence,
      ...(e.parts ? { parts: e.parts } : {}),
      verdict,
      ...(kept === undefined ? {} : { kept }),
    })
  }

  /* ── recognition ──────────────────────────────────────────────────────── */

  function startRecognition(): void {
    retryTimer = null
    if (!active) return
    if (!recognition) {
      recognition = makeRecognition()
      recognition.onresult = handleResult
      recognition.onend = handleEnd
      recognition.onerror = handleError
    }
    sessionStartedAt = Date.now()
    sessionHeard = false
    sessionFailed = false
    try {
      recognition.start()
    } catch {
      // Already running. The API throws rather than no-opping, and there is
      // nothing to do about it — we wanted it running and it is.
    }
  }

  function handleEnd(): void {
    if (!active) return
    phraseOpen = false

    // NOT end-of-turn. Chromium ends the session on its own schedule; the
    // response is to open a new one and keep listening. End-of-turn is the
    // silence timer's job, and the turn buffer deliberately survives this
    // restart so a sentence split across two sessions stays one question.
    const barren = !sessionHeard && (sessionFailed || Date.now() - sessionStartedAt < QUICK_END_MS)
    if (!barren) {
      barrenSessions = 0
      startRecognition()
      return
    }

    // A session that failed, or died before it could hear anything, is not
    // "Chromium's own schedule". Restarting it at once, for ever, is a busy
    // loop behind a panel that says "Listening".
    barrenSessions += 1
    if (barrenSessions >= MAX_BARREN_SESSIONS) {
      giveUp('unavailable')
      return
    }
    retryTimer = setTimeout(startRecognition, RETRY_MS * barrenSessions)
  }

  function handleError(e: { error: string }): void {
    if (!active) return
    // 'no-speech' and 'aborted' are routine; onend follows and restarts us.
    if (e.error === 'no-speech' || e.error === 'aborted') return
    if (HOPELESS.has(e.error)) {
      giveUp(e.error)
      return
    }
    sessionFailed = true
    opts.onError?.(new RecognitionError(e.error, false))
  }

  /** Listening is not going to work. Stop, then say why. */
  function giveUp(code: string): void {
    stop()
    opts.onError?.(new RecognitionError(code, true))
  }

  /** Can the recogniser still be reporting the loop's own speech? */
  function ownVoiceMayStillArrive(): boolean {
    return phraseOpen || Date.now() - quietAt < OWN_VOICE_TAIL_MS
  }

  /** The question being answered, for as long as the recogniser may still be reporting it. */
  function stillBeingFinished(): string {
    return Date.now() - askedAt < QUESTION_TAIL_MS ? asked : ''
  }

  /** What a result may contain that the visitor did not just say, in the order it was heard. */
  function known(): string {
    if (!ownVoiceMayStillArrive()) saidBefore = ''
    return `${saidBefore} ${stillBeingFinished()} ${said}`
  }

  /**
   * The part of a result firm enough to act on while answering, and whether the
   * browser vouches for it.
   *
   * Chromium reports interim text in two pieces: an opening it has stopped
   * revising, and a tail it has not. The tail arrives sooner, but it is a guess,
   * and a guess at the loop's own speech is exactly what must not interrupt it.
   * So only the settled opening counts. A single word never gets one (Chrome
   * sends it as a tail, then as a final), so it interrupts on its final.
   */
  function settled(e: RecognitionEvent, text: string): { text: string; sure: boolean } | null {
    if (e.isFinal) return { text, sure: e.confidence >= settledFloor }

    const parts = e.parts ?? [{ transcript: e.transcript, confidence: e.confidence }]
    // A browser that does not say how settled the text is reports 0 throughout.
    // Its content is all there is to go on, so more of it is asked for.
    if (parts.every((part) => part.confidence === 0)) return { text, sure: false }

    let opening = ''
    for (const part of parts) {
      if (part.confidence < settledFloor) break
      opening += part.transcript
    }
    opening = opening.trim()
    return opening ? { text: opening, sure: true } : null
  }

  /** Is what is left, once the loop's own words are taken out, a person speaking? */
  function isNewSpeech(fresh: { text: string; echoed: boolean }, sure: boolean): boolean {
    if (!fresh.text) return false
    const words = fresh.text.split(' ').length
    const size = letters(fresh.text).length
    if (fresh.echoed) return words >= 2 && size >= MIN_NEW_LETTERS
    if (size < MIN_WORD_LETTERS) return false
    return words >= 2 || sure
  }

  function handleResult(e: RecognitionEvent): void {
    if (!active) return
    sessionHeard = true
    barrenSessions = 0

    const text = e.transcript.trim()
    if (text) {
      if (state === 'thinking' || state === 'speaking') hearWhileAnswering(e, text)
      else if (state === 'listening') hearWhileListening(e, text)
    }
    phraseOpen = !e.isFinal
  }

  function hearWhileAnswering(e: RecognitionEvent, text: string): void {
    const firm = settled(e, text)
    if (!firm) return trace(e, 'still changing')

    const fresh = freshSpeech(firm.text, known())
    if (!isNewSpeech(fresh, firm.sure)) return trace(e, fresh.text ? 'too little' : 'own voice')

    trace(e, 'interruption', fresh.text)
    bargeIn(fresh.text, e.isFinal)
  }

  function hearWhileListening(e: RecognitionEvent, text: string): void {
    let heard = text

    if (ownVoiceMayStillArrive()) {
      // The answer has ended or been interrupted, and the recogniser has not
      // finished with it: the final for its last sentence comes after the
      // sentence does. The same goes for a question whose answer failed at once.
      const fresh = freshSpeech(text, known())
      if (fresh.echoed) {
        if (!isNewSpeech(fresh, true)) {
          // A final is the recogniser's last word on a phrase. If it holds none
          // of what an interim result showed as the visitor's, that was withdrawn.
          if (e.isFinal && interim) {
            interim = ''
            emitTranscript(false)
          }
          return trace(e, 'own voice')
        }
        heard = fresh.text
      }
    } else {
      asked = ''
      said = ''
      saidBefore = ''
    }

    if (e.isFinal) {
      const key = normalise(heard)
      if (!key || seenFinals.has(key)) {
        // Duplicate delivery of one utterance — common around session restarts.
        // Still counts as activity, so keep the silence timer alive.
        armSilenceTimer()
        return trace(e, 'repeat')
      }
      seenFinals.add(key)

      // Some browsers (Chrome on Android) send a phrase again each time it
      // grows, final every time. The longer version replaces the shorter.
      const last = finalParts.at(-1)
      if (last !== undefined && key.startsWith(`${normalise(last)} `)) finalParts[finalParts.length - 1] = heard
      else finalParts.push(heard)
      interim = ''
      emitTranscript(true)
    } else {
      interim = heard
      emitTranscript(false)
    }

    trace(e, 'visitor', heard === text ? undefined : heard)
    armSilenceTimer()
  }

  /* ── turns ────────────────────────────────────────────────────────────── */

  function endVisitorTurn(): void {
    silenceTimer = null
    if (!active || state !== 'listening') return
    const question = currentTranscript()
    if (!question) return // silence with nothing said — keep listening

    if (ONLY_AN_INTERRUPTION.test(normalise(question))) {
      // "Stop" did its work when it stopped the answer. It is not a question.
      clearTurnBuffer()
      emitTranscript(true)
      return
    }
    startAnswer(question)
  }

  function startAnswer(question: string): void {
    clearSilenceTimer()
    clearTurnBuffer()

    turnId += 1
    const myTurn = turnId

    speechQueue = []
    utteranceInFlight = false
    streamComplete = false

    // The last of the previous turn can still be on its way back when this
    // question was typed over it or followed it closely: the end of the answer,
    // and the final for a question whose turn closed while it was being said.
    saidBefore = ownVoiceMayStillArrive() ? `${saidBefore} ${stillBeingFinished()} ${said}` : ''
    said = ''
    asked = question
    askedAt = Date.now()

    setState('thinking')
    void runAnswer(myTurn, question)
  }

  async function runAnswer(myTurn: number, question: string): Promise<void> {
    let buffer = ''
    try {
      for await (const token of opts.ask(question)) {
        if (!active || myTurn !== turnId) return
        buffer += token
        opts.onAnswerToken?.(token)

        let chunk = takeChunk(buffer)
        while (chunk !== null) {
          buffer = chunk.rest
          enqueueSpeech(myTurn, chunk.text)
          chunk = takeChunk(buffer)
        }
      }

      if (!active || myTurn !== turnId) return
      if (buffer.trim()) enqueueSpeech(myTurn, buffer.trim())
      streamComplete = true
      pump(myTurn)
    } catch (e) {
      if (!active || myTurn !== turnId) return
      opts.onError?.(e)
      // The answer ends here. What the synthesiser was already given is still
      // being said, so the loop is not "listening" yet: it goes back once the
      // room is quiet, and until then its own voice is still its own.
      streamComplete = true
      pump(myTurn)
    }
  }

  function enqueueSpeech(myTurn: number, text: string): void {
    if (!text || myTurn !== turnId) return
    speechQueue.push(text)
    said += ` ${text}`
    if (state === 'thinking') setState('speaking')
    pump(myTurn)
  }

  function pump(myTurn: number): void {
    if (myTurn !== turnId || !active) return
    if (utteranceInFlight) return

    const next = speechQueue.shift()
    if (next === undefined) {
      if (streamComplete) backToListening()
      return
    }

    utteranceInFlight = true
    getSynthesis().speak(next, () => {
      utteranceInFlight = false
      if (myTurn !== turnId || !active) return
      pump(myTurn)
    })
  }

  function backToListening(): void {
    speechQueue = []
    utteranceInFlight = false
    streamComplete = false
    quietAt = Date.now()
    clearTurnBuffer()
    clearSilenceTimer()
    setState('listening')
  }

  /** Abandon the answer in flight, mid-sentence, and listen. */
  function dropAnswer(): void {
    turnId += 1 // orphans the in-flight stream and everything it queued

    getSynthesis().cancel()
    speechQueue = []
    utteranceInFlight = false
    streamComplete = false
    // What was said stays known: the recogniser goes on reporting the phrase
    // that was cut into, with the loop's own words at the front of it.
    quietAt = Date.now()

    clearTurnBuffer()
    setState('listening')
  }

  /**
   * The visitor talked over the answer. Stop speaking immediately, on the first
   * result that qualifies rather than waiting for a final, and treat the words
   * that interrupted as the opening of the new turn, because they usually are.
   *
   * How soon that is depends on the recogniser, not on this function. Measured
   * with no echo, Chrome settled a visitor's first words late enough that the
   * answer stopped about two seconds after they began to speak.
   */
  function bargeIn(text: string, isFinal: boolean): void {
    dropAnswer()

    if (isFinal) {
      seenFinals.add(normalise(text))
      finalParts.push(text)
    } else {
      interim = text
    }
    emitTranscript(isFinal)
    armSilenceTimer()
  }

  /* ── public surface ───────────────────────────────────────────────────── */

  function start(): void {
    if (active) return
    active = true
    barrenSessions = 0
    clearTurnBuffer()
    setState('listening')
    startRecognition()
  }

  function stop(): void {
    if (!active && state === 'idle') return
    active = false
    turnId += 1 // orphan anything in flight

    clearSilenceTimer()
    if (retryTimer !== null) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
    recognition?.abort()
    recognition = null
    synthesis?.cancel()

    speechQueue = []
    utteranceInFlight = false
    streamComplete = false
    asked = ''
    said = ''
    saidBefore = ''
    phraseOpen = false
    clearTurnBuffer()
    setState('idle')
  }

  function sendText(text: string): void {
    const question = text.trim()
    if (!question || !active) return
    if (state === 'thinking' || state === 'speaking') {
      // Typing over a spoken answer is an interruption like any other.
      getSynthesis().cancel()
      quietAt = Date.now()
    }
    startAnswer(question)
  }

  function interrupt(): void {
    if (!active || (state !== 'thinking' && state !== 'speaking')) return
    dropAnswer()
  }

  return {
    get state() {
      return state
    },
    start,
    stop,
    interrupt,
    onState(cb) {
      stateCbs.add(cb)
      return () => stateCbs.delete(cb)
    },
    onTranscript(cb) {
      transcriptCbs.add(cb)
      return () => transcriptCbs.delete(cb)
    },
    sendText,
  }
}

/* ── browser backends ───────────────────────────────────────────────────── */

interface SpeechRecognitionCtor {
  new (): {
    lang: string
    continuous: boolean
    interimResults: boolean
    maxAlternatives: number
    start(): void
    stop(): void
    abort(): void
    onresult: ((e: unknown) => void) | null
    onend: (() => void) | null
    onerror: ((e: unknown) => void) | null
  }
}

function recognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as Record<string, unknown>
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return typeof ctor === 'function' ? (ctor as SpeechRecognitionCtor) : null
}

/**
 * Can this browser run the voice loop?
 *
 * Both halves are required. Firefox has synthesis but no recognition. Safari
 * has had a prefixed recogniser since 14.1, but it is a different service with
 * different habits, and this loop was built and measured against Chromium's;
 * the spec sends Safari to the typed conversation. Every browser on iOS is
 * Safari underneath, and reports the same vendor.
 */
export function isSpeechSupported(): boolean {
  if (typeof window === 'undefined') return false
  if (typeof navigator !== 'undefined' && navigator.vendor === 'Apple Computer, Inc.') return false
  const w = window as unknown as Record<string, unknown>
  return recognitionCtor() !== null && w.speechSynthesis !== undefined
}

export function createBrowserRecognition(lang = 'en-US'): RecognitionBackend {
  const Ctor = recognitionCtor()
  if (!Ctor) throw new Error('SpeechRecognition is not available in this browser')

  const native = new Ctor()
  native.lang = lang
  native.continuous = true
  native.interimResults = true
  native.maxAlternatives = 1

  const backend: RecognitionBackend = {
    start: () => native.start(),
    stop: () => native.stop(),
    abort: () => native.abort(),
    onresult: null,
    onend: null,
    onerror: null,
  }

  native.onresult = (event: unknown) => {
    const e = event as {
      resultIndex: number
      results: ArrayLike<
        ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }
      >
    }

    // Finals: only those added since the last event. Earlier ones were already
    // delivered, and re-reading them is a source of duplicate finals.
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const result = e.results[i]
      const alt = result?.[0]
      if (!alt || result.isFinal !== true) continue
      backend.onresult?.({ transcript: alt.transcript, confidence: alt.confidence ?? 0, isFinal: true })
    }

    // Everything not yet final is one piece of speech, however many results the
    // browser spreads it over. Chrome uses two: delivered one at a time, the
    // second replaced the first, and a question was asked as its last few words.
    const parts: Array<{ transcript: string; confidence: number }> = []
    for (let i = 0; i < e.results.length; i++) {
      const result = e.results[i]
      const alt = result?.[0]
      if (!alt || result.isFinal === true) continue
      parts.push({ transcript: alt.transcript, confidence: alt.confidence ?? 0 })
    }
    if (parts.length === 0) return
    backend.onresult?.({
      transcript: parts.map((part) => part.transcript).join(''),
      confidence: Math.max(...parts.map((part) => part.confidence)),
      isFinal: false,
      parts,
    })
  }
  native.onend = () => backend.onend?.()
  native.onerror = (e: unknown) =>
    backend.onerror?.({ error: String((e as { error?: unknown })?.error ?? 'unknown') })

  return backend
}

/** An utterance that has not started by now is not going to. Measured: a voice
 *  fetched over the network starts about 600 ms after it is asked. */
const SPEECH_START_MS = 4000
/** How long an utterance may take before it is given up on. Measured: about
 *  70 ms a character at this rate. */
const SPEECH_BASE_MS = 5000
const SPEECH_MS_PER_CHAR = 150

function browserSynthesis(): SpeechSynthesis | null {
  if (typeof window === 'undefined') return null
  return (window as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis ?? null
}

/** A voice for `lang` that runs on this device, if the browser has one. */
function voiceOnDevice(synth: SpeechSynthesis, lang: string): SpeechSynthesisVoice | null {
  const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : []
  const local = voices.filter((voice) => voice.localService)
  const tag = (voice: SpeechSynthesisVoice) => voice.lang.replace('_', '-')
  const base = lang.split('-')[0]
  return (
    local.find((voice) => tag(voice) === lang) ?? local.find((voice) => tag(voice).split('-')[0] === base) ?? null
  )
}

/**
 * Where an answer will be turned into sound.
 *
 * `device`: by a voice installed on the visitor's machine. `online`: the
 * browser has voices but none of its own for this language, so it sends the
 * text to its provider (Chrome on Linux without a speech engine lists only
 * Google's). `none`: the browser lists no voices, which is also what it says
 * before it has loaded them; ask again on `voiceschanged`.
 */
export function speechOutput(lang = 'en-US'): 'device' | 'online' | 'none' {
  const synth = browserSynthesis()
  if (!synth || typeof synth.getVoices !== 'function' || synth.getVoices().length === 0) return 'none'
  return voiceOnDevice(synth, lang) ? 'device' : 'online'
}

export function createBrowserSynthesis(lang = 'en-US'): SynthesisBackend {
  const synth = browserSynthesis()
  if (!synth) throw new Error('SpeechSynthesis is not available in this browser')

  return {
    speak(text, onDone) {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang
      utterance.rate = 1.05
      // The panel says speech is made on the device where it can be. Left to
      // itself the browser may pick an online voice even when it has a local one.
      const voice = voiceOnDevice(synth, lang)
      if (voice) utterance.voice = voice

      let done = false
      let startTimer: ReturnType<typeof setTimeout> | null = null
      let endTimer: ReturnType<typeof setTimeout> | null = null
      const finish = () => {
        if (done) return
        done = true
        if (startTimer !== null) clearTimeout(startTimer)
        if (endTimer !== null) clearTimeout(endTimer)
        onDone()
      }
      // The loop waits for every utterance to report back, and a browser's
      // synthesiser does not always: one that never starts, or starts and never
      // ends, would leave the panel on "Speaking" for good.
      const abandon = () => {
        if (done) return
        synth.cancel()
        finish()
      }

      utterance.onstart = () => {
        if (startTimer !== null) clearTimeout(startTimer)
        startTimer = null
      }
      utterance.onend = finish
      // A cancelled utterance fires onerror, not onend. Without this the queue
      // would stall forever on the first interruption. A browser with no voice
      // at all fires it at once ("synthesis-failed"), and the answer is text only.
      utterance.onerror = finish

      startTimer = setTimeout(abandon, SPEECH_START_MS)
      endTimer = setTimeout(abandon, SPEECH_BASE_MS + text.length * SPEECH_MS_PER_CHAR)
      synth.speak(utterance)
    },
    cancel() {
      synth.cancel()
    },
  }
}
