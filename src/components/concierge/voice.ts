/**
 * The voice loop.
 *
 * This is the part of the concierge worth building carefully, because it is the
 * part being claimed: turn-taking, barge-in, silence detection and interrupt
 * handling implemented against the raw browser speech API rather than rented
 * from a hosted voice platform. Only the hearing can be hired: where the
 * browser's recogniser cannot reach its service, a fallback recogniser (hosted
 * transcription, `listen.ts`) stands in for it behind the same interface, and
 * everything below goes on as before.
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
  /**
   * How long a pause ends the visitor's turn with this recogniser, where that is
   * not the loop's own `silenceMs`: after interim text, and after a final. A
   * recogniser that reports partial text only every second or so needs longer
   * after it, or a pause between two reports is taken for the end of the turn.
   */
  pace?: { afterInterim: number; afterFinal: number }
  onresult: ((e: RecognitionEvent) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

/**
 * What turns an answer into sound.
 *
 * `speak` says one sentence and calls `onDone` when it has been heard, and
 * `onProgress` with how many of its characters have been said, as often as the
 * voice can tell. The rest is for a voice that makes its audio somewhere else
 * and wants a head start: `begin` when a question has been asked and its answer
 * is on the way, `prepare` with each sentence the moment it is known (possibly
 * long before its turn to be spoken), and `end` when the answer has no more to
 * come. A voice without them is handed each sentence only when it is its turn.
 */
export interface SynthesisBackend {
  speak(text: string, onDone: () => void, onProgress?: (said: number) => void): void
  cancel(): void
  begin?(): void
  prepare?(text: string): void
  end?(): void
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
  /**
   * What to listen through when the browser's recogniser cannot: it fails with
   * `network` (it opened the microphone and could not reach its service), it
   * has no service it may use, or its sessions keep dying at once. The loop
   * moves once per voice session and does not move back. Not for a refused or
   * missing microphone, which the fallback would need as well.
   */
  fallbackRecognition?: () => RecognitionBackend
  /** Called when the loop moves to the fallback, for what the panel tells the visitor. */
  onFallback?: () => void
  createSynthesis?: () => SynthesisBackend
  onError?: (e: unknown) => void
  /** Called with each answer token as it streams, for the on-screen transcript. */
  onAnswerToken?: (token: string) => void
  /**
   * Called with as much of the answer as has been said aloud so far, as the
   * voice reports it: word by word where it can, sentence by sentence where it
   * cannot. For captions that keep pace with the voice rather than with the
   * network, which delivers a whole answer in well under a second.
   */
  onSpoken?: (text: string) => void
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
 * How long before a phrase's first words reach the loop its sound may have
 * begun. A phrase can hold nothing the loop had finished saying before that.
 * Measured: the first result for a sentence came 0.3 to 1.4 s after it started,
 * on a fast connection. This allows a second more for a slow one.
 */
const ECHO_LAG_MS = 2500
/** Lines this old are of no use to any phrase that could still be open. */
const SCRIPT_KEEP_MS = 60_000

/** In `freshSpeech`: a letter that does not match costs what two that do earn. */
const MISMATCH_COST = 2
/** …and at most this share of an opening may be mismatched for it to count as the loop's own. */
const OWN_TOLERANCE = 0.3
/** A shorter opening than this, with more after it, matches something the loop
 *  said by accident ("and", "he is"), unless it opens one of its sentences. */
const MIN_OWN_OPENING = 8
/** This many letters from the start, an opening may be out by one letter at most. */
const OWN_HEAD = 8
/** An edit count no alignment comes back from. */
const NEVER = 1_000_000_000
/** After the loop's own words, two words with this many letters between them
 *  are a visitor, as are any three. Less is a word the recogniser got wrong. */
const MIN_NEW_LETTERS = 10
/** With none of the loop's words before them, two words this long between them are ("uh oh" is). */
const MIN_WORD_LETTERS = 4

/** A turn that is only this is a request to be quiet, not a question. */
const ONLY_AN_INTERRUPTION =
  /^(?:(?:ok|okay|hey|oh|no|please|sorry|just) )*(?:stop|wait|pause|quiet|enough|hold on|hang on|shut up|be quiet|never mind|one second|one sec|one moment|a second|a moment)(?: (?:stop|wait|it|now|there|talking|please|thanks|thank you|a second|a sec|a moment|a minute))*$/

/** A session that ends sooner than this without hearing anything did not really start. */
const QUICK_END_MS = 1000
const RETRY_MS = 300
/** This many sessions in a row that failed or died at once, and listening is not going to work. */
const MAX_BARREN_SESSIONS = 3
/** Errors no retry will cure. The last two are the fallback's: hosted listening
 *  is switched off, or has spent what it may spend. */
const HOPELESS = new Set([
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
  'language-not-supported',
  'voice-off',
  'voice-limit',
])
/** Errors that say the browser's own recogniser cannot work here, while the
 *  microphone can. A fallback recogniser would. */
const MOVE_ON = new Set(['network', 'service-not-allowed', 'language-not-supported'])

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

/** Something the recogniser may report that the visitor did not just say. */
export interface KnownLine {
  text: string
  /** A sentence the synthesiser spoke, as against visitor words already dealt with. */
  spoken: boolean
}

/**
 * What in `heard` is not the loop's own words coming back.
 *
 * `known` is what the recogniser may report that the visitor did not just say,
 * in the order it happened: the sentences handed to the synthesiser, and visitor
 * words the loop has already dealt with (the question it is answering). A plain
 * string in the list is a spoken sentence. The microphone picks the synthesiser
 * up, and the recogniser transcribes it well (finals at 0.93 to 0.97 confidence
 * when measured), so a confidence floor cannot tell the two apart. What can is
 * that the loop knows what it said.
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
export function freshSpeech(
  heard: string,
  known: string | ReadonlyArray<string | KnownLine>,
): { text: string; echoed: boolean } {
  let words = heard.trim().split(/\s+/).filter(Boolean)

  /** Where each spoken sentence begins, counted in letters. */
  const sentenceStarts = new Set<number>()
  let text = ''
  if (typeof known === 'string') text = letters(known)
  else {
    for (const line of known) {
      const spoken = typeof line === 'string' || line.spoken
      const lineLetters = letters(typeof line === 'string' ? line : line.text)
      if (!lineLetters) continue
      if (spoken) sentenceStarts.add(text.length)
      text += lineLetters
    }
  }

  let echoed = false
  while (text && words.length > 0) {
    const own = ownOpening(words, text, sentenceStarts)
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
 * recogniser does to speech: a wrong word, or a word cut off. It does not allow
 * for a wrong start. "What is his latest project" is a visitor leading into
 * words the answer used, not a mishearing of "…agents. His latest project", and
 * most follow-up questions are of that kind.
 */
function ownOpening(words: string[], text: string, sentenceStarts: ReadonlySet<number>): number {
  /** Where each word ends, counted in letters from the start. */
  const ends: number[] = []
  let pattern = ''
  for (const word of words) {
    pattern += letters(word)
    ends.push(pattern.length)
  }
  if (!pattern) return 0

  // The first word has to be the loop's, give or take a letter if it is long
  // enough to tell ("this" for "his"), and the first few letters after it close
  // to: "is he a senior engineer" opens with a word of "he is a senior
  // engineer" and is not it.
  const firstWord = ends.find((end) => end > 0) ?? 0
  const firstWordEdits = firstWord < 4 ? 0 : Math.max(1, Math.floor(firstWord * OWN_TOLERANCE))
  const headEdits = Math.max(1, firstWordEdits)

  // Approximate matching by dynamic programming (Sellers). After row i,
  // `row[j]` is the fewest edits that turn the first i letters heard into some
  // stretch of `text` ending at j; the stretch may begin anywhere. The opening
  // kept is the one whose matched letters most outweigh its edits.
  const rows = Math.min(pattern.length, Math.ceil(text.length * (1 + OWN_TOLERANCE)) + 16)
  let above = new Int32Array(text.length + 1)
  let row = new Int32Array(text.length + 1)
  /** For each length of opening: the fewest edits it takes, and whether it
   *  can be matched letter for letter from where a spoken sentence starts. */
  const editsAt = new Int32Array(rows + 1)
  const opensSentenceAt = new Uint8Array(rows + 1)
  let own = 0
  let ownScore = 0
  for (let i = 1; i <= rows; i++) {
    const allowed = i <= firstWord ? firstWordEdits : i <= OWN_HEAD ? headEdits : NEVER
    row[0] = i > allowed ? NEVER : i
    let fewest = row[0]
    let opensSentence = false
    const ch = pattern.charCodeAt(i - 1)
    for (let j = 1; j <= text.length; j++) {
      let edits = Math.min(above[j - 1] + (ch === text.charCodeAt(j - 1) ? 0 : 1), above[j] + 1, row[j - 1] + 1)
      if (edits > allowed) edits = NEVER
      row[j] = edits
      if (edits < fewest) fewest = edits
      if (edits === 0 && sentenceStarts.has(j - i)) opensSentence = true
    }
    if (fewest >= NEVER) break
    editsAt[i] = fewest
    opensSentenceAt[i] = opensSentence ? 1 : 0
    // On a tie the shorter opening wins: the longer one got there by spending
    // edits on the words after it, which is how a visitor's words get taken.
    const score = i - MISMATCH_COST * fewest
    if (score > ownScore) {
      own = i
      ownScore = score
    }
    ;[above, row] = [row, above]
  }

  // A word is the loop's own only if all of it is inside the opening, so the
  // opening is judged where its last whole word ends: the best match can run on
  // into the next word by chance ("wo" of "work" for "do").
  const firstNew = ends.findIndex((end) => end > own)
  const wholeWords = firstNew === -1 ? words.length : firstNew
  const length = wholeWords === 0 ? 0 : ends[wholeWords - 1]
  if (length === 0) return 0

  // A handful of letters has to match exactly: with one edit allowed, "hey"
  // would pass for "he".
  if (editsAt[length] > (length < 5 ? 0 : Math.floor(length * OWN_TOLERANCE))) return 0
  // A few words with more after them match by accident ("and", "he is"), unless
  // they are, letter for letter, how one of the loop's sentences begins.
  if (firstNew !== -1 && length < MIN_OWN_OPENING && !(editsAt[length] === 0 && opensSentenceAt[length] === 1)) return 0
  return wholeWords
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
  /** The sentences of the current answer that have been said in full. */
  let spokenBefore = ''
  /** What was last reported as said, so the same text is not reported twice. */
  let lastSaid = ''

  /**
   * What the recogniser may report that the visitor did not just say, in order:
   * each sentence handed to the synthesiser, with when it stopped being heard,
   * and visitor words already dealt with (the question being answered, or words
   * a typed question replaced), which it may still be finishing.
   */
  let script: Array<KnownLine & { until: number | null }> = []
  /** When the phrase the recogniser is in the middle of produced its first
   *  words. Null between phrases. */
  let phraseOpenedAt: number | null = null

  // The recognition session.
  let sessionStartedAt = 0
  let sessionHeard = false
  let sessionFailed = false
  /** Sessions in a row that failed, or ended at once, without hearing anything. */
  let barrenSessions = 0
  /** The error that made the last of them fail, if one did: what giving up reports. */
  let lastError: string | null = null
  /** What the next recogniser is made with, and whether that is the fallback. */
  let makeNext = makeRecognition
  let movedOn = false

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

  /** Waits out a pause after the latest result: a final one, or text still being heard. */
  function armSilenceTimer(final = false): void {
    clearSilenceTimer()
    const pace = recognition?.pace
    silenceTimer = setTimeout(endVisitorTurn, pace ? (final ? pace.afterFinal : pace.afterInterim) : silenceMs)
  }

  function getSynthesis(): SynthesisBackend {
    synthesis ??= makeSynthesis()
    return synthesis
  }

  /** Reports what of the answer has been said, if it has moved on. */
  function said(text: string): void {
    if (text === lastSaid) return
    lastSaid = text
    opts.onSpoken?.(text)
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
      recognition = makeNext()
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
    phraseOpenedAt = null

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
      if (moveOn()) return
      giveUp(lastError ?? 'unavailable')
      return
    }
    retryTimer = setTimeout(startRecognition, RETRY_MS * barrenSessions)
  }

  function handleError(e: { error: string }): void {
    if (!active) return
    // 'no-speech' and 'aborted' are routine; onend follows and restarts us.
    if (e.error === 'no-speech' || e.error === 'aborted') return
    // Measured on a visitor's Chrome: `network` 0.9 s after every start, the
    // microphone open and nothing ever heard. No retry cures that, and the
    // fallback does: move at once rather than after three failures.
    if (MOVE_ON.has(e.error) && moveOn()) return
    if (HOPELESS.has(e.error)) {
      giveUp(e.error)
      return
    }
    sessionFailed = true
    lastError = e.error
    opts.onError?.(new RecognitionError(e.error, false))
  }

  /**
   * Listen through the fallback from now on. False when there is none, or the
   * loop is already on it.
   *
   * The recogniser being left is cut off first: its own `onend` and any late
   * result belong to a session the loop has walked away from. The turn buffer
   * stays, so words it had started hearing are joined by what the fallback
   * hears next.
   */
  function moveOn(): boolean {
    if (movedOn || !opts.fallbackRecognition) return false
    movedOn = true
    const left = recognition
    recognition = null
    if (left) {
      left.onresult = null
      left.onend = null
      left.onerror = null
      try {
        left.abort()
      } catch {
        // Already stopped, which is all that was wanted.
      }
    }
    if (retryTimer !== null) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
    makeNext = opts.fallbackRecognition
    barrenSessions = 0
    lastError = null
    opts.onFallback?.()
    startRecognition()
    return true
  }

  /** Listening is not going to work. Stop, then say why. */
  function giveUp(code: string): void {
    stop()
    opts.onError?.(new RecognitionError(code, true))
  }

  function remember(text: string, spoken: boolean): { until: number | null } {
    const now = Date.now()
    script = script.filter((line) => line.until === null || line.until > now - SCRIPT_KEEP_MS)
    const line = { text, spoken, until: spoken ? null : now }
    script.push(line)
    return line
  }

  /** The synthesiser has been cut off: nothing in the script is audible any more. */
  function hush(): void {
    const now = Date.now()
    for (const line of script) line.until ??= now
  }

  /**
   * What the phrase now open can contain that is not the visitor.
   *
   * A phrase holds sound from a little before its first words arrived, and
   * nothing older. So a follow-up that begins a second or two after the answer
   * is compared with nothing at all, however much of the answer it mentions;
   * the last of the loop's own voice, arriving after it has gone quiet, is in a
   * phrase that opened while it was speaking.
   */
  function known(): KnownLine[] {
    const since = (phraseOpenedAt ?? Date.now()) - ECHO_LAG_MS
    return script.filter((line) => line.until === null || line.until >= since)
  }

  /**
   * The part of a result firm enough to act on while answering.
   *
   * Chromium reports interim text in two pieces: an opening it has stopped
   * revising, and a tail it has not. The tail arrives sooner, but it is a guess,
   * and a guess at the loop's own speech is exactly what must not interrupt it.
   * So only the settled opening counts. A single word never gets one (Chrome
   * sends it as a tail, then as a final), so it interrupts on its final.
   */
  function settled(e: RecognitionEvent, text: string): string | null {
    if (e.isFinal) return text

    const parts = e.parts ?? [{ transcript: e.transcript, confidence: e.confidence }]
    // A browser that does not say how settled the text is reports 0 throughout,
    // and its content is all there is to go on.
    if (parts.every((part) => part.confidence === 0)) return text

    let opening = ''
    for (const part of parts) {
      if (part.confidence < settledFloor) break
      opening += part.transcript
    }
    return opening.trim() || null
  }

  /** Is what is left, once the loop's own words are taken out, a person speaking? */
  function isNewSpeech(fresh: { text: string; echoed: boolean }): boolean {
    if (!fresh.text) return false
    // "Stop" means stop, on its own or after the loop's own words.
    if (ONLY_AN_INTERRUPTION.test(normalise(fresh.text))) return true
    // Any other single word waits for a second: it could as well be the first
    // word of the loop's own sentence, misheard.
    const words = fresh.text.split(' ').length
    const size = letters(fresh.text).length
    if (!fresh.echoed) return words >= 2 && size >= MIN_WORD_LETTERS
    return words >= 3 || (words === 2 && size >= MIN_NEW_LETTERS)
  }

  function handleResult(e: RecognitionEvent): void {
    if (!active) return
    sessionHeard = true
    barrenSessions = 0
    lastError = null

    const text = e.transcript.trim()
    if (text) {
      phraseOpenedAt ??= Date.now()
      if (state === 'thinking' || state === 'speaking') hearWhileAnswering(e, text)
      else if (state === 'listening') hearWhileListening(e, text)
    }
    if (e.isFinal) phraseOpenedAt = null
  }

  /**
   * Is this the recogniser's last word on a phrase? Chrome on Android marks
   * every revision of a phrase final and gives it no confidence until the last;
   * taken at their word, the revisions pile up into one long question.
   */
  function isSettledFinal(e: RecognitionEvent): boolean {
    return e.isFinal && e.confidence > 0
  }

  function hearWhileAnswering(e: RecognitionEvent, text: string): void {
    const firm = settled(e, text)
    if (firm === null) return trace(e, 'still changing')

    const fresh = freshSpeech(firm, known())
    if (!isNewSpeech(fresh)) return trace(e, fresh.text ? 'too little' : 'own voice')

    trace(e, 'interruption', fresh.text)
    bargeIn(fresh.text, isSettledFinal(e))
  }

  function hearWhileListening(e: RecognitionEvent, text: string): void {
    const final = isSettledFinal(e)
    let heard = text

    // The answer has ended or been interrupted, and the recogniser may not have
    // finished with it: the final for its last sentence comes after the
    // sentence does. The same goes for a question whose answer failed at once.
    const fresh = freshSpeech(text, known())
    if (fresh.echoed) {
      if (!isNewSpeech(fresh)) {
        if (final && interim) {
          // A final is the recogniser's last word on a phrase. If it holds none
          // of what an interim result showed as the visitor's, that was withdrawn.
          interim = ''
          emitTranscript(false)
        } else if (currentTranscript()) {
          // The phrase the visitor is in is still growing, even though this
          // result adds nothing of theirs. Do not close the turn on its first words.
          armSilenceTimer()
        }
        return trace(e, 'own voice')
      }
      heard = fresh.text
    }

    if (final) {
      const key = normalise(heard)
      if (!key || seenFinals.has(key)) {
        // Duplicate delivery of one utterance — common around session restarts.
        // Still counts as activity, so keep the silence timer alive.
        armSilenceTimer(true)
        return trace(e, 'repeat')
      }
      seenFinals.add(key)
      finalParts.push(heard)
      interim = ''
      emitTranscript(true)
    } else {
      interim = heard
      emitTranscript(false)
    }

    trace(e, 'visitor', heard === text ? undefined : heard)
    armSilenceTimer(final)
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
    spokenBefore = ''
    lastSaid = ''

    // The recogniser may still be finishing the phrase this question came from:
    // its final can arrive after the turn has closed.
    remember(question, false)

    setState('thinking')
    // A voice that has to connect somewhere does it while the model thinks.
    getSynthesis().begin?.()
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
      getSynthesis().end?.()
      pump(myTurn)
    } catch (e) {
      if (!active || myTurn !== turnId) return
      opts.onError?.(e)
      // The answer ends here. What the synthesiser was already given is still
      // being said, so the loop is not "listening" yet: it goes back once the
      // room is quiet, and until then its own voice is still its own.
      streamComplete = true
      getSynthesis().end?.()
      pump(myTurn)
    }
  }

  function enqueueSpeech(myTurn: number, text: string): void {
    if (!text || myTurn !== turnId) return
    getSynthesis().prepare?.(text)
    speechQueue.push(text)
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
    const line = remember(next, true)
    const before = spokenBefore
    const upTo = (part: string) => (before ? `${before} ${part}` : part)
    let shown = 0
    getSynthesis().speak(
      next,
      () => {
        line.until ??= Date.now()
        // A sentence that was cut off may report back late, when another answer
        // is already speaking. That report is about a turn that is over.
        if (myTurn !== turnId || !active) return
        spokenBefore = upTo(next)
        said(spokenBefore)
        utteranceInFlight = false
        pump(myTurn)
      },
      (count) => {
        if (myTurn !== turnId || !active) return
        const end = Math.min(Math.floor(count), next.length)
        if (end <= shown) return
        shown = end
        said(upTo(next.slice(0, end)))
      },
    )
  }

  function backToListening(): void {
    speechQueue = []
    utteranceInFlight = false
    streamComplete = false
    clearTurnBuffer()
    clearSilenceTimer()
    setState('listening')
  }

  /** Cut the answer off: nothing more of it is fetched, queued or spoken. */
  function silence(): void {
    turnId += 1 // first, so that a sentence reporting its own cancellation finds the turn over

    speechQueue = []
    utteranceInFlight = false
    streamComplete = false
    getSynthesis().cancel()
    // What was said stays in the script: the recogniser goes on reporting the
    // phrase that was cut into, with the loop's own words at the front of it.
    hush()
  }

  /** Abandon the answer in flight, mid-sentence, and listen. */
  function dropAnswer(): void {
    silence()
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
    armSilenceTimer(isFinal)
  }

  /* ── public surface ───────────────────────────────────────────────────── */

  function start(): void {
    if (active) return
    active = true
    barrenSessions = 0
    lastError = null
    // Each voice session tries the browser's own recogniser first.
    makeNext = makeRecognition
    movedOn = false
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
    script = []
    phraseOpenedAt = null
    clearTurnBuffer()
    setState('idle')
  }

  function sendText(text: string): void {
    const question = text.trim()
    if (!question || !active) return
    // Words the visitor was in the middle of saying go with the turn this
    // replaces. The recogniser will still deliver their final.
    const unfinished = currentTranscript()
    if (unfinished) remember(unfinished, false)
    // Typing over a spoken answer is an interruption like any other.
    if (state === 'thinking' || state === 'speaking') silence()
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
    start(track?: MediaStreamTrack): void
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

/**
 * The browser's own recogniser.
 *
 * `track` is the microphone to listen to, already through the browser's noise
 * suppression and echo cancellation. Left to itself Chrome's recogniser opens
 * the microphone raw, so room noise and the agent's own voice from the speakers
 * go straight to Google's service. Chrome takes a track from version 135; an
 * older browser ignores it and opens the microphone as before.
 */
export function createBrowserRecognition(
  lang = 'en-US',
  track?: () => MediaStreamTrack | null,
): RecognitionBackend {
  const Ctor = recognitionCtor()
  if (!Ctor) throw new Error('SpeechRecognition is not available in this browser')

  const native = new Ctor()
  native.lang = lang
  native.continuous = true
  native.interimResults = true
  native.maxAlternatives = 1

  const backend: RecognitionBackend = {
    start: () => {
      const clean = track?.()
      if (clean && clean.readyState === 'live') native.start(clean)
      else native.start()
    },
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

/**
 * The best-sounding voice the browser has for `lang`, or null to leave it to
 * the browser.
 *
 * Natural first: Edge's "(Natural)" voices, then Chrome's Google voices, then a
 * Mac's premium ones. The voices installed on a Windows or Linux machine sound
 * robotic (the owner's complaint, 2026-12-17), so they come after; among them
 * the visitor's own default, since on a Mac set to a British voice the first
 * American one in the list is a novelty voice. The better voices are made on
 * the browser maker's servers, which `speechOutput` reports.
 */
function pickVoice(synth: SpeechSynthesis, lang: string): SpeechSynthesisVoice | null {
  const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : []
  const tag = (voice: SpeechSynthesisVoice) => voice.lang.replace('_', '-')
  const same = voices.filter((voice) => tag(voice).split('-')[0] === lang.split('-')[0])
  const rank = (voice: SpeechSynthesisVoice) =>
    /\b(natural|neural)\b/i.test(voice.name)
      ? 0
      : /^google\b/i.test(voice.name)
        ? 1
        : /\b(premium|enhanced)\b/i.test(voice.name)
          ? 2
          : voice.default
            ? 3
            : voice.localService
              ? 4
              : 5
  const exact = (voice: SpeechSynthesisVoice) => (tag(voice) === lang ? 0 : 1)
  return [...same].sort((a, b) => rank(a) - rank(b) || exact(a) - exact(b))[0] ?? null
}

/** How fast a browser voice gets through a sentence, for one that does not say.
 *  Measured: about 70 ms a character at the rate below. */
const SPEECH_MS_PER_CHAR_SAID = 70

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
  return pickVoice(synth, lang)?.localService ? 'device' : 'online'
}

export function createBrowserSynthesis(lang = 'en-US'): SynthesisBackend {
  const synth = browserSynthesis()
  if (!synth) throw new Error('SpeechSynthesis is not available in this browser')

  /** Sentences that have not reported back yet. */
  const unfinished = new Set<() => void>()

  return {
    speak(text, onDone, onProgress) {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang
      utterance.rate = 1.05
      const voice = pickVoice(synth, lang)
      if (voice) utterance.voice = voice

      let done = false
      let startTimer: ReturnType<typeof setTimeout> | null = null
      let endTimer: ReturnType<typeof setTimeout> | null = null
      /** Guesses how far the voice has got, until it says so itself. */
      let guess: ReturnType<typeof setInterval> | null = null
      let boundaries = false
      const finish = () => {
        if (done) return
        done = true
        unfinished.delete(finish)
        if (startTimer !== null) clearTimeout(startTimer)
        if (endTimer !== null) clearTimeout(endTimer)
        if (guess !== null) clearInterval(guess)
        onProgress?.(text.length)
        onDone()
      }
      unfinished.add(finish)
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
        // Local voices report each word; Chrome's online ones report nothing,
        // and for them the captions go at the voice's usual pace.
        if (!onProgress) return
        const started = Date.now()
        guess = setInterval(() => {
          if (boundaries || done) return
          onProgress(Math.min(text.length - 1, Math.floor((Date.now() - started) / SPEECH_MS_PER_CHAR_SAID)))
        }, 100)
      }
      utterance.onboundary = (e) => {
        if (done) return
        boundaries = true
        const length = e.charLength || (/^\S+/.exec(text.slice(e.charIndex))?.[0].length ?? 0)
        onProgress?.(e.charIndex + length)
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
      // Not left to the browser's own report: one that never came would leave a
      // dropped sentence's clock running, to cut off whatever is speaking later.
      for (const finish of [...unfinished]) finish()
    },
  }
}
