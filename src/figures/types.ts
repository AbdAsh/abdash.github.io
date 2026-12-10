/**
 * The shape of an explainer figure.
 *
 * A figure is boxes on a grid and wires between them, shown step by step. The
 * engine (engine.js) lays the boxes out with CSS grid and routes every wire from
 * the measured boxes, so one description serves both reading directions and both
 * the wide and the narrow layout.
 */

export type Lang = 'en' | 'ar'

/** A string that reads the same in every language, or one string per language. */
export type Text = string | { en: string; ar: string }

/** [column, row, columns, rows] on the figure's grid, counted from 1. */
export type Cell = [number, number, number, number]

export type Tone = 'plain' | 'soft' | 'accent' | 'ink' | 'thread' | 'mute'

export type Kind = 'box' | 'pill' | 'doc' | 'db' | 'stack' | 'gate' | 'check' | 'win' | 'phone' | 'note' | 'bar' | 'dot'

/** A side of a box: top, bottom, start or end. Start and end follow the reading direction. */
export type Side = 't' | 'b' | 's' | 'e'

export interface FigNode {
  id: string
  kind?: Kind
  tone?: Tone
  /** A Lucide icon name. Some kinds bring their own (see KIND_ICON); `false` removes it. */
  icon?: string | false
  at: Cell
  /** Where the node sits in the narrow layout. `false` hides it there. */
  n?: Cell | false
  /** The first step the node is shown in (default 1), and the last (default: to the end). */
  s?: number
  u?: number
  label?: Text
  sub?: Text
  /** bar: how much of the cell the bar fills, 0 to 1. */
  f?: number
  /** dot: which side of the dot its label sits on, and the same for the narrow layout. */
  lp?: Side
  nlp?: Side
}

/** A region drawn behind the nodes it contains. */
export interface FigGroup {
  id: string
  tone?: 'frame' | 'soft'
  at: Cell
  n?: Cell
  s?: number
  u?: number
  label?: Text
  /** Corner of the label: any of `b` (bottom) and `e` (end). Default is top start. */
  lb?: string
}

export interface FigEdge {
  /** Lets another wire attach to this wire's label, as `~id`. */
  id?: string
  /** A node id, a group id, or `~edgeId`. */
  from: string
  to: string
  s?: number
  u?: number
  tone?: 'plain' | 'accent' | 'ink' | 'thread'
  /**
   * The route. `auto` picks one. `h` and `v` are straight when the two boxes
   * overlap on that axis. `hv` and `vh` turn once. `hz` and `vz` turn twice and
   * run centre to centre.
   */
  r?: 'auto' | 'h' | 'v' | 'hv' | 'vh' | 'hz' | 'vz'
  /** Force the side the wire leaves from, and the side it arrives at. */
  fs?: Side
  ts?: Side
  /** Offset along that side in pixels, at the start and at the end. */
  fo?: number
  eo?: number
  /** Shift the middle segment of a two-turn route, in pixels. */
  mid?: number
  /** How far a wire that leaves and arrives on the same side bows out, in pixels. */
  bow?: number
  /** Which ends carry an arrowhead. Default `end`. */
  ends?: 'end' | 'both' | 'none'
  kind?: 'dashed'
  /** `w: false` leaves the wire out of the wide layout, `n: false` out of the narrow one. */
  w?: false
  n?: false
  /** `false` drops the wire's label in the narrow layout. */
  nl?: false
  label?: Text
  /** Label offset [x, y] in pixels, and the segment it sits on. */
  lo?: [number, number]
  seg?: number
}

export interface FigStep {
  title: Text
  /** `{{nodeId|words}}` draws the words the way that node is drawn. */
  body: Text
  more?: Text
}

export interface Figure {
  size?: 'card' | 'mini' | 'scene'
  /** The caption. */
  title: Text
  /** What the finished figure shows, for people who cannot see it. */
  alt?: Text
  grid: { cols: number; rows: number }
  narrow?: { cols: number; rows: number }
  groups?: FigGroup[]
  nodes: FigNode[]
  edges?: FigEdge[]
  steps: FigStep[]
}
