import type { Figure } from './types'

/** What the engine hands back: the handful of things the page needs to tell it. */
export interface FigureEngine {
  figs: Record<string, Figure>
  /** Find the figures on the page and start watching them. Runs once on its own when the page is ready. */
  init(): void
  /** Draw every figure now, instead of each one as it nears the viewport. */
  all(): void
  /** Re-render every figure for the current <html lang dir>, now. Call it inside a language swap, before anything is measured. */
  sync(): void
  /** Route every wire again, after something changed the layout. */
  relayout(): void
  /** Show a figure at one step: by id, or by its <figure> element. */
  step(target: string | Element, n: number): void
  /** Stop every autoplay and show every figure complete. */
  finish(): void
  /** One entry per mounted figure. Read by scripts/check-figures.mjs. */
  instances: unknown[]
}

/**
 * Starts the engine on the current page.
 *
 * @param figs  every figure, by id
 * @param icons icon name to inline SVG markup, for the icons the figures use
 */
export function startFigures(figs: Record<string, Figure>, icons: Record<string, string>): FigureEngine
