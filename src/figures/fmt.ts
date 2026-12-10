/**
 * Turns a figure's text into HTML. No DOM: the server uses it to render each
 * figure's frame and step list, and the engine uses it in the browser.
 *
 * Two markers inside a text value:
 *   [[Latin]]         a left-to-right island in right-to-left text
 *                     -> <bdi dir="ltr">Latin</bdi>
 *   {{nodeId|words}}  words drawn the way the node they name is drawn
 *                     -> <b class="xf-k t-tone">words</b>
 * Everything else is escaped, except in "rich" mode, which keeps plain
 * <a href="#…"> links.
 */
import type { Figure, Lang, Text } from './types'

type Tones = Record<string, string>

export function pick(v: Text | null | undefined, lang: Lang): string {
  if (v == null) return ''
  if (typeof v === 'string') return v
  return v[lang] != null ? v[lang] : v.en != null ? v.en : ''
}

export function esc(s: unknown): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const islands = (s: string) => s.replace(/\[\[([\s\S]+?)\]\]/g, '<bdi dir="ltr">$1</bdi>')

export function fmt(v: Text | null | undefined, lang: Lang, tones?: Tones, rich?: boolean): string {
  let s = pick(v, lang)
  const links: Array<[string, string]> = []
  if (rich) {
    s = s.replace(/<a href="(#[A-Za-z0-9_-]+)">([\s\S]*?)<\/a>/g, (_, href: string, words: string) => {
      links.push([href, words])
      return '\u0001' + (links.length - 1) + '\u0002'
    })
  }
  s = esc(s)
  s = s.replace(/\{\{([A-Za-z0-9_-]+)\|([\s\S]+?)\}\}/g, (_, id: string, words: string) => {
    const tone = (tones && tones[id]) || 'plain'
    return '<b class="xf-k t-' + tone + '">' + words + '</b>'
  })
  s = islands(s)
  if (rich) {
    s = s.replace(/\u0001(\d+)\u0002/g, (_, i: string) => {
      const [href, words] = links[+i]
      return '<a href="' + href + '">' + islands(esc(words)) + '</a>'
    })
  }
  return s
}

/** The same text with every marker and tag removed, for labels read aloud. */
export function plain(v: Text | null | undefined, lang: Lang): string {
  return pick(v, lang)
    .replace(/\{\{[A-Za-z0-9_-]+\|([\s\S]+?)\}\}/g, '$1')
    .replace(/\[\[([\s\S]+?)\]\]/g, '$1')
    .replace(/<[^>]+>/g, '')
}

/** The tone of every node and region, by id: a term in a step borrows the tone of the node it names. */
export function tonesOf(fig: Figure): Tones {
  const tones: Tones = {}
  for (const n of [...(fig.nodes || []), ...(fig.groups || [])]) tones[n.id] = n.tone || 'plain'
  return tones
}

export const UI = {
  en: { step: 'Step', of: 'of', prev: 'Previous step', next: 'Next step', replay: 'Replay', fig: 'Fig.', steps: 'Steps of this figure' },
  ar: { step: 'الخطوة', of: 'من', prev: 'الخطوة السابقة', next: 'الخطوة التالية', replay: 'إعادة العرض', fig: 'الشكل', steps: 'خطوات هذا الشكل' },
}

/** The icon a node gets from its kind when the figure does not name one. */
export const KIND_ICON: Record<string, string> = {
  doc: 'file-text',
  db: 'database',
  win: 'app-window',
  phone: 'smartphone',
  stack: 'layers',
  gate: 'shield-check',
  check: 'check',
}

/** Icons the engine draws itself, whatever the figures use. */
export const ENGINE_ICONS = ['chevron-left', 'chevron-right', 'rotate-ccw', 'check']

/** The ordered list of steps that sits beside a figure. */
export function stepsHtml(fig: Figure, lang: Lang): string {
  const tones = tonesOf(fig)
  return (fig.steps || [])
    .map(
      (st, i) =>
        '<li data-s="' + (i + 1) + '"><span class="xf-sn" aria-hidden="true"><bdi dir="ltr">' + (i + 1) + '</bdi></span><div class="xf-sb"><strong class="xf-st">' +
        fmt(st.title, lang, tones) + '</strong><p>' + fmt(st.body, lang, tones) + '</p></div></li>',
    )
    .join('')
}

/** One step of a pinned scene, as the body of its article. */
export function stepHtml(fig: Figure, n: number, lang: Lang): string {
  const st = (fig.steps || [])[n - 1]
  if (!st) return ''
  const tones = tonesOf(fig)
  const u = UI[lang] || UI.en
  return (
    '<p class="xf-stepn">' + u.step + ' <bdi dir="ltr">' + n + '</bdi> ' + u.of + ' <bdi dir="ltr">' + fig.steps.length + '</bdi></p>' +
    '<h3>' + fmt(st.title, lang, tones) + '</h3><p>' + fmt(st.body, lang, tones) + '</p>' +
    (st.more ? '<p class="xf-more">' + fmt(st.more, lang, tones, true) + '</p>' : '')
  )
}

/** "Fig. 6", with the number kept left-to-right. */
export function numberHtml(no: number, lang: Lang): string {
  return (UI[lang] || UI.en).fig + ' <bdi dir="ltr">' + no + '</bdi>'
}

/** The stepper's dots: one per step, filled up to the current one. */
export function dotsHtml(step: number, total: number, mark: boolean): string {
  let dots = ''
  for (let i = 1; i <= total; i++) dots += '<i class="' + (i <= step ? 'on' : '') + (i === step && mark ? ' cur' : '') + '"></i>'
  return dots
}

export interface FrameOptions {
  lang: Lang
  /** The figure's number on the page. */
  no: number
  /** The step it shows. */
  step: number
  /** Whether the current step is marked in the stepper. */
  mark?: boolean
  /** Icon name to its inline SVG. The server reads Lucide from disk; the browser has a small map. */
  glyph: (name: string) => string
}

/**
 * A figure's frame: the stage at its final size, the caption and the stepper.
 *
 * The stage's height comes from the grid alone, so the server can render the
 * frame and the page has its final height before any script runs. The engine
 * renders this same markup in the browser and then fills the stage with boxes
 * and wires.
 */
export function frameHtml(fig: Figure, o: FrameOptions): string {
  const u = UI[o.lang] || UI.en
  const total = (fig.steps || []).length || 1
  const grid = fig.grid || { cols: 12, rows: 8 }
  const narrow = fig.narrow
  const size =
    '--cols:' + (grid.cols || 12) + ';--rows:' + (grid.rows || 8) +
    (narrow && narrow.cols ? ';--ncols:' + narrow.cols : '') + (narrow && narrow.rows ? ';--nrows:' + narrow.rows : '')
  const flip = (name: string) => '<span class="flip" style="display:grid">' + o.glyph(name) + '</span>'
  return (
    '<div class="xf-frame">' +
    '<div class="xf-stage" role="img" aria-label="' + esc(plain(fig.alt || fig.title, o.lang)) + '" style="' + size + '">' +
    '<svg class="xf-wires" aria-hidden="true" focusable="false"></svg></div>' +
    '<div class="xf-bar"><p class="xf-cap"><span class="xf-num">' + numberHtml(o.no, o.lang) + '</span><span class="xf-capt">' + fmt(fig.title, o.lang, tonesOf(fig)) + '</span></p>' +
    '<div class="xf-ctl" role="group" aria-label="' + esc(u.steps) + '">' +
    '<button type="button" class="xf-b xf-prev" aria-label="' + esc(u.prev) + '"' + (o.step <= 1 ? ' disabled' : '') + '>' + flip('chevron-left') + '</button>' +
    '<span class="xf-dots" aria-hidden="true">' + dotsHtml(o.step, total, !!o.mark) + '</span><span class="xf-count xf-sr">' + o.step + ' / ' + total + '</span>' +
    '<button type="button" class="xf-b xf-next" aria-label="' + esc(u.next) + '"' + (o.step >= total ? ' disabled' : '') + '>' + flip('chevron-right') + '</button>' +
    '<button type="button" class="xf-b xf-replay">' + o.glyph('rotate-ccw') + '<span class="xf-rt">' + u.replay + '</span></button>' +
    '</div></div></div>' +
    '<p class="xf-live" aria-live="polite"></p>'
  )
}
