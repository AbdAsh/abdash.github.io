/**
 * The page's one script.
 *
 * Everything here is an enhancement. Without it the page is still a complete
 * document in its language: the language links navigate, the chapters are
 * anchors, and each figure's steps are written out beside it.
 *
 * With it: the figures are drawn, the language switch mirrors the page in
 * place, and the theme and motion controls work and are remembered.
 */
import { figures } from '../figures'
import { startFigures } from '../figures/engine.js'

type Lang = 'en' | 'ar'
type Tables = Record<Lang, Record<string, string>>

const NAMES: Record<Lang, string> = { en: 'English', ar: 'العربية' }
const other = (l: Lang): Lang => (l === 'ar' ? 'en' : 'ar')
const dirOf = (l: Lang) => (l === 'ar' ? 'rtl' : 'ltr')

const de = document.documentElement
const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector)
const $$ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll<T>(selector))
const json = <T>(id: string): T => JSON.parse(document.getElementById(id)?.textContent || '{}')
const reduced = () => de.getAttribute('data-motion') === 'reduced'
const hasIO = 'IntersectionObserver' in window

/** Storage is refused in some private modes. A choice that cannot be saved still applies to this visit. */
function remember(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* nothing to do */
  }
}

/* ── one-shot reveals ───────────────────────────────────────────────────────
   Set up first, so that nothing can stay hidden if a later part fails. */

const revealed = $$('[data-r]')
if (hasIO) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        e.target.classList.add('in')
        io.unobserve(e.target)
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0 },
  )
  revealed.forEach((el) => io.observe(el))
} else {
  revealed.forEach((el) => el.classList.add('in'))
}

/* ── figures ────────────────────────────────────────────────────────────── */

const engine = startFigures(figures, json<Record<string, string>>('xf-icons'))

// From here on, links glide to their chapter. The note in base.css says why not sooner.
addEventListener('load', async () => {
  await document.fonts.ready
  de.dataset.settled = ''
})

/* ── where you are ──────────────────────────────────────────────────────── */

const sections = $$('main > section[id]')
let current = sections[0]
const chapterLinks = new Map($$<HTMLAnchorElement>('.nav a').map((a) => [a.hash.slice(1), a]))
const hereNo = $('#here-n')
const hereTitle = $('#here-t')

function updateHere() {
  for (const [id, a] of chapterLinks) {
    if (id === current.id) a.setAttribute('aria-current', 'location')
    else a.removeAttribute('aria-current')
  }
  if (hereNo) hereNo.textContent = `${current.dataset.n}/${String(sections.length).padStart(2, '0')}`
  if (hereTitle) hereTitle.textContent = chapterLinks.get(current.id)?.lastElementChild?.textContent ?? ''
}

if (hasIO) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        current = e.target as HTMLElement
        updateHere()
      }
    },
    { rootMargin: '-40% 0px -55% 0px', threshold: 0 },
  )
  sections.forEach((s) => io.observe(s))
}

/* ── language ───────────────────────────────────────────────────────────────
   The server rendered one language. Both tables are in the page as data, so
   the other one is a swap of strings and two attributes on <html>, not a new
   document: the figures mirror because they are laid out from those attributes. */

// The strings are the site's own, written in src/i18n and compiled into the page
// at build time. They are HTML on purpose (a few carry <bdi> and links), and no
// visitor input ever reaches them, which is what makes innerHTML safe below.
const tables = json<Tables>('i18n')
let lang: Lang = de.lang === 'ar' ? 'ar' : 'en'

const t = (key: string, l: Lang = lang) => tables[l]?.[key] ?? tables.en?.[key] ?? ''
function plain(key: string, l: Lang = lang) {
  const span = document.createElement('span')
  span.innerHTML = t(key, l)
  return span.textContent ?? ''
}

const live = $('#live')
const say = (text: string) => {
  if (live) live.textContent = text
}

const echo = $('#echo')
const echoCaption = $('#echo-cap')
const compactLabel = $('#lang1-t')
const langLinks = $$<HTMLAnchorElement>('.lang a')
const switches = $$<HTMLAnchorElement>('a[data-switch]')
/** Each language's address, as the server wrote it: the work page has its own two. */
const paths = Object.fromEntries(langLinks.map((a) => [a.dataset.lang, a.getAttribute('href')])) as Record<Lang, string>

function applyLang(l: Lang) {
  lang = l
  const o = other(l)
  de.lang = l
  de.dir = dirOf(l)
  // Every figure re-renders now, before anything below is measured.
  engine.sync()

  document.title = plain('title')
  for (const el of $$('[data-i18n]')) el.innerHTML = t(el.dataset.i18n!)
  for (const el of $$('[data-i18n-a]')) {
    for (const pair of el.dataset.i18nA!.split(';')) {
      const [attribute, key] = pair.split(':')
      el.setAttribute(attribute, plain(key))
    }
  }

  // The far side of the hero always shows the other language.
  if (echo) {
    echo.lang = o
    echo.dir = dirOf(o)
    for (const el of $$('[data-echo]', echo)) el.innerHTML = t(el.dataset.echo!, o)
  }
  if (echoCaption) {
    echoCaption.lang = l
    echoCaption.dir = dirOf(l)
  }
  if (compactLabel) {
    compactLabel.textContent = NAMES[o]
    compactLabel.lang = o
    compactLabel.dir = dirOf(o)
  }
  for (const a of langLinks) {
    if (a.dataset.lang === l) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  }
  for (const a of switches) {
    a.href = paths[o]
    a.hreflang = o
  }
  updateHere()

  // Each language has its own address; keep the one shown in step, so a reload
  // or a copied link opens the language the visitor is reading.
  try {
    history.replaceState(history.state, '', paths[l] + location.search + location.hash)
  } catch {
    /* refused on some sandboxed origins; the page is still in the right language */
  }
}

/* The mirror: the page turns over and the reading position is kept. The anchor
   is the block under the visitor's eyes; after the swap it is put back at the
   same height, because Arabic and English paragraphs are not the same length. */

const KEEP =
  'figure.xf, ol.xf-steps, .xf-steptext, .step, .xp, .feat, .lab, .pj, .sk__row, .agent, .prose, .head, .hero__main, .echo, .nums, .mail, .links'

function anchorAt(): Element {
  const y = Math.round(window.innerHeight * 0.42)
  for (const x of [0.5, 0.27, 0.73]) {
    const hit = document.elementFromPoint(Math.round(window.innerWidth * x), y)?.closest(KEEP)
    // The pinned figure does not move with the text beside it.
    if (hit && !hit.closest('.scene__fig')) return hit
  }
  const section = document.elementFromPoint(Math.round(window.innerWidth / 2), y)?.closest('main > section')
  return section ?? current ?? sections[0]
}

function switchLang(l: Lang, from?: Element | null) {
  if (l === lang) return
  const anchor = from ?? anchorAt()
  const before = anchor.getBoundingClientRect().top

  const swap = () => {
    applyLang(l)
    const moved = anchor.getBoundingClientRect().top - before
    if (Math.abs(moved) > 1) window.scrollBy({ top: moved, left: 0, behavior: 'instant' })
  }
  const announce = () => say(plain('lang.now'))

  if (reduced()) {
    swap()
    announce()
    return
  }
  if (!document.startViewTransition) {
    swap()
    announce()
    de.classList.add('lang-fade')
    setTimeout(() => de.classList.remove('lang-fade'), 300)
    return
  }
  de.classList.add('vt-lang')
  const transition = document.startViewTransition(swap)
  transition.ready.catch(() => {})
  const done = () => {
    de.classList.remove('vt-lang')
    announce()
  }
  transition.finished.then(done, done)
}

/** A click meant to open the link somewhere else is left to the browser. */
const plainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

for (const a of langLinks) {
  a.addEventListener('click', (e) => {
    if (!plainClick(e)) return
    e.preventDefault()
    switchLang(a.dataset.lang as Lang)
  })
}
for (const a of switches) {
  a.addEventListener('click', (e) => {
    if (!plainClick(e)) return
    e.preventDefault()
    // The hero's own button stays where it is; a control in the bar keeps what is being read.
    switchLang(other(lang), a.closest('.bar') ? null : a)
  })
}

/* ── theme and motion ───────────────────────────────────────────────────── */

const themeButton = $('#theme')
const motionSwitch = $('#motion')
const themeColor = $<HTMLMetaElement>('meta[name="theme-color"]')

function syncControls() {
  themeButton?.setAttribute('aria-pressed', String(de.getAttribute('data-theme') === 'dark'))
  motionSwitch?.setAttribute('aria-checked', String(!reduced()))
  // The browser's own chrome takes the colour of the bar it sits above.
  if (themeColor) themeColor.content = getComputedStyle(de).getPropertyValue('--surface').trim() || themeColor.content
}

themeButton?.addEventListener('click', () => {
  const next = de.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'
  const set = () => {
    de.setAttribute('data-theme', next)
    syncControls()
  }
  // Light is the default, so only the other choice needs remembering.
  remember('abdash:theme', next === 'dark' ? 'dark' : null)
  if (document.startViewTransition && !reduced()) document.startViewTransition(set).ready.catch(() => {})
  else set()
})

motionSwitch?.addEventListener('click', () => {
  // The figures watch this attribute themselves and settle when motion goes off.
  if (reduced()) {
    de.removeAttribute('data-motion')
    remember('abdash:motion', 'full')
  } else {
    de.setAttribute('data-motion', 'reduced')
    remember('abdash:motion', 'reduced')
  }
  syncControls()
})

/* ── chapter menu (under 1100px) ────────────────────────────────────────── */

const bar = $('#bar')
const menuButton = $('#chap')

function setMenu(open: boolean) {
  bar?.classList.toggle('is-open', open)
  menuButton?.setAttribute('aria-expanded', String(open))
}
const menuOpen = () => !!bar?.classList.contains('is-open')

menuButton?.addEventListener('click', () => setMenu(!menuOpen()))
for (const a of chapterLinks.values()) a.addEventListener('click', () => setMenu(false))
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menuOpen()) return
  setMenu(false)
  menuButton?.focus()
})
document.addEventListener('click', (e) => {
  if (menuOpen() && !bar?.contains(e.target as Node)) setMenu(false)
})

/* ── progress line ──────────────────────────────────────────────────────────
   A CSS scroll timeline where the browser has one; otherwise one listener,
   throttled to a frame. */

if (!window.CSS?.supports?.('animation-timeline: scroll()')) {
  const line = $('.progress')
  let queued = false
  const draw = () => {
    queued = false
    const max = de.scrollHeight - window.innerHeight
    line?.style.setProperty('--p', max > 0 ? Math.min(1, window.scrollY / max).toFixed(4) : '0')
  }
  window.addEventListener(
    'scroll',
    () => {
      if (queued) return
      queued = true
      requestAnimationFrame(draw)
    },
    { passive: true },
  )
  draw()
}

/* ── copy the address ───────────────────────────────────────────────────── */

const copyButton = $('#copy')
const copyLabel = $('#copy-t')
const address = $('#mail')
let copyTimer = 0

copyButton?.addEventListener('click', () => {
  if (!address || !copyLabel) return
  const done = () => {
    copyLabel.innerHTML = t('copied')
    say(plain('copy.status'))
    clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => (copyLabel.innerHTML = t('copy')), 2400)
  }
  // No clipboard access: select the address, so one keystroke still copies it.
  const select = () => {
    const range = document.createRange()
    range.selectNodeContents(address)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    say(plain('copy.fallback'))
  }
  if (!navigator.clipboard?.writeText) return select()
  navigator.clipboard.writeText(address.textContent ?? '').then(done, select)
})

syncControls()
updateHere()
