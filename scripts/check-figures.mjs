/**
 * Measures every explainer figure in the built page and fails on anything a
 * reader would see as sloppy drawing.
 *
 *   npm run build && npm run check:figures
 *
 * The figures are data plus a routing engine, so a change to either can leave
 * an arrow a few pixels off the middle of a box without any error. This reads
 * the laid-out figures back from the browser, at desktop and phone width and in
 * both languages, and reports:
 *
 *   - an arrow that does not meet a box at the middle of its side
 *   - a wire that runs through a box it does not belong to
 *   - two boxes that overlap, or a region that cuts through a box
 *   - a label wider or taller than its box, or set smaller to fit
 *   - a wire label sitting on a box, or longer than the wire it names
 *   - a labelled box under 36px tall, a box under 6px from its region's edge
 *   - a wire too short to read as a wire
 *
 * It needs a Chrome on the machine (see scripts/lib/serve.mjs).
 */
import { launch, serve } from './lib/serve.mjs'

/* Runs in the page. It reads the engine's own instances (window.XF), so it sees
   exactly the boxes and wire points the engine drew. */
function measure() {
  const out = []
  const hit = (p, q, r) => {
    // axis-aligned segment against a rectangle
    const x1 = Math.min(p[0], q[0]),
      x2 = Math.max(p[0], q[0]),
      y1 = Math.min(p[1], q[1]),
      y2 = Math.max(p[1], q[1])
    return x1 < r.r && x2 > r.l && y1 < r.b && y2 > r.t
  }
  for (const I of window.XF.instances) {
    if (!I.stage || !I.stage.offsetWidth) continue
    const tag = I.id + (I.fixed != null ? ' (still ' + I.fixed + ')' : '') + ': '
    const raw = (e) => {
      const l = e.offsetLeft,
        t = e.offsetTop
      return { l, t, r: l + e.offsetWidth, b: t + e.offsetHeight }
    }
    const nodes = I.items
      .filter((it) => it.type === 'n' && it.e.offsetWidth)
      .map((it) => ({ id: it.d.id, d: it.d, e: it.e, r: raw(it.e) }))
    const live = (a, b) => {
      const s1 = a.s == null ? 1 : a.s,
        u1 = a.u == null ? 99 : a.u,
        s2 = b.s == null ? 1 : b.s,
        u2 = b.u == null ? 99 : b.u
      return Math.max(s1, s2) <= Math.min(u1, u2)
    }
    const ends = []
    for (const w of I.wires) {
      if (!w.pts) continue
      const a = I.nodes[w.d.from],
        b = I.nodes[w.d.to],
        p = w.pts,
        n = p.length
      if (!a || !b) continue // a wire tied to another wire's label
      const A = window.XF._box(a),
        B = window.XF._box(b)
      const name = w.d.from + '>' + w.d.to
      const sH = Math.abs(p[1][1] - p[0][1]) < 0.5,
        eH = Math.abs(p[n - 1][1] - p[n - 2][1]) < 0.5
      const ds = sH ? p[0][1] - A.cy : p[0][0] - A.cx,
        de = eH ? p[n - 1][1] - B.cy : p[n - 1][0] - B.cx
      const sideOf = (P, Bx, horiz) =>
        horiz
          ? Math.abs(P[0] - Bx.l) < Math.abs(P[0] - Bx.r)
            ? 'L'
            : 'R'
          : Math.abs(P[1] - Bx.t) < Math.abs(P[1] - Bx.b)
            ? 'T'
            : 'B'
      const free = (e) =>
        e.classList.contains('xf-g') ||
        e.classList.contains('k-note') ||
        e.offsetWidth > I.stage.clientWidth * 0.6 ||
        e.offsetHeight > I.stage.clientHeight * 0.6
      if (!free(a))
        ends.push({ node: w.d.from, side: sideOf(p[0], A, sH), off: ds, name, s: w.d.s == null ? 1 : w.d.s })
      if (!free(b))
        ends.push({ node: w.d.to, side: sideOf(p[n - 1], B, eH), off: de, name, s: w.d.s == null ? 1 : w.d.s })
      let len = 0
      for (let i = 0; i < n - 1; i++) len += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1])
      if (len < 14 && (w.d.ends || 'end') !== 'none') out.push(tag + `short wire ${name} (${Math.round(len)}px)`)
      for (let i = 0; i < n - 1; i++)
        for (const nd of nodes) {
          if (nd.e === a || nd.e === b || !live(nd.d, w.d)) continue
          const r = { l: nd.r.l + 2, t: nd.r.t + 2, r: nd.r.r - 2, b: nd.r.b - 2 }
          if (hit(p[i], p[i + 1], r)) out.push(tag + `wire ${name} runs through ${nd.id}`)
        }
      if (w.lab && w.lab.offsetWidth && w.lab.style.display !== 'none') {
        const lw = w.lab.offsetWidth,
          lh = w.lab.offsetHeight,
          cx = parseFloat(w.lab.style.left),
          cy = parseFloat(w.lab.style.top)
        const lr = { l: cx - lw / 2, r: cx + lw / 2, t: cy - lh / 2, b: cy + lh / 2 }
        // a dot is drawn as a circle plus a caption: test what is drawn, not the layout box around both
        const drawn = (nd) => {
          if ((nd.d.kind || 'box') !== 'dot') return [nd.r]
          const c = window.XF._box(nd.e),
            rs = [{ l: c.l, t: c.t, r: c.r, b: c.b }]
          for (const ch of nd.e.children) {
            if (ch.className === 'xf-dotc' || !ch.offsetWidth) continue
            const l = nd.e.offsetLeft + ch.offsetLeft,
              t = nd.e.offsetTop + ch.offsetTop
            rs.push({ l, t, r: l + ch.offsetWidth, b: t + ch.offsetHeight })
          }
          return rs
        }
        for (const nd of nodes)
          if (
            live(nd.d, w.d) &&
            drawn(nd).some((r) => lr.l < r.r - 1 && lr.r > r.l + 1 && lr.t < r.b - 1 && lr.b > r.t + 1)
          )
            out.push(tag + `label of ${name} sits on ${nd.id}`)
        const along = sH ? lw : lh
        if (along > len - 14 && n === 2 && !w.d.lo)
          out.push(tag + `label of ${name} hides its wire (${Math.round(along)} of ${Math.round(len)}px)`)
      }
    }
    const bySide = {}
    for (const e of ends) (bySide[e.node + '|' + e.side] ||= []).push(e)
    for (const [k, list] of Object.entries(bySide)) {
      const mean = list.reduce((t, e) => t + e.off, 0) / list.length
      if (list.length === 1 ? Math.abs(mean) > 1.5 : Math.abs(mean) > 3)
        out.push(
          tag +
            `off-centre at ${k.replace('|', ' side ')}: ${list.map((e) => e.name + ' ' + Math.round(e.off)).join(', ')}`,
        )
    }
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const x = nodes[i],
          y = nodes[j]
        if (!live(x.d, y.d)) continue
        const ox = Math.min(x.r.r, y.r.r) - Math.max(x.r.l, y.r.l),
          oy = Math.min(x.r.b, y.r.b) - Math.max(x.r.t, y.r.t)
        if (ox > 2 && oy > 2) out.push(tag + `boxes overlap: ${x.id} and ${y.id}`)
      }
    for (const nd of nodes) {
      const l = nd.e.querySelector('.xf-l'),
        m = nd.e.querySelector('.xf-m'),
        tx = nd.e.querySelector('.xf-tx')
      if ((l && l.scrollWidth > l.clientWidth + 1) || (m && m.scrollWidth > m.clientWidth + 1))
        out.push(tag + `label wider than ${nd.id}`)
      if (tx && tx.offsetHeight > nd.e.clientHeight + 1 && !['bar', 'note', 'dot'].includes(nd.d.kind || 'box'))
        out.push(tag + `label taller than ${nd.id}`)
      if (tx && nd.e.offsetHeight < 36 && !['bar', 'note', 'dot'].includes(nd.d.kind || 'box'))
        out.push(tag + `thin labelled box ${nd.id} (${nd.e.offsetHeight}px)`)
      for (const it of I.items) {
        if (it.type !== 'g' || !it.e.offsetWidth) continue
        const g = raw(it.e),
          r = nd.r
        const inside = r.l >= g.l - 1 && r.r <= g.r + 1 && r.t >= g.t - 1 && r.b <= g.b + 1,
          apart = r.r <= g.l || r.l >= g.r || r.b <= g.t || r.t >= g.b
        if (!inside && !apart && live(nd.d, it.d)) out.push(tag + `region ${it.d.id} cuts through ${nd.id}`)
        if (inside && Math.min(r.l - g.l, g.r - r.r, g.b - r.b) < 6)
          out.push(
            tag + `${nd.id} is ${Math.round(Math.min(r.l - g.l, g.r - r.r, g.b - r.b))}px from the edge of ${it.d.id}`,
          )
      }
      if (nd.e.classList.contains('sm')) out.push(tag + `shrunk type in ${nd.id}`)
    }
  }
  return out
}

/* With motion off, the pinned figure of chapter 02 gives way to four stills, so
   the first four views never see it. The last two turn motion on and measure
   that one figure, complete. */
const VIEWS = [
  { label: 'desktop, English', path: '/', width: 1280 },
  { label: 'desktop, Arabic', path: '/ar/', width: 1280 },
  { label: 'phone, English', path: '/', width: 390 },
  { label: 'phone, Arabic', path: '/ar/', width: 390 },
  { label: 'pinned scene, English', path: '/', width: 1280, pinned: true },
  { label: 'pinned scene, Arabic', path: '/ar/', width: 1280, pinned: true },
]

const { origin, close } = await serve()
const browser = await launch()
let total = 0

for (const view of VIEWS) {
  const context = await browser.newContext({
    viewport: { width: view.width, height: 900 },
    isMobile: view.width < 500,
    hasTouch: view.width < 500,
    // Motion off: every figure is complete on arrival, which is the state to measure.
    reducedMotion: view.pinned ? 'no-preference' : 'reduce',
  })
  const page = await context.newPage()
  await page.goto(origin + view.path, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(600)

  // The page draws each figure as it nears the viewport. Here they are all wanted at once.
  await page.evaluate(() => window.XF.all())
  if (view.pinned) {
    await page.evaluate(() => {
      const pinned = window.XF.instances.find((I) => I.mode === 'pin')
      window.XF.step(pinned.root, pinned.total)
    })
  }
  await page.evaluate(() => window.XF.relayout())
  await page.waitForTimeout(200)

  const figures = await page.evaluate(
    (pinned) =>
      window.XF.instances.filter((I) => I.stage && I.stage.offsetWidth && (!pinned || I.mode === 'pin')).length,
    !!view.pinned,
  )
  const all = await page.evaluate(measure)
  const findings = view.pinned ? all.filter((f) => f.startsWith('how:')) : all
  total += findings.length
  console.log(`${findings.length ? '✗' : '✓'} ${view.label}: ${figures} figures, ${findings.length} findings`)
  for (const f of findings) console.log('    ' + f)
  await context.close()
}

await browser.close()
await close()

if (total) {
  console.error(`\n${total} findings. Fix the figure in src/figures/data, or the routing in src/figures/engine.js.`)
  process.exit(1)
}
console.log('\nEvery arrow meets its box at the middle, in both layouts and both languages.')
