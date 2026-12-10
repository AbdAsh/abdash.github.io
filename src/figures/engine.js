/**
 * The explainer-figure engine.
 *
 * Mounts every <figure class="xf" data-fig="id"> on the page. A figure is boxes
 * on a grid plus wires between them, and both appear step by step. The boxes
 * are laid out by CSS grid; every wire is routed here from the boxes as the
 * browser measured them. That is why one description of a figure mirrors for
 * right-to-left and reflows for a narrow container with no second drawing.
 *
 * It reads three things from <html> and reacts when they change: lang, dir and
 * data-motion. The page only has to change the attributes.
 *
 * A figure is drawn when it comes within a screen of the viewport. Until then
 * it is the frame the server rendered: the right size, with its caption.
 *
 * Deliberately plain, dependency-free JavaScript: it is the part of the site
 * that was tuned by measurement (scripts/check-figures.mjs checks every arrow
 * end against the middle of its box), and it is kept in the form it was tuned in.
 */
import * as F from './fmt'

/**
 * @param figs  every figure, by id (src/figures/index.ts)
 * @param icons icon name to inline SVG markup, for the icons the figures use
 */
export function startFigures(figs, icons) {
  var XF = { figs: figs }
  var XFI = icons || {}
  var KIND_ICON = F.KIND_ICON
  var de = document.documentElement,
    NS = 'http://www.w3.org/2000/svg'
  var inst = [],
    byEl = new WeakMap(),
    uid = 0

  function lang() {
    return de.lang === 'ar' ? 'ar' : 'en'
  }
  function reduced() {
    return de.getAttribute('data-motion') === 'reduced'
  }
  function el(tag, cls, html) {
    var e = document.createElement(tag)
    if (cls) e.className = cls
    if (html != null) e.innerHTML = html
    return e
  }
  function svg(tag, attrs) {
    var e = document.createElementNS(NS, tag)
    for (var k in attrs) e.setAttribute(k, attrs[k])
    return e
  }
  function glyph(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (XFI[name] || '') + '</svg>'
  }
  function iconOf(n) {
    if (n.icon === false) return ''
    var k = n.icon || KIND_ICON[n.kind || 'box'] || ''
    return k && XFI[k] ? k : ''
  }

  /* ---------- building ---------- */
  function place(e, n) {
    var a = n.at || [1, 1, 2, 2],
      b = n.n
    e.style.setProperty('--c', a[0])
    e.style.setProperty('--r', a[1])
    e.style.setProperty('--w', a[2])
    e.style.setProperty('--h', a[3])
    if (b === false) e.classList.add('n-hide')
    else if (b) {
      e.style.setProperty('--nc', b[0])
      e.style.setProperty('--nr', b[1])
      e.style.setProperty('--nw', b[2])
      e.style.setProperty('--nh', b[3])
    }
  }
  function nodeHtml(n, l, tones) {
    var ic = iconOf(n)
    var tx =
      (n.label != null ? '<span class="xf-l">' + F.fmt(n.label, l, tones) + '</span>' : '') +
      (n.sub != null ? '<span class="xf-m">' + F.fmt(n.sub, l, tones) + '</span>' : '')
    return (
      (n.kind === 'dot' ? '<span class="xf-dotc"></span>' : '') +
      (ic ? '<span class="xf-ic">' + glyph(ic) + '</span>' : '') +
      (tx ? '<span class="xf-tx">' + tx + '</span>' : '')
    )
  }
  /* a region grows outward on every side where one of its boxes reaches its edge, so nothing sticks to a border
     and the boxes themselves stay exactly on the grid (their centres line up with boxes outside the region) */
  function growth(g, boxes) {
    if (!g) return null
    var GROW = 9,
      m = { s: 0, e: 0, t: 0, b: 0 }
    boxes.forEach(function (b) {
      if (!b || b === g) return
      var inside = b[0] >= g[0] && b[0] + b[2] <= g[0] + g[2] && b[1] >= g[1] && b[1] + b[3] <= g[1] + g[3]
      if (!inside || (b[2] === g[2] && b[3] === g[3])) return
      if (b[0] === g[0]) m.s = GROW
      if (b[0] + b[2] === g[0] + g[2]) m.e = GROW
      if (b[1] === g[1]) m.t = GROW
      if (b[1] + b[3] === g[1] + g[3]) m.b = GROW
    })
    return m
  }
  /* regions that start or end on the same grid line grow by the same amount there, so stacked and side-by-side regions keep one edge */
  function level(rects, ms) {
    ;['s', 'e', 't', 'b'].forEach(function (k) {
      var line = function (r) {
          return k === 's' ? r[0] : k === 'e' ? r[0] + r[2] : k === 't' ? r[1] : r[1] + r[3]
        },
        max = {}
      rects.forEach(function (r, i) {
        if (r && ms[i]) max[line(r)] = Math.max(max[line(r)] || 0, ms[i][k])
      })
      rects.forEach(function (r, i) {
        if (r && ms[i]) ms[i][k] = max[line(r)]
      })
    })
    return ms
  }
  function grow(e, m, pre) {
    if (!m) return
    if (m.s) e.style.setProperty('--' + pre + 'gs', m.s + 'px')
    if (m.e) e.style.setProperty('--' + pre + 'ge', m.e + 'px')
    if (m.t) e.style.setProperty('--' + pre + 'gt', m.t + 'px')
    if (m.b) e.style.setProperty('--' + pre + 'gb', m.b + 'px')
  }
  function build(I) {
    var fig = I.fig,
      l = lang()
    I.root.classList.add('xf--' + I.size)
    /* the same frame the server rendered: the stage at its final size, the caption and the stepper */
    I.root.innerHTML = F.frameHtml(fig, { lang: l, no: I.no, step: I.step, mark: I.mark, glyph: glyph })
    var stage = I.root.querySelector('.xf-stage'),
      wires = stage.querySelector('.xf-wires'),
      bar = I.root.querySelector('.xf-bar'),
      live = I.root.querySelector('.xf-live')
    I.items = []
    I.nodes = {}
    var kids = (fig.nodes || []).concat(fig.groups || []),
      wideBoxes = kids.map(function (x) {
        return x.at
      }),
      narrowBoxes = kids.map(function (x) {
        return x.n || null
      })
    var regions = fig.groups || [],
      gw = level(
        regions.map(function (x) {
          return x.at
        }),
        regions.map(function (x) {
          return growth(x.at, wideBoxes)
        }),
      ),
      gn = level(
        regions.map(function (x) {
          return x.n || null
        }),
        regions.map(function (x) {
          return growth(x.n, narrowBoxes)
        }),
      )
    regions.forEach(function (n, gi) {
      var e = el('div', 'xf-g t-' + (n.tone || 'frame') + (n.lb ? ' lb-' + n.lb.split('').join(' lb-') : ''))
      place(e, n)
      grow(e, gw[gi], '')
      grow(e, gn[gi], 'n')
      e.innerHTML = n.label != null ? '<span class="xf-gl"></span>' : ''
      stage.appendChild(e)
      I.nodes[n.id] = e
      I.items.push({ e: e, d: n, type: 'g' })
    })
    ;(fig.nodes || []).forEach(function (n) {
      var k = n.kind || 'box',
        ic = iconOf(n)
      var e = el(
        'div',
        'xf-n k-' +
          k +
          ' t-' +
          (n.tone || 'plain') +
          (ic ? ' has-ic' : '') +
          (n.al ? ' al-' + n.al : '') +
          (n.lp ? ' lp-' + n.lp : '') +
          (n.nlp ? ' nlp-' + n.nlp : ''),
      )
      place(e, n)
      if (n.at && n.at[3] >= 4 && n.at[2] <= 4) e.classList.add('tall')
      if (n.n && n.n[3] >= 4 && n.n[2] <= 3) e.classList.add('ntall')
      if (n.f != null) e.style.setProperty('--xf-f', n.f)
      stage.appendChild(e)
      I.nodes[n.id] = e
      I.items.push({ e: e, d: n, type: 'n' })
    })
    I.wires = (fig.edges || []).map(function (d) {
      var gEl = svg('g', { class: 'xf-w t-' + (d.tone || 'plain') + (d.kind === 'dashed' ? ' k-dashed' : '') })
      var ln = svg('path', { class: 'ln' })
      if (d.kind !== 'dashed') ln.setAttribute('pathLength', '1')
      gEl.appendChild(ln)
      var hd = svg('path', { class: 'hd' })
      gEl.appendChild(hd)
      wires.appendChild(gEl)
      var lab = null
      if (d.label != null) {
        lab = el('span', 'xf-el')
        stage.appendChild(lab)
        I.items.push({ e: lab, d: d, type: 'el' })
      }
      var w = { e: gEl, ln: ln, hd: hd, lab: lab, d: d }
      I.items.push({ e: gEl, d: d, type: 'w' })
      return w
    })
    I.stage = stage
    I.svg = wires
    I.live = live
    I.prev = bar.querySelector('.xf-prev')
    I.next = bar.querySelector('.xf-next')
    I.replay = bar.querySelector('.xf-replay')
    I.count = bar.querySelector('.xf-count')
    I.dots = bar.querySelector('.xf-dots')
    I.ctl = bar.querySelector('.xf-ctl')
    I.num = bar.querySelector('.xf-num')
    I.capt = bar.querySelector('.xf-capt')
    I.rt = bar.querySelector('.xf-rt')
    I.prev.addEventListener('click', function () {
      stop(I)
      setStep(I, I.step - 1, true)
    })
    I.next.addEventListener('click', function () {
      stop(I)
      setStep(I, I.step + 1, true)
    })
    I.replay.addEventListener('click', function () {
      play(I, true)
    })
    texts(I)
  }

  /* ---------- text (re-run on language change) ---------- */
  function texts(I) {
    var fig = I.fig,
      l = lang(),
      u = F.UI[l],
      tones = I.tones
    I.items.forEach(function (it) {
      if (it.type === 'n') it.e.innerHTML = nodeHtml(it.d, l, tones)
      else if (it.type === 'g') {
        var gl = it.e.querySelector('.xf-gl')
        if (gl) gl.innerHTML = F.fmt(it.d.label, l, tones)
      } else if (it.type === 'el') it.e.innerHTML = F.fmt(it.d.label, l, tones)
    })
    I.stage.setAttribute('aria-label', F.plain(fig.alt || fig.title, l))
    I.num.innerHTML = F.numberHtml(I.no, l)
    I.capt.innerHTML = F.fmt(fig.title, l, tones)
    I.prev.setAttribute('aria-label', u.prev)
    I.next.setAttribute('aria-label', u.next)
    I.ctl.setAttribute('aria-label', u.steps)
    I.rt.textContent = u.replay
    I.lists.forEach(function (ol) {
      ol.innerHTML = F.stepsHtml(fig, l)
    })
    I.arts.forEach(function (a) {
      a.el.innerHTML = F.stepHtml(fig, a.n, l)
    })
    paint(I, false)
  }

  /* ---------- wires ---------- */
  function box(e) {
    var l = e.offsetLeft,
      t = e.offsetTop,
      w = e.offsetWidth,
      h = e.offsetHeight,
      d = e.firstElementChild
    if (d && d.className === 'xf-dotc') {
      l += d.offsetLeft
      t += d.offsetTop
      w = d.offsetWidth
      h = d.offsetHeight
    }
    return { l: l, t: t, r: l + w, b: t + h, cx: l + w / 2, cy: t + h / 2, w: w, h: h, g: e.classList.contains('xf-g') }
  }
  XF._box = box
  function sideOf(s, R) {
    return s === 't' ? 'T' : s === 'b' ? 'B' : s === 's' ? (R ? 'R' : 'L') : s === 'e' ? (R ? 'L' : 'R') : s
  }
  function pt(b, side, off) {
    if (side === 'L') return [b.l, b.cy + off]
    if (side === 'R') return [b.r, b.cy + off]
    if (side === 'T') return [b.cx + off, b.t]
    return [b.cx + off, b.b]
  }
  var OUT = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] }
  function routePts(A, B, d, R) {
    var mode = d.r || 'auto',
      fs = d.fs && sideOf(d.fs, R),
      ts = d.ts && sideOf(d.ts, R),
      sign = R ? -1 : 1
    var ox = Math.min(A.r, B.r) - Math.max(A.l, B.l),
      oy = Math.min(A.b, B.b) - Math.max(A.t, B.t),
      straight = null
    if (!fs || !ts) {
      if (mode === 'auto')
        mode = oy >= 12 ? 'h' : ox >= 12 ? 'v' : Math.abs(B.cx - A.cx) >= Math.abs(B.cy - A.cy) ? 'hv' : 'vh'
      var hx = B.cx >= A.cx ? 'R' : 'L',
        vy = B.cy >= A.cy ? 'B' : 'T',
        opp = { L: 'R', R: 'L', T: 'B', B: 'T' }
      if (mode === 'vz') {
        fs = fs || vy
        ts = ts || opp[vy]
      } else if (mode === 'hz') {
        fs = fs || hx
        ts = ts || opp[hx]
      } else if (mode === 'h') {
        fs = fs || hx
        ts = ts || opp[hx]
        if (oy >= 12) straight = 'h'
      } else if (mode === 'v') {
        fs = fs || vy
        ts = ts || opp[vy]
        if (ox >= 12) straight = 'v'
      } else if (mode === 'hv') {
        fs = fs || hx
        ts = ts || opp[vy]
      } else {
        fs = fs || vy
        ts = ts || opp[hx]
      }
    }
    var fo = d.fo || 0,
      to = d.eo || 0,
      fH = fs === 'L' || fs === 'R',
      tH = ts === 'L' || ts === 'R'
    var P = pt(A, fs, fH ? fo : fo * sign),
      Q = pt(B, ts, tH ? to : to * sign)
    /* a straight wire lands on the middle of the box it points at when it can; a region has no middle worth hitting, so the box wins */
    function mid(lo, hi, a, b) {
      lo += 6
      hi -= 6
      var okA = a >= lo && a <= hi,
        okB = b >= lo && b <= hi
      if (B.g && !A.g && okA) return a
      return okB ? b : okA ? a : (lo + hi) / 2
    }
    if (straight === 'h' && !d.fo && !d.eo) {
      var y = mid(Math.max(A.t, B.t), Math.min(A.b, B.b), A.cy, B.cy)
      P[1] = y
      Q[1] = y
    }
    if (straight === 'v' && !d.fo && !d.eo) {
      var x = mid(Math.max(A.l, B.l), Math.min(A.r, B.r), A.cx, B.cx)
      P[0] = x
      Q[0] = x
    }
    var gap = 4,
      o1 = OUT[fs],
      o2 = OUT[ts]
    P = [P[0] + o1[0] * gap, P[1] + o1[1] * gap]
    Q = [Q[0] + o2[0] * gap, Q[1] + o2[1] * gap]
    var pts = [P],
      bow = d.bow || 16
    if (fH && tH) {
      if (Math.abs(P[1] - Q[1]) > 1) {
        var mx =
          fs === ts
            ? fs === 'R'
              ? Math.max(P[0], Q[0]) + bow
              : Math.min(P[0], Q[0]) - bow
            : (P[0] + Q[0]) / 2 + (d.mid || 0) * sign
        pts.push([mx, P[1]], [mx, Q[1]])
      }
    } else if (!fH && !tH) {
      if (Math.abs(P[0] - Q[0]) > 1) {
        var my =
          fs === ts
            ? fs === 'B'
              ? Math.max(P[1], Q[1]) + bow
              : Math.min(P[1], Q[1]) - bow
            : (P[1] + Q[1]) / 2 + (d.mid || 0)
        pts.push([P[0], my], [Q[0], my])
      }
    } else if (fH) pts.push([Q[0], P[1]])
    else pts.push([P[0], Q[1]])
    pts.push(Q)
    return pts
  }
  function head(tip, from) {
    var dx = tip[0] - from[0],
      dy = tip[1] - from[1],
      len = Math.sqrt(dx * dx + dy * dy) || 1,
      ux = dx / len,
      uy = dy / len
    var bx = tip[0] - ux * 6,
      by = tip[1] - uy * 6,
      nx = -uy * 3,
      ny = ux * 3
    return (
      'M' +
      tip[0].toFixed(1) +
      ' ' +
      tip[1].toFixed(1) +
      'L' +
      (bx + nx).toFixed(1) +
      ' ' +
      (by + ny).toFixed(1) +
      'L' +
      (bx - nx).toFixed(1) +
      ' ' +
      (by - ny).toFixed(1) +
      'Z'
    )
  }
  function trim(a, b, by) {
    var dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.sqrt(dx * dx + dy * dy) || 1,
      k = Math.max(0, len - by) / len
    return [a[0] + dx * k, a[1] + dy * k]
  }
  function pathD(pts) {
    var s = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1)
    for (var i = 1; i < pts.length; i++) {
      var p = pts[i]
      if (i < pts.length - 1) {
        var a = pts[i - 1],
          c = pts[i + 1]
        var r = Math.min(10, Math.hypot(p[0] - a[0], p[1] - a[1]) / 2, Math.hypot(c[0] - p[0], c[1] - p[1]) / 2)
        var p1 = trim(a, p, r),
          p2 = trim(c, p, r)
        s +=
          'L' +
          p1[0].toFixed(1) +
          ' ' +
          p1[1].toFixed(1) +
          'Q' +
          p[0].toFixed(1) +
          ' ' +
          p[1].toFixed(1) +
          ' ' +
          p2[0].toFixed(1) +
          ' ' +
          p2[1].toFixed(1)
      } else s += 'L' + p[0].toFixed(1) + ' ' + p[1].toFixed(1)
    }
    return s
  }
  function fit(I) {
    I.items.forEach(function (it) {
      if (it.type !== 'n') return
      var e = it.e,
        tx = e.querySelector('.xf-tx')
      e.classList.remove('no-ic', 'sm')
      if (!tx || !e.clientWidth || /^(bar|note|dot)$/.test(it.d.kind || 'box')) return
      function over() {
        var l = tx.querySelector('.xf-l'),
          m = tx.querySelector('.xf-m'),
          ic = e.querySelector('.xf-ic')
        var col = getComputedStyle(e).flexDirection === 'column',
          icH = ic && col && !e.classList.contains('no-ic') ? ic.offsetHeight + 6 : 0
        return (
          (l && l.scrollWidth > l.clientWidth + 1) ||
          (m && m.scrollWidth > m.clientWidth + 1) ||
          tx.offsetHeight + icH > e.clientHeight - 4
        )
      }
      if (!over()) return
      if (e.classList.contains('has-ic') && (it.d.kind || 'box') !== 'check') {
        e.classList.add('no-ic')
        if (!over()) return
      }
      e.classList.add('sm')
    })
  }
  function layout(I) {
    var st = I.stage
    if (!st || !st.offsetWidth) return
    fit(I)
    var R = getComputedStyle(st).direction === 'rtl'
    var narrow = st.parentNode.clientWidth <= 430
    I.root.classList.toggle('is-narrow', narrow)
    var labelBox = function (ref) {
      /* "~id": the label of the wire with that id, as a box */
      for (var k = 0; k < I.wires.length; k++) {
        var x = I.wires[k]
        if (x.d.id === ref.slice(1) && x.lab && x.lab.style.display !== 'none' && x.lab.offsetWidth) {
          var cx = parseFloat(x.lab.style.left),
            cy = parseFloat(x.lab.style.top),
            hw = x.lab.offsetWidth / 2,
            hh = x.lab.offsetHeight / 2
          return { l: cx - hw, t: cy - hh, r: cx + hw, b: cy + hh, cx: cx, cy: cy, w: hw * 2, h: hh * 2 }
        }
      }
      return null
    }
    I.wires
      .slice()
      .sort(function (x, y) {
        return (
          (String(x.d.from + x.d.to).indexOf('~') > -1 ? 1 : 0) - (String(y.d.from + y.d.to).indexOf('~') > -1 ? 1 : 0)
        )
      })
      .forEach(function (w) {
        var fa = w.d.from.charAt(0) === '~',
          fb = w.d.to.charAt(0) === '~'
        var a = fa ? null : I.nodes[w.d.from],
          b = fb ? null : I.nodes[w.d.to]
        var A0 = fa ? labelBox(w.d.from) : null,
          B0 = fb ? labelBox(w.d.to) : null
        var skip = (narrow && w.d.n === false) || (!narrow && w.d.w === false)
        w.e.style.display = skip ? 'none' : ''
        w.pts = null
        if (skip || (!a && !A0) || (!b && !B0) || (a && !a.offsetWidth) || (b && !b.offsetWidth)) {
          w.ln.setAttribute('d', '')
          w.hd.setAttribute('d', '')
          if (w.lab) w.lab.style.display = 'none'
          return
        }
        var pts = routePts(A0 || box(a), B0 || box(b), w.d, R),
          n = pts.length,
          ends = w.d.ends || 'end',
          hd = ''
        w.pts = pts
        var line = pts.map(function (p) {
          return p.slice()
        })
        if (ends === 'end' || ends === 'both') {
          hd += head(pts[n - 1], pts[n - 2])
          line[n - 1] = trim(pts[n - 2], pts[n - 1], 5)
        }
        if (ends === 'both') {
          hd += head(pts[0], pts[1])
          line[0] = trim(pts[1], pts[0], 5)
        }
        w.ln.setAttribute('d', pathD(line))
        w.hd.setAttribute('d', hd)
        if (w.lab) {
          var best = 0,
            bl = -1
          for (var i = 0; i < n - 1; i++) {
            var len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
            if (len > bl) {
              bl = len
              best = i
            }
          }
          if (w.d.seg != null) best = Math.min(n - 2, w.d.seg)
          var lo = w.d.lo || [0, 0]
          w.lab.style.display = narrow && w.d.nl === false ? 'none' : ''
          w.lab.style.left = (pts[best][0] + pts[best + 1][0]) / 2 + lo[0] * (R ? -1 : 1) + 'px'
          w.lab.style.top = (pts[best][1] + pts[best + 1][1]) / 2 + lo[1] + 'px'
        }
      })
  }

  /* ---------- steps ---------- */
  function paint(I, announce) {
    var n = I.step,
      order = 0,
      total = I.total
    I.items.forEach(function (it) {
      var s = it.d.s == null ? 1 : it.d.s,
        u = it.d.u == null ? 99 : it.d.u,
        on = s <= n && n <= u
      it.e.classList.toggle('is-off', !on)
      var isNew = on && s === n && I.mark && s > 0
      if (it.type === 'n') {
        it.e.classList.toggle('is-new', !!isNew)
        it.e.style.setProperty('--xf-i', isNew ? Math.min(order++, 5) : 0)
      }
    })
    I.root.setAttribute('data-step', n)
    I.count.textContent = n + ' / ' + total
    I.dots.innerHTML = F.dotsHtml(n, total, I.mark)
    I.prev.disabled = n <= 1
    I.next.disabled = n >= total
    var cur = I.mark ? n : 0
    I.lists.forEach(function (ol) {
      for (var i = 0; i < ol.children.length; i++) {
        if (i + 1 === cur) ol.children[i].setAttribute('aria-current', 'step')
        else ol.children[i].removeAttribute('aria-current')
      }
    })
    I.arts.forEach(function (a) {
      a.el.classList.toggle('is-current', a.n === n)
    })
    if (announce && I.fig.steps && I.fig.steps[n - 1]) {
      var u = F.UI[lang()]
      I.live.textContent =
        u.step + ' ' + n + ' ' + u.of + ' ' + total + ': ' + F.plain(I.fig.steps[n - 1].title, lang())
    }
  }
  function setStep(I, n, announce) {
    n = Math.max(I.fixed != null || I.mode === 'pin' ? 1 : 0, Math.min(I.total, n))
    I.step = n
    I.mark = I.fixed == null && I.total > 1
    paint(I, announce)
  }
  function stop(I) {
    if (I.timer) {
      clearTimeout(I.timer)
      I.timer = 0
    }
  }
  function settle(I) {
    I.mark = false
    paint(I, false)
  }
  function jump(I, n) {
    I.root.classList.add('is-busy')
    I.step = n
    I.mark = false
    paint(I, false)
    void I.root.offsetWidth
    I.root.classList.remove('is-busy')
  }
  function play(I, fromUser) {
    stop(I)
    if (reduced()) {
      jump(I, I.total)
      return
    }
    jump(I, 0)
    I.played = true
    var gapMs = Math.min(1100, Math.max(650, 4400 / I.total)),
      n = 0
    ;(function tick() {
      n++
      setStep(I, n, false)
      if (n < I.total) I.timer = setTimeout(tick, gapMs)
      else
        I.timer = setTimeout(function () {
          I.timer = 0
          settle(I)
        }, gapMs + 300)
    })()
    if (fromUser) I.live.textContent = ''
  }

  /* ---------- mounting ---------- */
  function mount(root) {
    if (byEl.has(root)) return byEl.get(root)
    var id = root.getAttribute('data-fig'),
      fig = XF.figs[id]
    if (!fig) return null
    var I = {
      root: root,
      id: id,
      fig: fig,
      uid: ++uid,
      tones: F.tonesOf(fig),
      total: (fig.steps || []).length || 1,
      step: 0,
      mark: false,
      mode: root.getAttribute('data-mode') || 'play',
      fixed: root.hasAttribute('data-fixed') ? root.getAttribute('data-fixed') : null,
      size: root.getAttribute('data-size') || fig.size || 'card',
      lists: [],
      arts: [],
      played: false,
      timer: 0,
      no: 0,
    }
    byEl.set(root, I)
    inst.push(I)
    return I
  }
  var io = null /* plays a figure when it is properly on screen */,
    ro = null /* routes a figure's wires again when its stage changes size */,
    near = null /* draws a figure when it is about to come into view */

  /* the step a figure shows before anything has played: the same one the server printed in its frame */
  function startStep(I) {
    if (I.fixed != null) return I.fixed === 'all' ? I.total : Math.min(I.total, +I.fixed || I.total)
    return I.mode === 'pin' ? 1 : I.total
  }

  /**
   * Draws one figure: its boxes and wires, at its starting step.
   *
   * Figures are drawn as they approach the viewport, not all at once when the
   * page loads. Drawing means measuring, and measuring every figure in one go
   * kept a phone from answering a tap for a second or two. The server has
   * already rendered each frame at its final size, so nothing moves when a
   * figure is drawn into it.
   */
  function draw(I) {
    if (I.stage) return
    build(I)
    I.step = startStep(I)
    I.mark = I.mode === 'pin' && I.fixed == null && I.total > 1
    paint(I, false)
    layout(I)
    if (ro) ro.observe(I.stage)
    if (near) near.unobserve(I.root)
    if (I.fixed != null || I.mode === 'pin' || I.total < 2) return
    if (!io || reduced()) return
    var r = I.root.getBoundingClientRect(),
      vh = window.innerHeight || 800
    if (r.top > vh * 0.92 || r.bottom < 0) {
      jump(I, 0)
    } /* off screen: start empty, assemble on arrival */
    else I.played = true /* already on screen: stay complete */
    io.observe(I.root)
  }

  /* one figure per frame, so a fast scroll past many of them never becomes one long task */
  var queue = []
  function drain() {
    var I = queue.shift()
    if (I) draw(I)
    if (queue.length) requestAnimationFrame(drain)
  }

  XF.init = function () {
    var roots = Array.prototype.slice.call(document.querySelectorAll('figure.xf[data-fig]'))
    var order = [],
      seen = {}
    roots.forEach(function (r) {
      var I = mount(r)
      if (!I) return
      if (!seen[I.id]) {
        seen[I.id] = order.push(I.id)
      }
      I.no = seen[I.id]
    })
    /* step lists and pinned-scene articles belong to the first playable figure with that id */
    function owner(id) {
      for (var i = 0; i < inst.length; i++) if (inst[i].id === id && inst[i].fixed == null) return inst[i]
      return null
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-xf-steps]'), function (ol) {
      var I = owner(ol.getAttribute('data-xf-steps'))
      if (!I || I.lists.indexOf(ol) > -1) return
      I.lists.push(ol)
      ol.addEventListener('click', function (e) {
        var li = e.target.closest && e.target.closest('li[data-s]')
        if (!li || (e.target.closest && e.target.closest('a'))) return
        draw(I)
        stop(I)
        setStep(I, +li.getAttribute('data-s'), true)
      })
    })
    Array.prototype.forEach.call(document.querySelectorAll('[data-xf-step]'), function (a) {
      var p = a.getAttribute('data-xf-step').split(':'),
        I = owner(p[0])
      if (!I) return
      I.arts.push({ el: a.querySelector('.xf-steptext') || a, host: a, n: +p[1] })
    })
    if ('ResizeObserver' in window && !ro) {
      ro = new ResizeObserver(function (es) {
        es.forEach(function (e) {
          var I = byEl.get(e.target.closest('figure.xf'))
          if (I) layout(I)
        })
      })
    }
    if ('IntersectionObserver' in window && !io) {
      io = new IntersectionObserver(
        function (es) {
          es.forEach(function (e) {
            var I = byEl.get(e.target)
            if (!I) return
            if (e.isIntersecting && e.intersectionRatio >= 0.45 && !I.played) {
              I.played = true
              play(I, false)
            }
          })
        },
        { threshold: [0, 0.45, 0.8] },
      )
    }
    if ('IntersectionObserver' in window && !near) {
      near = new IntersectionObserver(
        function (es) {
          var idle = !queue.length
          es.forEach(function (e) {
            var I = byEl.get(e.target)
            if (I && e.isIntersecting && !I.stage && queue.indexOf(I) < 0) queue.push(I)
          })
          if (idle && queue.length) requestAnimationFrame(drain)
        },
        /* a full screen of notice, above and below */
        { rootMargin: '100% 0px 100% 0px', threshold: 0 },
      )
    }
    inst.forEach(function (I) {
      if (I.stage || I.waiting) return
      /* without the observer there is no "about to come into view": draw everything, as before */
      if (!near) return draw(I)
      I.waiting = true
      near.observe(I.root)
    })
    scenes()
  }

  /* pinned scenes: the article nearest the middle of the viewport sets the step of the pinned figure */
  var sceneIO = null
  function scenes() {
    if (sceneIO || !('IntersectionObserver' in window)) return
    var hosts = []
    inst.forEach(function (I) {
      if (I.mode === 'pin')
        I.arts.forEach(function (a) {
          hosts.push({ I: I, a: a })
        })
    })
    if (!hosts.length) return
    sceneIO = new IntersectionObserver(
      function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return
          for (var i = 0; i < hosts.length; i++)
            if (hosts[i].a.host === e.target) {
              var h = hosts[i]
              draw(h.I)
              if (h.I.step !== h.a.n) setStep(h.I, h.a.n, false)
            }
        })
      },
      { rootMargin: '-42% 0px -52% 0px', threshold: 0 },
    )
    hosts.forEach(function (h) {
      sceneIO.observe(h.a.host)
    })
  }

  /** Draw every figure now. For printing, and for the checks that measure them all. */
  XF.all = function () {
    queue.length = 0
    inst.forEach(draw)
  }
  XF.relayout = function () {
    inst.forEach(layout)
  }
  XF.step = function (target, n) {
    var I =
      typeof target === 'string'
        ? inst.filter(function (x) {
            return x.id === target && x.fixed == null
          })[0]
        : byEl.get(target)
    if (I) {
      draw(I)
      stop(I)
      setStep(I, n, false)
    }
  }
  XF.finish = function () {
    inst.forEach(function (I) {
      /* a figure not drawn yet has nothing to finish: with motion off it will be drawn complete */
      if (I.stage && I.fixed == null && I.mode !== 'pin') {
        stop(I)
        I.played = true
        jump(I, I.total)
      }
    })
  }
  XF.instances = inst

  /* language, direction and motion are read from <html>; the page only has to change the attributes */
  var shown = lang() + '|' + de.dir
  /* XF.sync(): re-render every figure for the current <html lang dir> right now (call it inside a language swap before measuring) */
  XF.sync = function () {
    var now = lang() + '|' + de.dir
    if (now === shown) return
    shown = now
    var l = lang()
    inst.forEach(function (I) {
      if (I.stage) {
        I.root.classList.add('is-busy')
        texts(I)
        layout(I)
        void I.root.offsetWidth
        I.root.classList.remove('is-busy')
      } else {
        /* not drawn yet: its frame and its written steps still change language with the page */
        I.root.innerHTML = F.frameHtml(I.fig, {
          lang: l,
          no: I.no,
          step: startStep(I),
          mark: I.mode === 'pin' && I.total > 1,
          glyph: glyph,
        })
        I.lists.forEach(function (ol) {
          ol.innerHTML = F.stepsHtml(I.fig, l)
        })
        I.arts.forEach(function (a) {
          a.el.innerHTML = F.stepHtml(I.fig, a.n, l)
        })
      }
    })
  }
  new MutationObserver(function (ms) {
    var textChange = false,
      motion = false
    ms.forEach(function (m) {
      if (m.attributeName === 'lang' || m.attributeName === 'dir') textChange = true
      if (m.attributeName === 'data-motion') motion = true
    })
    if (textChange) XF.sync()
    if (motion && reduced()) XF.finish()
  }).observe(de, { attributes: true, attributeFilter: ['lang', 'dir', 'data-motion'] })
  window.addEventListener('beforeprint', function () {
    XF.all()
    XF.finish()
  })
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(function () {
      XF.relayout()
    })
  window.addEventListener('load', function () {
    XF.relayout()
  })
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', XF.init)
  else XF.init()
  /* for scripts/check-figures.mjs, which measures the laid-out figures from outside */
  window.XF = XF
  return XF
}
