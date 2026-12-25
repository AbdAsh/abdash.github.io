/**
 * Drives the built site in a real browser and checks that it behaves.
 *
 *   npm run build && npm run check:site
 *
 * These are the promises the page makes that no unit test can see: it loads
 * clean in both languages, the work pages hold no contact details, the language
 * switch mirrors it in place and keeps the reader's position, the theme and
 * motion choices survive a reload, old ?tab= links land on their chapter, the
 * page reads with scripts off, and the voice agent answers a question in
 * writing whatever the microphone does, asks a spoken question once, and does
 * not answer its own voice (against a stubbed network and a stand-in
 * microphone: the real function only answers requests from https://abdash.net,
 * and a headless browser has no microphone to grant or refuse).
 *
 * It needs a Chrome on the machine (see scripts/lib/serve.mjs).
 */
import { launch, serve } from './lib/serve.mjs'

const { origin, close } = await serve()

/** The clients' websites, in page order. Those with an address per language open in the one being read. */
const WEBSITES = {
  en: ['https://marka.qa/en/', 'https://macb.global/', 'https://desilla.com.tr/', 'https://ruya.group/', 'https://coursefox.net/'],
  ar: ['https://marka.qa/', 'https://macb.global/ar', 'https://desilla.com.tr/', 'https://ruya.group/', 'https://coursefox.net/'],
}
const browser = await launch()

const DESKTOP = { viewport: { width: 1280, height: 900 } }
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

/** A page that records everything that goes wrong while it is open. */
async function open(path, options = {}) {
  const context = await browser.newContext({ ...DESKTOP, ...options })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (e) => problems.push(`script error: ${String(e).slice(0, 160)}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text().slice(0, 160)}`))
  page.on('requestfailed', (r) => problems.push(`failed request: ${r.url()}`))
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()}: ${r.url()}`))
  await page.goto(origin + path, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  return { context, page, problems }
}

/** Click where the element is, without Playwright first scrolling the page to it. */
async function press(page, selector) {
  const box = await page.locator(selector).first().boundingBox()
  assert(box, `nothing to press at ${selector}`)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

const top = (page, selector) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, selector)

const checks = {
  async 'both languages load clean, at desktop and phone width'() {
    for (const [path, lang, dir] of [
      ['/', 'en', 'ltr'],
      ['/ar/', 'ar', 'rtl'],
      ['/work/', 'en', 'ltr'],
      ['/ar/work/', 'ar', 'rtl'],
    ]) {
      for (const device of [DESKTOP, PHONE]) {
        const { context, page, problems } = await open(path, device)
        const where = `${path} at ${device.viewport.width}px`
        const state = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          h1: document.querySelectorAll('h1').length,
          landmarks: ['header', 'main', 'footer'].filter((t) => document.querySelector(t)).length,
          unnamed: [...document.querySelectorAll('a, button')].filter(
            (e) =>
              e.offsetWidth && !(e.textContent.trim() || e.getAttribute('aria-label') || e.querySelector('img[alt]')),
          ).length,
        }))
        assert(problems.length === 0, `${where}: ${problems.join('; ')}`)
        assert(state.lang === lang && state.dir === dir, `${where}: <html> is ${state.lang} ${state.dir}`)
        assert(state.overflow <= 0, `${where}: the page scrolls sideways by ${state.overflow}px`)
        assert(state.h1 === 1, `${where}: ${state.h1} h1 elements`)
        assert(state.landmarks === 3, `${where}: a header, main or footer is missing`)
        assert(state.unnamed === 0, `${where}: ${state.unnamed} links or buttons have no name`)
        await context.close()
      }
    }
  },

  async 'each language is in the HTML the server sends'() {
    const en = await (await fetch(origin + '/')).text()
    const ar = await (await fetch(origin + '/ar/')).text()
    assert(/<html lang="en" dir="ltr"/.test(en), '/ is not served as English, left to right')
    assert(/<html lang="ar" dir="rtl"/.test(ar), '/ar/ is not served as Arabic, right to left')
    assert(en.includes('hreflang="ar"') && ar.includes('hreflang="en"'), 'a page does not name its other language')
    assert(/<h1[^>]*>[^<]*[\u0600-\u06FF]/.test(ar), 'the Arabic page does not have its name in Arabic in the HTML')
    const sitemap = await (await fetch(origin + '/sitemap.xml')).text()
    assert(sitemap.includes('/ar/</loc>'), 'the sitemap does not list the Arabic page')
  },

  async 'the work pages hold no contact details, and link only to themselves, the labs and the clients’ websites'() {
    const DETAILS = [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, /mailto:/i, /linkedin/i, /github\.com/i]
    for (const path of ['/work/', '/ar/work/']) {
      const response = await fetch(origin + path)
      assert(response.ok, `${path} answers ${response.status}`)
      const { context, page, problems } = await open(path)
      // The page itself, and every script, style and data file it loaded.
      const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name))
      const files = loaded.filter((url) => url.startsWith(origin) && !/\.(woff2?|png|webp|svg|ico)$/.test(url))
      for (const url of [origin + path, ...files]) {
        const text = await (await fetch(url)).text()
        for (const detail of DETAILS) assert(!detail.test(text), `${url} contains ${text.match(detail)?.[0]}`)
      }
      const state = await page.evaluate(() => ({
        links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
        dead: [...document.querySelectorAll('a[href^="#"]')]
          .map((a) => a.getAttribute('href'))
          .filter((href) => !document.getElementById(href.slice(1))),
        agent: document.querySelectorAll('.as, astro-island, [data-assistant]').length,
        indexed: !document.querySelector('meta[name="robots"][content~="noindex"]'),
        // Chapters are numbered without a gap, and the page says how many figures it has.
        numbers: [...document.querySelectorAll('main > section[id]')].map((s) => s.dataset.n),
        kickers: [...document.querySelectorAll('.kicker > bdi')].map((n) => n.textContent),
        figures: new Set([...document.querySelectorAll('[data-fig]')].map((f) => f.dataset.fig)).size,
        said: Number(document.querySelector('[data-i18n^="next."]').textContent.match(/\d+/)[0]),
      }))
      const away = state.links.filter(
        (href) =>
          !href.startsWith('#') &&
          !href.startsWith('https://labs.abdash.net/') &&
          !/^(\/ar)?\/work\/$/.test(href) &&
          !Object.values(WEBSITES).flat().includes(href),
      )
      assert(away.length === 0, `${path} links to ${away.join(', ')}`)
      assert(state.dead.length === 0, `${path} has links to chapters it does not have: ${state.dead.join(', ')}`)
      assert(state.agent === 0, `${path} has the voice agent, which gives out the email address`)
      assert(!state.indexed, `${path} can be indexed`)
      const expected = state.numbers.map((_, i) => String(i + 1).padStart(2, '0'))
      assert(String(state.numbers) === String(expected), `${path} numbers its chapters ${state.numbers}`)
      assert(String(state.kickers) === String(expected.slice(1)), `${path} prints the chapter numbers ${state.kickers}`)
      assert(state.said === state.figures, `${path} says it has ${state.said} figures and has ${state.figures}`)

      // Switching language must not lead to the full page.
      const there = path === '/work/' ? ['ar', '/ar/work/'] : ['en', '/work/']
      await press(page, `.lang a[data-lang="${there[0]}"]`)
      await page.waitForTimeout(500)
      const after = await page.evaluate(() => ({
        path: location.pathname,
        switches: [...document.querySelectorAll('a[data-switch]')].map((a) => a.getAttribute('href')),
        dead: [...document.querySelectorAll('a[href^="#"]')].filter((a) => !document.getElementById(a.hash.slice(1))).length,
      }))
      assert(after.dead === 0, `${path}: after a switch, ${after.dead} links lead to chapters it does not have`)
      assert(after.path === there[1], `${path}: the switch leads to ${after.path}`)
      assert(after.switches.every((href) => href === path), `${path}: after a switch, the way back is ${after.switches}`)
      assert(problems.length === 0, `${path}: ${problems.join('; ')}`)
      await context.close()
    }
    const sitemap = await (await fetch(origin + '/sitemap.xml')).text()
    assert(!sitemap.includes('/work/'), 'the sitemap lists the work page')
  },

  async 'every page shows the client work before the labs, pictured and linked in the language being read'() {
    const shown = (page) =>
      page.evaluate(async () => {
        const cards = [...document.querySelectorAll('#clients .feat')]
        for (const img of document.querySelectorAll('#clients .shot img')) {
          img.scrollIntoView()
          for (let i = 0; i < 40 && !(img.complete && img.naturalWidth); i++) await new Promise((r) => setTimeout(r, 100))
        }
        const numbers = (id) => [...document.querySelectorAll(`#${id} .cat bdi`)].map((n) => n.textContent)
        const chapters = [...document.querySelectorAll('main > section[id]')]
        return {
          chapters: chapters.map((s) => s.id),
          chapterNumbers: chapters.map((s) => Number(s.dataset.n)),
          links: cards.map((c) => [...new Set([...c.querySelectorAll('a')].map((a) => a.getAttribute('href')))]),
          pictures: cards.map((c) => c.querySelector('.shot img')).map((i) => i?.naturalWidth > 0 && i.getAttribute('src')),
          unfinished: cards.filter((c) => c.querySelector('.cat [data-i18n="site.dev"]')).map((c) => c.id),
          clients: numbers('clients'),
          projects: numbers('projects'),
          picturesElsewhere: document.querySelectorAll('.shot').length - document.querySelectorAll('#clients .shot').length,
        }
      })
    const five = ['01 / 05', '02 / 05', '03 / 05', '04 / 05', '05 / 05']
    const expect = (state, lang, where) => {
      const work = where.includes('/work/')
      const chapters = ['top', 'how', 'experience', 'clients', 'labs', 'projects', !work && 'interview', 'skills', !work && 'contact'].filter(Boolean)
      assert(String(state.chapters) === String(chapters), `${where} has the chapters ${state.chapters}`)
      assert(state.chapterNumbers.every((n, i) => n === i + 1), `${where} numbers its chapters ${state.chapterNumbers}`)
      assert(String(state.links) === String(WEBSITES[lang]), `${where} links to ${state.links}`)
      // CourseFox is only in English.
      const pictures = ['marka', 'elitelodge', 'desilla', 'ruya'].map((id) => `/work/${id}-${lang}.webp`).concat('/work/coursefox-en.webp')
      assert(String(state.pictures) === String(pictures), `${where} shows ${state.pictures}`)
      assert(String(state.unfinished) === 'p-ruya,p-coursefox', `${where} marks as in development: ${state.unfinished}`)
      assert(String(state.clients) === String(five), `${where} numbers its client projects ${state.clients}`)
      assert(String(state.projects) === String(five), `${where} numbers its own projects ${state.projects}`)
      assert(state.picturesElsewhere === 0, `${where} shows ${state.picturesElsewhere} website pictures outside the client work`)
    }
    await Promise.all(
      [['/', 'en', 'ar'], ['/ar/', 'ar', 'en'], ['/work/', 'en', 'ar'], ['/ar/work/', 'ar', 'en']].map(async ([path, lang, other]) => {
        const { context, page, problems } = await open(path)
        expect(await shown(page), lang, path)
        await press(page, `.lang a[data-lang="${other}"]`)
        await page.waitForTimeout(500)
        expect(await shown(page), other, `${path} after a switch`)
        assert(problems.length === 0, `${path}: ${problems.join('; ')}`)
        await context.close()
      }),
    )
  },

  async 'the chapter links fit in the header at every width that shows them'() {
    await Promise.all(
      ['/', '/ar/'].map(async (path) => {
        const { context, page } = await open(path)
        for (let width = 1080; width <= 1400; width += 20) {
          await page.setViewportSize({ width, height: 900 })
          const room = await page.evaluate(() => {
            const links = [...document.querySelectorAll('.nav a')].filter((a) => a.offsetWidth)
            if (links.length === 0) return null // the menu button is there instead
            if (links.some((a) => [...a.children].some((part) => part.getClientRects().length > 1))) return -1
            const boxes = links.map((a) => a.getBoundingClientRect())
            const [before, after] = ['.brand', '.ctl'].map((s) => document.querySelector(s).getBoundingClientRect()).sort((a, b) => a.left - b.left)
            const between = Math.min(Math.min(...boxes.map((b) => b.left)) - before.right, after.left - Math.max(...boxes.map((b) => b.right)))
            // When they don't fit, the gaps stay and the ends stick out into the page's margins.
            const bar = document.querySelector('.bar__in')
            const [edge, style] = [bar.getBoundingClientRect(), getComputedStyle(bar)]
            const out = Math.max(edge.left + parseFloat(style.paddingLeft) - before.left, after.right - edge.right + parseFloat(style.paddingRight))
            return Math.floor(out > 1 ? -out : between)
          })
          assert(room !== null || width < 1200, `${path} at ${width}px hides the chapter links behind the menu button`)
          assert(room === null || room >= 4, `${path} at ${width}px has ${room}px to spare beside the chapter links`)
        }
        await context.close()
      }),
    )
  },

  async 'all 19 figures are drawn, numbered as the server numbered them'() {
    const html = await (await fetch(origin + '/')).text()
    const printed = {}
    for (const m of html.matchAll(
      /<figure[^>]*data-fig="([a-z-]+)"[^>]*>.*?class="xf-num">Fig\. <bdi dir="ltr">(\d+)<\/bdi>/gs,
    )) {
      printed[m[1]] = Number(m[2])
    }
    const { context, page } = await open('/', { reducedMotion: 'reduce' })
    // The page draws each figure as it nears the viewport; ask for all of them.
    await page.evaluate(() => window.XF.all())
    const drawn = await page.evaluate(() =>
      window.XF.instances.map((I) => ({
        id: I.id,
        no: I.no,
        visible: !!I.stage.offsetWidth,
        wires: I.wires.length,
        routed: I.wires.filter((w) => w.ln.getAttribute('d')).length,
      })),
    )
    const ids = new Set(drawn.map((d) => d.id))
    assert(drawn.length === 23, `${drawn.length} figures mounted, expected 23 (19 and four stills)`)
    assert(ids.size === 19, `${ids.size} distinct figures, expected 19`)
    for (const d of drawn) {
      assert(printed[d.id] === d.no, `${d.id} is Fig. ${printed[d.id]} in the HTML and Fig. ${d.no} in the browser`)
      if (d.visible) assert(d.routed > 0, `${d.id} has no wires drawn`)
    }
    await context.close()
  },

  async 'no figure changes height when the script starts'() {
    // The server renders each figure's frame so that links to a chapter land
    // where they point. Block the page script and the frames must already be
    // the size they will have once it has run.
    const context = await browser.newContext(DESKTOP)
    const page = await context.newPage()
    await page.route('**/_astro/*.js', (route) => route.abort())
    await page.goto(origin + '/', { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    const heights = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('figure.xf')].map((f) => [f.dataset.fig, f.getBoundingClientRect().height]),
      )
    const before = await heights()
    await context.close()

    const live = await open('/')
    await live.page.evaluate(() => window.XF.all())
    const after = await live.page.evaluate(() =>
      [...document.querySelectorAll('figure.xf')].map((f) => [f.dataset.fig, f.getBoundingClientRect().height]),
    )
    assert(before.length === after.length, 'the number of figures changed')
    before.forEach(([id, h], i) => {
      assert(
        Math.abs(h - after[i][1]) < 1,
        `${id}: ${Math.round(h)}px before the script, ${Math.round(after[i][1])}px after`,
      )
    })
    await live.context.close()
  },

  async 'the language switch mirrors the page in place and keeps the reading position'() {
    const { context, page, problems } = await open('/', { reducedMotion: 'reduce' })
    await page.evaluate(() =>
      document.querySelector('#x-cyb-senior').scrollIntoView({ block: 'center', behavior: 'instant' }),
    )
    await page.waitForTimeout(300)
    // The page keeps the block under the reader's eyes (42% down the screen) where it is.
    // Mark that same block here, so this measures the promise the page actually makes.
    await page.evaluate(() => {
      const KEEP = 'figure.xf, ol.xf-steps, .xf-steptext, .step, .xp, .feat, .lab, .pj, .sk__row, .agent, .prose, .head'
      const y = Math.round(innerHeight * 0.42)
      for (const x of [0.5, 0.27, 0.73]) {
        const hit = document.elementFromPoint(Math.round(innerWidth * x), y)?.closest(KEEP)
        if (hit) return hit.setAttribute('data-being-read', '')
      }
    })
    const anchor = '[data-being-read]'
    const before = await top(page, anchor)

    await press(page, '.lang a[data-lang="ar"]')
    await page.waitForTimeout(500)
    const ar = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      path: location.pathname,
      title: document.title,
      caption: document.querySelector('#x-cyb-senior .xf-capt').textContent,
      current: document.querySelector('.lang a[aria-current]').dataset.lang,
      announced: document.querySelector('#live').textContent,
    }))
    assert(ar.lang === 'ar' && ar.dir === 'rtl', `after the switch <html> is ${ar.lang} ${ar.dir}`)
    assert(ar.path === '/ar/', `after the switch the address is ${ar.path}`)
    assert(/[\u0600-\u06FF]/.test(ar.title), 'the title did not change language')
    assert(/[\u0600-\u06FF]/.test(ar.caption), 'the figures did not change language')
    // A figure far down the page has not been drawn yet. Its frame and its written steps change all the same.
    const far = await page.evaluate(() => ({
      drawn: document.querySelectorAll('#p-restaurant .xf-n').length,
      caption: document.querySelector('#p-restaurant .xf-capt').textContent,
      steps: document.querySelector('#p-restaurant ol.xf-steps').textContent,
    }))
    assert(far.drawn === 0, 'the far figure was expected to be undrawn at this point')
    assert(
      /[\u0600-\u06FF]/.test(far.caption) && /[\u0600-\u06FF]/.test(far.steps),
      'a figure not drawn yet kept the old language',
    )
    assert(ar.current === 'ar', 'the switch does not mark Arabic as current')
    assert(ar.announced.length > 0, 'the change was not announced')
    const moved = Math.abs((await top(page, anchor)) - before)
    assert(moved < 2, `the block being read moved ${Math.round(moved)}px`)

    await press(page, '.lang a[data-lang="en"]')
    await page.waitForTimeout(500)
    assert((await page.evaluate(() => location.pathname)) === '/', 'switching back did not restore the address')
    assert(problems.length === 0, problems.join('; '))
    await context.close()
  },

  async 'the theme and motion choices survive a reload'() {
    const { context, page } = await open('/')
    assert(
      (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light',
      'the page does not start light',
    )
    await press(page, '#theme')
    // The theme changes inside a short cross-fade (a view transition), and a page takes no clicks
    // during one. How long it lasts depends on how busy the page is (a fixed 600 ms was not always
    // enough), so the motion switch is pressed until it says it is off. A press the cross-fade
    // swallowed changed nothing, so pressing again cannot switch it back.
    for (let tries = 0; tries < 6; tries++) {
      await press(page, '#motion')
      const off = await page
        .waitForFunction(() => document.querySelector('#motion').getAttribute('aria-checked') === 'false', null, { timeout: 500 })
        .then(() => true, () => false)
      if (off) break
    }
    await page.waitForTimeout(200)
    await page.reload({ waitUntil: 'load' })
    const state = await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      motion: document.documentElement.dataset.motion,
      pressed: document.querySelector('#theme').getAttribute('aria-pressed'),
      checked: document.querySelector('#motion').getAttribute('aria-checked'),
    }))
    assert(state.theme === 'dark' && state.pressed === 'true', 'the dark theme was not remembered')
    assert(state.motion === 'reduced' && state.checked === 'false', 'motion off was not remembered')
    await context.close()
  },

  async 'the dark theme is never taken from the system'() {
    const { context, page } = await open('/', { colorScheme: 'dark' })
    assert(
      (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light',
      'a dark system produced a dark page',
    )
    await context.close()
  },

  async 'a link to a place on the page lands on it, even when the fonts arrive late'() {
    // Before the fonts arrive the text is wider and the page is taller, most of all on a phone.
    const visit = async (path, target) => {
      const context = await browser.newContext(PHONE)
      const page = await context.newPage()
      await page.route(/\.woff2$/, async (route) => {
        await new Promise((done) => setTimeout(done, 700))
        await route.continue()
      })
      await page.goto(origin + path + target, { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(1000)
      const bar = await page.evaluate(() => document.querySelector('#bar').offsetHeight)
      const y = (await top(page, target)) - bar
      assert(y > -6 && y < 30, `${path}${target} lands ${Math.round(y)}px from the header`)
      await context.close()
    }
    await Promise.all([
      visit('/', '#labs'),
      visit('/', '#p-library'),
      visit('/work/', '#p-desilla'),
      visit('/work/', '#p-coursefox'),
      visit('/ar/work/', '#p-ruya'),
    ])
  },

  async 'links glide to their chapter, unless the visitor asked for less motion'() {
    for (const [reducedMotion, expected] of [
      ['no-preference', 'smooth'],
      ['reduce', 'auto'],
    ]) {
      const { context, page } = await open('/', { reducedMotion })
      const way = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)
      assert(way === expected, `with ${reducedMotion}, links scroll as "${way}", expected "${expected}"`)
      await context.close()
    }
  },

  async 'old ?tab= links land on their chapter'() {
    for (const [from, to, chapter] of [
      ['/?tab=ai', '/#labs', '#labs'],
      ['/?tab=experience', '/#experience', '#experience'],
      ['/?tab=projects&ref=x', '/?ref=x#projects', '#projects'],
      ['/?tab=about', '/', null],
      ['/?tab=nonsense', '/', null],
      ['/ar/?tab=ai', '/ar/#labs', '#labs'],
    ]) {
      const { context, page, problems } = await open(from)
      const url = await page.evaluate(() => location.pathname + location.search + location.hash)
      assert(url === to, `${from} became ${url}, expected ${to}`)
      if (chapter) {
        const bar = await page.evaluate(() => document.querySelector('#bar').offsetHeight)
        const y = await top(page, chapter)
        assert(Math.abs(y - bar) < 6, `${from}: ${chapter} is at ${Math.round(y)}px, the header ends at ${bar}px`)
      } else {
        assert((await page.evaluate(() => scrollY)) === 0, `${from} did not stay at the top`)
      }
      assert(problems.length === 0, `${from}: ${problems.join('; ')}`)
      await context.close()
    }
  },

  async 'the page reads with scripts off'() {
    for (const path of ['/', '/ar/']) {
      const context = await browser.newContext({ ...DESKTOP, javaScriptEnabled: false })
      const page = await context.newPage()
      await page.goto(origin + path, { waitUntil: 'load' })
      const state = await page.evaluate(() => {
        const shown = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).opacity !== '0'
        return {
          h1: shown(document.querySelector('h1')),
          lists: [...document.querySelectorAll('ol.xf-steps')].filter((ol) => shown(ol) && ol.children.length >= 2)
            .length,
          scene: [...document.querySelectorAll('.xf-steptext')].filter((d) => shown(d) && d.textContent.trim()).length,
          frames: [...document.querySelectorAll('.xf-frame')].filter(shown).length,
          hidden: [...document.querySelectorAll('[data-r]')].filter((e) => !shown(e)).length,
          mail: shown(document.querySelector('.mail a[href^="mailto:"]')),
          dead: ['#chap', '#theme', '#motion'].filter((s) => shown(document.querySelector(s))),
          switchTo: document.querySelector('.lang a:not([aria-current])').getAttribute('href'),
        }
      })
      assert(state.h1, `${path}: the name is not visible`)
      assert(state.lists === 18, `${path}: ${state.lists} of 18 step lists are readable`)
      assert(state.scene === 4, `${path}: ${state.scene} of the 4 steps of "How I work" are readable`)
      assert(state.frames === 0, `${path}: ${state.frames} empty figure frames are showing`)
      assert(state.hidden === 0, `${path}: ${state.hidden} blocks are waiting for a script to reveal them`)
      assert(state.mail, `${path}: the email link is not visible`)
      assert(state.dead.length === 0, `${path}: controls that need scripts are showing: ${state.dead.join(', ')}`)
      assert(state.switchTo === (path === '/' ? '/ar/' : '/'), `${path}: the language link goes to ${state.switchTo}`)
      await context.close()
    }
  },

  async 'a figure plays on arrival, steps by its buttons, and follows the scroll when pinned'() {
    const { context, page, problems } = await open('/')
    const figure = '#p-evoting figure.xf'
    const step = (selector) => page.evaluate((s) => Number(document.querySelector(s).dataset.step), selector)
    const total = await page.evaluate(
      (s) => window.XF.instances.find((I) => I.root === document.querySelector(s)).total,
      figure,
    )
    const waiting = await page.evaluate((s) => {
      const f = document.querySelector(s)
      return { boxes: f.querySelectorAll('.xf-n').length, height: f.getBoundingClientRect().height }
    }, figure)
    assert(waiting.boxes === 0, 'a figure far below the fold was drawn before it was needed')
    assert(waiting.height > 200, 'a figure that is not drawn yet does not hold its place')
    await page.evaluate(
      (s) => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }),
      figure,
    )
    await page.waitForTimeout(5200)
    assert((await step(figure)) === total, 'the figure did not play to its last step on arrival')

    await page.locator(`${figure} .xf-prev`).click()
    assert((await step(figure)) === total - 1, 'the previous button did not step back')
    await page.locator('#p-evoting ol.xf-steps li').first().click()
    assert((await step(figure)) === 1, 'clicking a written step did not show it')
    await page.locator(`${figure} .xf-replay`).click()
    await page.waitForTimeout(4800)
    assert((await step(figure)) === total, 'replay did not play to the end')

    const pinned = '.scene__fig figure.xf'
    const seen = []
    for (const n of [1, 2, 3, 4]) {
      await page.evaluate(
        (k) =>
          document.querySelector(`[data-xf-step="how:${k}"]`).scrollIntoView({ block: 'center', behavior: 'instant' }),
        n,
      )
      await page.waitForTimeout(500)
      seen.push(await step(pinned))
    }
    assert(seen.join() === '1,2,3,4', `the pinned figure showed steps ${seen.join()} for steps 1,2,3,4`)
    assert(problems.length === 0, problems.join('; '))
    await context.close()
  },

  async 'the chapter menu opens, closes and moves on a phone'() {
    const { context, page } = await open('/', PHONE)
    await page.locator('#chap').tap()
    assert(await page.locator('.nav a[href="#labs"]').isVisible(), 'the menu did not open')
    await page.keyboard.press('Escape')
    assert(!(await page.locator('.nav a[href="#labs"]').isVisible()), 'Escape did not close the menu')
    await page.locator('#chap').tap()
    await page.locator('.nav a[href="#labs"]').tap()
    await page.waitForTimeout(1600)
    assert(!(await page.locator('.nav a[href="#labs"]').isVisible()), 'choosing a chapter did not close the menu')
    assert(
      Math.abs((await top(page, '#labs')) - (await page.evaluate(() => document.querySelector('#bar').offsetHeight))) <
        8,
      'the page did not move to Labs',
    )
    assert((await page.locator('#here-n').innerText()) === '05/09', 'the bar does not show chapter 05')
    await context.close()
  },

  async 'the copy button copies the address'() {
    const { context, page } = await open('/', { permissions: ['clipboard-read', 'clipboard-write'] })
    await page.evaluate(() => document.querySelector('#copy').scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.locator('#copy').click()
    await page.waitForTimeout(300)
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    assert(/^[^@\s]+@[^@\s]+$/.test(copied), `the clipboard holds "${copied}"`)
    assert((await page.locator('#live').innerText()).length > 0, 'copying was not announced')
    await context.close()
  },

  async 'the voice agent answers a typed question, and says so when it is rate limited'() {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }
    const answer = 'He is a Senior AI Fullstack Engineer at Apex Health.'
    for (const status of [200, 429]) {
      const context = await browser.newContext(DESKTOP)
      const page = await context.newPage()
      const sent = []
      await page.route('**/concierge-turn', (route) => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
        sent.push(JSON.parse(route.request().postData()))
        if (status !== 200) return route.fulfill({ status, headers: cors, body: '' })
        const frames = answer
          .match(/\S+\s*/g)
          .map((token) => `data: ${JSON.stringify(token)}\n\n`)
          .join('')
        return route.fulfill({
          status: 200,
          headers: { ...cors, 'content-type': 'text/event-stream' },
          body: frames + 'data: [DONE]\n\n',
        })
      })
      await page.goto(origin + '/#interview', { waitUntil: 'load' })
      await openAssistant(page)
      await page.locator('.cg-input').fill('What does he do?')
      await page.locator('.cg-form button[type="submit"]').click()
      if (status === 200) {
        await page.waitForFunction(
          (text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text),
          answer,
        )
        assert(
          sent[0].question === 'What does he do?' && Array.isArray(sent[0].history),
          'the request is not { question, history }',
        )
        await page.locator('.cg-close').click()
        assert((await page.locator('.cg-msg').count()) === 0, 'closing did not end the conversation')
      } else {
        await page.waitForSelector('.cg-alert')
        assert(
          /email him directly/i.test(await page.locator('.cg-alert').innerText()),
          'the rate limit message is missing',
        )
      }
      await context.close()
    }
  },

  async 'a prepared question is answered in writing and never touches the microphone'() {
    const { context, page, sent } = await agentPage()
    await page.locator('.cg-chip').first().click()
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    const state = await page.evaluate(() => ({
      asked: window.__media.asked,
      listening: window.__listening(),
      status: document.querySelector('.cg-state').textContent.trim(),
      questions: [...document.querySelectorAll('.cg-msg-user')].length,
    }))
    assert(state.asked === 0 && state.listening === 0, 'choosing a question opened the microphone')
    assert(state.status === 'Typed', `the panel is on "${state.status}", not the typed screen`)
    assert(sent.length === 1 && state.questions === 1, `the question was sent ${sent.length} times and shown ${state.questions} times`)
    await context.close()
  },

  async 'a refused microphone moves the conversation to typing before anything listens, and the form there works'() {
    const { context, page, sent, tickets } = await agentPage({ mic: 'deny' })
    await page.locator('.cg-start').click()
    await agentState(page, 'Typed')
    assert(/microphone/i.test(await page.locator('.cg-alert').first().innerText()), 'nothing says the microphone was refused')
    assert(tickets.listen === 0, 'a listening session was asked for without a microphone')
    assert(sent.length === 0, 'a refused microphone sent a question nobody asked')
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button[type="submit"]').click()
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    assert((await page.locator('.cg-alert').count()) === 0, 'the notice about the microphone is still up after the next question')
    await context.close()
  },

  async 'with no microphone, listening switched off, or sessions that keep failing, voice ends in typing instead of retrying for ever'() {
    for (const [mic, listen, notice] of [
      ['none', 'on', /no microphone/i],
      ['allow', 'off', /not responding/i],
      ['allow', 'limit', /limit/i],
      ['allow', 'flaky', /could not reach/i],
    ]) {
      const { context, page, tickets } = await agentPage({ mic, listen })
      await page.locator('.cg-start').click()
      await agentState(page, 'Typed')
      const said = await page.locator('.cg-alert').first().innerText()
      assert(notice.test(said), `${mic}/${listen}: the notice says "${said}"`)
      const asked = tickets.listen
      await page.waitForTimeout(1500)
      assert(tickets.listen === asked && asked <= 4, `${mic}/${listen}: ${asked} listening sessions were asked for, then ${tickets.listen - asked} more`)
      await page.locator('.cg-input').fill('What does he do?')
      await page.locator('.cg-form button[type="submit"]').click()
      await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
      await context.close()
    }
  },

  async 'the agent listens through ElevenLabs, on the cleaned microphone, and answers what it hears'() {
    const { context, page, sent } = await agentPage()
    await startTalking(page)
    const url = new URL(await page.evaluate(() => window.__socket.url))
    assert(url.host === 'api.elevenlabs.io', `the socket went to ${url.host}`)
    assert(url.searchParams.get('token') === 'sutkn_check', 'the socket was not opened with the ticket')
    assert(url.searchParams.get('audio_format') === 'pcm_16000', `the audio is ${url.searchParams.get('audio_format')}`)
    assert(/ElevenLabs/.test(await page.locator('.cg-credit').innerText()), 'the panel does not credit ElevenLabs')
    // The microphone's audio is on its way, a tenth of a second at a time.
    await page.waitForFunction(() => window.__socket.chunks >= 3)
    await page.evaluate(() => {
      window.__hear('what does he do')
      window.__hear('What does he do?', true)
    })
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    assert(sent.length === 1 && sent[0].question === 'What does he do?', `asked ${JSON.stringify(sent.map((b) => b.question))}`)
    assert((await page.locator('.cg-alert').count()) === 0, 'a notice is up')
    assert((await page.evaluate(() => window.__listening())) === 1, 'listening was started more than once')
    await context.close()
  },

  async 'a spoken question heard in pieces is asked whole, and once'() {
    const { context, page, sent } = await agentPage()
    await startTalking(page)
    // As ElevenLabs reports a question: partials about a second apart, then the commit.
    await page.evaluate(() => window.__hear('what does he do'))
    await page.waitForTimeout(900)
    await page.evaluate(() => window.__hear('what does he do at his current job'))
    await page.waitForTimeout(600)
    await page.evaluate(() => window.__hear('What does he do at his current job?', true))
    await page.waitForFunction(() => document.querySelectorAll('.cg-msg-user').length === 1)
    await page.waitForTimeout(1500)
    const shown = await page.locator('.cg-msg-user').count()
    assert(sent.length === 1, `one spoken question made ${sent.length} requests`)
    assert(sent[0].question === 'What does he do at his current job?', `the question sent was "${sent[0].question}"`)
    assert(shown === 1, `the transcript shows the visitor ${shown} times`)
    await context.close()
  },

  async 'the agent does not interrupt or answer its own voice'() {
    const { context, page, sent } = await agentPage()
    await startTalking(page)
    await page.evaluate(() => window.__hear('What does he do?', true))
    await agentState(page, 'Speaking')
    // The microphone hears the speakers: the service reports the agent's own sentence back.
    await page.evaluate((answer) => {
      const own = answer.toLowerCase().replace(/[.,]/g, '')
      window.__hear(own.slice(0, 22))
      window.__hear(answer, true)
    }, ANSWER)
    await page.waitForTimeout(1500)
    const state = await page.evaluate(() => ({
      status: document.querySelector('.cg-state').textContent.trim(),
      visitor: document.querySelectorAll('.cg-msg-user').length,
    }))
    assert(state.status === 'Speaking', `hearing itself, the agent went to "${state.status}"`)
    assert(sent.length === 1 && state.visitor === 1, `its own voice made ${sent.length} requests and ${state.visitor} visitor turns`)
    await context.close()
  },

  async 'saying "stop" ends the answer, asks nothing, and the agent goes on listening'() {
    const { context, page, sent } = await agentPage()
    await startTalking(page)
    assert((await page.getByRole('button', { name: 'Stop', exact: true }).count()) === 0, 'there is still a Stop button')
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button[type="submit"]').click()
    await agentState(page, 'Speaking')

    await page.evaluate(() => window.__hear('Stop.', true))
    await agentState(page, 'Listening')
    await page.waitForTimeout(1500)
    const state = await page.evaluate(() => ({
      answers: [...document.querySelectorAll('.cg-msg-assistant')].map((m) => m.textContent),
      visitor: document.querySelectorAll('.cg-msg-user').length,
      listening: window.__listening(),
      status: document.querySelector('.cg-state').textContent.trim(),
    }))
    assert(state.answers.length === 1 && state.answers[0].includes(ANSWER), 'the answer that was stopped is not in the transcript')
    assert(state.status === 'Listening', `after "stop" the agent is on "${state.status}"`)
    assert(sent.length === 1 && state.visitor === 1, `"stop" was sent as a question (${sent.length} requests, ${state.visitor} visitor turns)`)
    assert(state.listening === 1, `stopping the answer started listening again (${state.listening} sessions)`)
    await context.close()
  },

  async 'a question the visitor stopped is not asked again when listening then stops for good'() {
    const { context, page, sent } = await agentPage({ delay: 1500 })
    await startTalking(page)
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button[type="submit"]').click()
    await agentState(page, 'Thinking')
    await page.evaluate(() => window.__hear('Stop.', true))
    await agentState(page, 'Listening')

    await page.evaluate(() => window.__socket.say({ message_type: 'auth_error', error: 'The token was not accepted.' }))
    await agentState(page, 'Typed')
    await page.waitForTimeout(2500)
    const asked = await page.locator('.cg-msg-user').count()
    assert(sent.length === 1 && asked === 1, `the stopped question was sent ${sent.length} times and shows ${asked} times`)
    await context.close()
  },

  async 'voice is offered in any browser that can listen, Safari included, and typing where it cannot'() {
    {
      const { context, page } = await agentPage({ vendor: 'Apple Computer, Inc.' })
      // Safari can listen this way: the panel offers the microphone.
      await page.waitForSelector('.cg-start')
      await context.close()
    }
    {
      const { context, page, sent } = await agentPage({ noVoice: true })
      await page.waitForSelector('.cg-chip')
      assert((await page.locator('.cg-start, .cg-mic').count()) === 0, 'a browser that cannot listen is offered the microphone')
      assert((await page.locator('.cg-credit').count()) === 0, 'a typed-only panel credits a voice it does not use')
      await page.locator('.cg-chip').first().click()
      await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
      assert(sent.length === 1, `${sent.length} requests for one question`)
      await page.locator('.cg-close').click()
      await page.evaluate(() => document.querySelector('.call').scrollIntoView({ block: 'center', behavior: 'instant' }))
      assert(!(await page.locator('[data-assistant="voice"]').isVisible()), 'the card offers talking where the page cannot listen')
      await context.close()
    }
  },

  async 'a question typed over a spoken answer keeps that answer, on screen and in what the model is sent'() {
    const { context, page, sent } = await agentPage()
    await startTalking(page)
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button[type="submit"]').click()
    // The stand-in voice never finishes a sentence, so the answer is still being spoken.
    await agentState(page, 'Speaking')
    await page.locator('.cg-input').fill('And before that?')
    await page.locator('.cg-form button[type="submit"]').click()
    await page.waitForFunction(() => document.querySelectorAll('.cg-msg-assistant').length === 2)
    await agentState(page, 'Speaking')

    const shown = await page.evaluate(() =>
      [...document.querySelectorAll('.cg-msg')].map((m) => (m.classList.contains('cg-msg-user') ? 'visitor' : 'agent')),
    )
    assert(shown.join(' ') === 'visitor agent visitor agent', `the transcript reads: ${shown.join(', ')}`)
    assert(sent.length === 2, `${sent.length} requests for two questions`)
    const history = sent[1].history.map((turn) => `${turn.role}: ${turn.content}`)
    assert(
      history.length === 2 && history[0] === 'user: What does he do?' && history[1] === `assistant: ${ANSWER}`,
      `the second question was sent with this history: ${JSON.stringify(history)}`,
    )
    await context.close()
  },

  async 'an answer still arriving when the visitor switches to voice is kept'() {
    const { context, page } = await agentPage({ stallAfter: 4 })
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button[type="submit"]').click()
    await page.waitForFunction(() => document.querySelector('.cg-msg-assistant')?.textContent.includes('He is a Senior'))
    await page.locator('.cg-mic').click()
    await page.waitForFunction(() => window.__listening() === 1)
    const kept = await page.evaluate(() => ({
      answers: [...document.querySelectorAll('.cg-msg-assistant')].map((m) => m.textContent),
      dropped: window.__net.aborted,
    }))
    assert(kept.answers.length === 1 && kept.answers[0].includes('He is a Senior'), `on the voice screen the answers are: ${JSON.stringify(kept.answers)}`)
    assert(kept.dropped === true, 'the request nobody is reading was not dropped')
    await context.close()
  },

  async 'a question in flight when listening stops for good is still answered, once'() {
    const { context, page, sent } = await agentPage({ delay: 700 })
    await startTalking(page)
    await page.locator('.cg-chip').first().click()
    await page.waitForFunction(() => document.querySelector('.cg-msg-user') !== null)
    await page.evaluate(() => window.__socket.say({ message_type: 'auth_error', error: 'The token was not accepted.' }))
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    const shown = await page.evaluate(() => ({
      status: document.querySelector('.cg-state').textContent.trim(),
      questions: document.querySelectorAll('.cg-msg-user').length,
      answers: document.querySelectorAll('.cg-msg-assistant').length,
    }))
    assert(shown.status === 'Typed', `the panel is on "${shown.status}", not the typed screen`)
    assert(shown.questions === 1 && shown.answers === 1, `${shown.questions} questions and ${shown.answers} answers are shown for one question`)
    assert(sent.every((body) => body.question === sent[0].question), 'a different question was sent')
    await context.close()
  },

  async 'the agent waits in the corner of every page, and the Interview card opens it'() {
    for (const [path, side] of [
      ['/', 'right'],
      ['/ar/', 'left'],
    ]) {
      const { context, page, problems } = await open(path)
      await page.waitForSelector('.as[data-ready]')
      const box = await page.locator('.as-launch').boundingBox()
      const width = page.viewportSize().width
      const inCorner = side === 'right' ? box.x + box.width > width - 60 : box.x < 60
      assert(inCorner, `${path}: the launcher is at x=${Math.round(box.x)}, not in the bottom ${side} corner`)
      assert(!(await page.locator('.as-panel').isVisible()), `${path}: the panel is open before anyone asked`)

      await page.evaluate(() => document.querySelector('.call').scrollIntoView({ block: 'center', behavior: 'instant' }))
      await page.locator('[data-assistant="text"]').click()
      await page.waitForSelector('.as[data-open] .as-panel', { state: 'visible' })
      await page.waitForFunction(() => document.activeElement?.classList.contains('cg-input'))
      if (path === '/ar/') {
        const note = await page.locator('.cg-lang').innerText()
        assert(/بالإنجليزية/.test(note), `${path}: the panel does not say the agent answers in English: "${note}"`)
      }
      await page.keyboard.press('Escape')
      await page.waitForSelector('.as-panel', { state: 'hidden' })
      assert(
        await page.evaluate(() => document.activeElement?.classList.contains('as-launch')),
        `${path}: closing did not hand focus back to the launcher`,
      )
      assert(problems.length === 0, `${path}: ${problems.join('; ')}`)
      await context.close()
    }
  },

  async 'answers are spoken in the natural voice, with the words on screen as they are said'() {
    const { context, page, sent } = await agentPage({ voiceAuto: false })
    await startTalking(page)
    await page.evaluate(() => window.__hear('What does he do?', true))
    await page.waitForFunction(() => window.__voice?.url)
    const url = new URL(await page.evaluate(() => window.__voice.url))
    assert(url.host === 'api.elevenlabs.io', `the voice connected to ${url.host}`)
    assert(url.pathname === '/v1/text-to-speech/voice-check/stream-input', `the voice connected to ${url.pathname}`)
    assert(url.searchParams.get('single_use_token') === 'sutkn_voice', 'the voice was not opened with its ticket')

    await page.evaluate(() => window.__voice.open())
    await page.waitForFunction((answer) => window.__voice.texts.join('').includes(answer), ANSWER)
    // ElevenLabs speaks the answer: three seconds of it, its characters timed across them.
    await page.evaluate((message) => window.__voice.say(message), voiceAudio(ANSWER + ' ', 3))
    await agentState(page, 'Speaking')
    await page.waitForTimeout(1200)
    const midway = await page.evaluate(() => document.querySelector('.cg-caret p')?.textContent ?? '')
    assert(
      midway.length > 5 && midway.length < ANSWER.length && ANSWER.startsWith(midway),
      `a second into the answer the screen shows "${midway}"`,
    )
    await page.evaluate(() => {
      window.__voice.say({ isFinal: true })
      window.__voice.close()
    })
    await agentState(page, 'Listening')
    const answers = await page.evaluate(() => [...document.querySelectorAll('.cg-msg-assistant')].map((m) => m.textContent))
    assert(answers.length === 1 && answers[0].includes(ANSWER), `the transcript holds ${JSON.stringify(answers)}`)
    assert(sent.length === 1, `${sent.length} requests for one question`)
    await context.close()
  },

  async 'where the voice is spent for the day, answers are shown in writing and the panel says why'() {
    const { context, page, sent } = await agentPage({ speak: 'limit' })
    await startTalking(page)
    await page.evaluate(() => window.__hear('What does he do?', true))
    await page.waitForFunction((text) => [...document.querySelectorAll('.cg-msg-assistant')].some((m) => m.textContent.includes(text)), ANSWER)
    await agentState(page, 'Listening')
    const quiet = await page.locator('.cg-quiet').innerText()
    assert(/limit for today/.test(quiet), `the panel says: "${quiet}"`)
    assert((await page.evaluate(() => window.__voice ?? null)) === null, 'a voice connection was opened without a ticket')
    assert(sent.length === 1, `${sent.length} requests for one question`)
    await context.close()
  },

  async 'the microphone button turns voice on and off, minimize keeps the conversation and close ends it'() {
    const { context, page } = await agentPage()
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button[type="submit"]').click()
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.cg-actions button')].map((b) => b.textContent.trim()))
    assert(buttons.length === 0, `the footer still has buttons: ${buttons.join(', ')}`)

    const mic = page.locator('.cg-mic')
    assert((await mic.getAttribute('aria-pressed')) === 'false', 'the microphone button says it is on before it was pressed')
    await mic.click()
    await agentState(page, 'Listening')
    assert((await mic.getAttribute('aria-pressed')) === 'true', 'the microphone button does not say it is on')
    await mic.click()
    await agentState(page, 'Typed')
    assert((await page.locator('.cg-msg').count()) === 2, 'turning the microphone off lost the conversation')

    await page.locator('.cg-min').click()
    await page.waitForSelector('.as-panel', { state: 'hidden' })
    await page.locator('.as-launch').click()
    await page.waitForSelector('.as[data-open] .as-panel', { state: 'visible' })
    assert((await page.locator('.cg-msg').count()) === 2, 'minimizing lost the conversation')

    await page.locator('.cg-close').click()
    await page.waitForSelector('.as-panel', { state: 'hidden' })
    await page.locator('.as-launch').click()
    await page.waitForSelector('.as[data-open] .as-panel', { state: 'visible' })
    assert((await page.locator('.cg-msg').count()) === 0, 'closing did not end the conversation')
    assert((await agentStatus(page)) === 'Ready', 'after closing, the panel did not start afresh')
    await context.close()
  },

  async 'a typed answer finished while it is being typed out carries on, and is not typed out again'() {
    const { context, page } = await agentPage({ mic: 'allow', trickle: true })
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button[type="submit"]').click()
    const lengths = []
    for (let i = 0; i < 120; i++) {
      lengths.push(await page.evaluate(() => {
        const p = [...document.querySelectorAll('.cg-msg-assistant p')].at(-1)
        return p && !p.classList.contains('cg-dots') ? p.textContent.length : 0
      }))
      if (lengths.at(-1) === ANSWER.length) break
      await page.waitForTimeout(25)
    }
    const shrank = lengths.findIndex((n, i) => i > 0 && n < lengths[i - 1])
    assert(shrank === -1, `the answer went from ${lengths[shrank - 1]} to ${lengths[shrank]} characters on screen`)
    assert(lengths.at(-1) === ANSWER.length, `the answer ended at ${lengths.at(-1)} of ${ANSWER.length} characters`)
    await context.close()
  },

  async 'a typed answer is typed out at reading pace, not dropped in whole'() {
    const { context, page } = await agentPage({ mic: 'allow' })
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button[type="submit"]').click()
    await page.waitForFunction(() => (document.querySelector('.cg-msg-assistant p')?.textContent ?? '').length > 0)
    const first = await page.evaluate(() => document.querySelector('.cg-msg-assistant p').textContent)
    assert(first.length < ANSWER.length && ANSWER.startsWith(first), `the answer appeared as "${first}"`)
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    await context.close()
  },
}

const ANSWER = 'He is a Senior AI Fullstack Engineer at Apex Health.'

const agentStatus = (page) => page.evaluate(() => document.querySelector('.cg-state').textContent.trim())

/** Waits for the agent to be in a state, and says where it was if it never gets there. */
async function agentState(page, wanted) {
  const reached = await page
    .waitForFunction((state) => document.querySelector('.cg-state').textContent.trim() === state, wanted, { timeout: 15_000 })
    .then(() => true, () => false)
  if (reached) return
  const now = await page.evaluate(() => ({
    state: document.querySelector('.cg-state')?.textContent.trim(),
    alert: document.querySelector('.cg-alert')?.textContent ?? null,
    turns: document.querySelectorAll('.cg-msg').length,
    listening: window.__listening?.(),
  }))
  throw new Error(`the agent never reached "${wanted}": ${JSON.stringify(now)}`)
}

/**
 * The agent's panel with the network, the microphone and the voices all stood in for.
 *
 * `mic` is what the browser's microphone prompt does: 'allow', 'deny' (refused,
 * as a blocked permission is) or 'none' (no microphone). A headless browser has
 * no microphone; the one allowed here hears silence.
 *
 * `listen` is ElevenLabs' realtime transcription: 'on' hands out a ticket and the
 * socket opens at once; 'off' and 'limit' are the ticket function saying it is
 * not set up or out of allowance; 'flaky' hands out tickets whose sockets fail
 * the moment they open. `window.__hear(text, final)` speaks for the service: a
 * partial transcript, or a committed one. `window.__listening()` counts the
 * listening sessions opened, and `window.__media.asked` the microphone prompts.
 *
 * `speak` is ElevenLabs' voice: 'on' hands out tickets (its socket is
 * `window.__voice`), 'off' and 'limit' say it is not set up or spent for the
 * day. With `voiceAuto`, the default, the stand-in service answers each
 * sentence with `voiceSeconds` of audio (20), so an answer stays "being spoken"
 * for as long as a check needs; without it a check speaks for the service with
 * `window.__voice.say`. `vendor` is who the browser says made it.
 *
 * `noVoice` takes away the audio worklet, as an old browser lacks one: no voice.
 * `stallAfter` sends the answer a word at a time and stops after that many
 * words; `trickle` sends it a word every 40 ms and then completes it.
 */
async function agentPage({
  mic = 'allow',
  listen = 'on',
  delay = 0,
  stallAfter = null,
  vendor = null,
  speak = 'on',
  voiceAuto = true,
  voiceSeconds = 20,
  trickle = false,
  noVoice = false,
} = {}) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }
  const context = await browser.newContext(DESKTOP)
  const page = await context.newPage()
  const sent = []
  const tickets = { listen: 0 }
  await page.addInitScript(
    ({ mic, listen, answer, stallAfter, vendor, voiceAuto, voiceSeconds, trickle, noVoice }) => {
    if (vendor) Object.defineProperty(Navigator.prototype, 'vendor', { get: () => vendor })
    if (noVoice) window.AudioWorkletNode = undefined

    const media = { asked: 0 }
    window.__media = media
    navigator.mediaDevices.getUserMedia = async () => {
      media.asked++
      if (mic === 'deny') throw new DOMException('Permission denied', 'NotAllowedError')
      if (mic === 'none') throw new DOMException('Requested device not found', 'NotFoundError')
      return new AudioContext().createMediaStreamDestination().stream
    }

    window.__sockets = []
    window.WebSocket = class {
      constructor(url) {
        this.url = url
        this.chunks = 0
        this.texts = []
        window.__sockets.push(this)
        if (url.includes('/stream-input')) {
          window.__voice = this
          // The voice takes the connection at once, and says each sentence it is sent.
          if (voiceAuto) setTimeout(() => this.onopen?.(), 10)
          return
        }
        window.__socket = this
        // The service takes the session at once; on a flaky network it is lost as soon as it opens.
        setTimeout(() => {
          if (listen === 'flaky') {
            this.onerror?.()
            this.onclose?.()
            return
          }
          this.onopen?.()
          this.say({ message_type: 'session_started', session_id: 'check', config: {} })
        }, 10)
      }
      send(data) {
        const message = JSON.parse(data)
        if (message.message_type === 'input_audio_chunk') this.chunks++
        if (typeof message.text === 'string') this.texts.push(message.text)
        if (!voiceAuto || !this.url.includes('/stream-input') || typeof message.text !== 'string') return
        const text = message.text
        if (text.trim()) {
          // Silence for the sentence, its characters timed across it. Zero bytes are 'A's in base64.
          const chars = [...text]
          const step = (voiceSeconds * 1000) / chars.length
          const audio = 'A'.repeat(((voiceSeconds * 24000 * 2) / 3) * 4)
          setTimeout(() => this.say({
            audio,
            alignment: { chars, charStartTimesMs: chars.map((_, i) => Math.round(i * step)), charDurationsMs: chars.map(() => Math.round(step)) },
          }), 20)
        } else if (text === '' && this.texts.length > 1) {
          setTimeout(() => this.say({ isFinal: true }), 40)
        }
      }
      close() {
        this.onclose?.()
      }
      open() {
        this.onopen?.()
      }
      say(message) {
        this.onmessage?.({ data: JSON.stringify(message) })
      }
    }
    window.__hear = (text, final = false) =>
      window.__socket?.say({ message_type: final ? 'committed_transcript' : 'partial_transcript', text })
    window.__listening = () => window.__sockets.filter((s) => !s.url.includes('/stream-input')).length

    // `trickle`: the answer arrives a word every 40 ms, and is then complete, as a real one does.
    if (trickle) {
      const real = window.fetch.bind(window)
      window.fetch = (input, init) => {
        const url = typeof input === 'string' ? input : input.url
        if (!url.endsWith('/concierge-turn')) return real(input, init)
        const words = answer.match(/\S+\s*/g)
        const encoder = new TextEncoder()
        const body = new ReadableStream({
          async start(controller) {
            for (const word of words) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(word)}\n\n`))
              await new Promise((done) => setTimeout(done, 40))
            }
            controller.enqueue(encoder.encode('data: [DONE]\n\n'))
            controller.close()
          },
        })
        return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }))
      }
    }

    if (stallAfter !== null) {
      const real = window.fetch.bind(window)
      const net = { sent: [], aborted: false }
      window.__net = net
      window.fetch = (input, init) => {
        const url = typeof input === 'string' ? input : input.url
        if (!url.endsWith('/concierge-turn')) return real(input, init)
        net.sent.push(JSON.parse(init.body))
        init.signal?.addEventListener('abort', () => (net.aborted = true))
        const words = answer.match(/\S+\s*/g)
        const encoder = new TextEncoder()
        const body = new ReadableStream({
          start(controller) {
            for (const word of words.slice(0, stallAfter)) controller.enqueue(encoder.encode(`data: ${JSON.stringify(word)}\n\n`))
            // And then nothing: the rest of the answer never comes.
          },
        })
        return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }))
      }
    }
    },
    { mic, listen, answer: ANSWER, stallAfter, vendor, voiceAuto, voiceSeconds, trickle, noVoice },
  )
  await page.route('**/concierge-speak', (route) => {
    if (speak === 'off') return route.fulfill({ status: 503, headers: cors, json: { error: 'The natural voice is not set up.', reason: 'off' } })
    if (speak === 'limit') return route.fulfill({ status: 429, headers: cors, json: { error: 'The natural voice has reached its limit for today.', reason: 'site' } })
    return route.fulfill({ status: 200, headers: cors, json: { token: 'sutkn_voice', voiceId: 'voice-check', model: 'eleven_flash_v2_5' } })
  })
  await page.route('**/concierge-listen', (route) => {
    tickets.listen++
    if (listen === 'off') return route.fulfill({ status: 503, headers: cors, json: { error: 'Hosted listening is not set up.', reason: 'off' } })
    if (listen === 'limit') return route.fulfill({ status: 429, headers: cors, json: { error: 'Voice has reached its limit for today.', reason: 'site' } })
    return route.fulfill({ status: 200, headers: cors, json: { token: 'sutkn_check', model: 'scribe_v2_realtime', sessionSeconds: 300 } })
  })
  await page.route('**/concierge-turn', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    sent.push(JSON.parse(route.request().postData()))
    if (delay) await new Promise((done) => setTimeout(done, delay))
    const frames = ANSWER.match(/\S+\s*/g)
      .map((token) => `data: ${JSON.stringify(token)}\n\n`)
      .join('')
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'text/event-stream' },
      body: frames + 'data: [DONE]\n\n',
    })
  })
  await page.goto(origin + '/#interview', { waitUntil: 'load' })
  await openAssistant(page)
  return { context, page, sent, tickets }
}

/** Starts talking, and waits until ElevenLabs is listening. */
async function startTalking(page) {
  await page.locator('.cg-start').click()
  await agentState(page, 'Listening')
  await page.waitForFunction(() => window.__socket?.chunks > 0)
}

/** Opens the agent from its launcher in the corner, once it has loaded. */
async function openAssistant(page) {
  await page.waitForSelector('.as[data-ready]')
  await page.locator('.as-launch').click()
  await page.waitForSelector('.as[data-open] .as-panel', { state: 'visible' })
}

/** One audio message from the natural voice: `seconds` of silence, with `text`'s characters spread over it. */
function voiceAudio(text, seconds) {
  const chars = [...text]
  const step = (seconds * 1000) / chars.length
  return {
    audio: Buffer.alloc(Math.round(seconds * 24000) * 2).toString('base64'),
    alignment: {
      chars,
      charStartTimesMs: chars.map((_, i) => Math.round(i * step)),
      charDurationsMs: chars.map(() => Math.round(step)),
    },
  }
}

let failed = 0
let ran = 0
// `node scripts/check-site.mjs "own voice"` runs only the checks whose name has that in it.
const only = process.argv[2]
for (const [name, run] of Object.entries(checks)) {
  if (only && !name.includes(only)) continue
  ran++
  try {
    await run()
    console.log(`✓ ${name}`)
  } catch (e) {
    failed++
    console.log(`✗ ${name}\n    ${e.message.split('\n')[0]}`)
  }
}

await browser.close()
await close()

if (failed) {
  console.error(`\n${failed} of ${ran} checks failed.`)
  process.exit(1)
}
if (ran === 0) {
  console.error(`\nNo check has "${only}" in its name.`)
  process.exit(1)
}
console.log(`\nAll ${ran} checks passed.`)
