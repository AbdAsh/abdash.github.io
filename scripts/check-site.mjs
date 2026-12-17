/**
 * Drives the built site in a real browser and checks that it behaves.
 *
 *   npm run build && npm run check:site
 *
 * These are the promises the page makes that no unit test can see: it loads
 * clean in both languages, the language switch mirrors it in place and keeps
 * the reader's position, the theme and motion choices survive a reload, old
 * ?tab= links land on their chapter, the page reads with scripts off, and the
 * voice agent answers a question in writing whatever the microphone does, asks
 * a spoken question once, and does not answer its own voice (against a stubbed
 * network and a stand-in microphone: the real function only answers requests
 * from https://abdash.net, and a headless browser has no microphone to grant
 * or refuse).
 *
 * It needs a Chrome on the machine (see scripts/lib/serve.mjs).
 */
import { launch, serve } from './lib/serve.mjs'

const { origin, close } = await serve()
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
    // The theme changes inside a short cross-fade, and a page does not take clicks during one.
    await page.waitForTimeout(600)
    await press(page, '#motion')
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
    assert((await page.locator('#here-n').innerText()) === '04/08', 'the bar does not show chapter 04')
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
      await page.locator('.cg-form button').click()
      if (status === 200) {
        await page.waitForFunction(
          (text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text),
          answer,
        )
        assert(
          sent[0].question === 'What does he do?' && Array.isArray(sent[0].history),
          'the request is not { question, history }',
        )
        await page.locator('.cg-actions button', { hasText: 'End' }).click()
        assert((await page.locator('.cg-msg').count()) === 0, 'End did not clear the conversation')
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
    const { context, page, sent } = await agentPage({ mic: 'allow' })
    await page.locator('.cg-chip').first().click()
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    const state = await page.evaluate(() => ({
      starts: window.__mic.starts,
      status: document.querySelector('.cg-state').textContent.trim(),
      asked: [...document.querySelectorAll('.cg-msg-user')].length,
    }))
    assert(state.starts === 0, 'choosing a question started the microphone')
    assert(state.status === 'Typed', `the panel is on "${state.status}", not the typed screen`)
    assert(sent.length === 1 && state.asked === 1, `the question was sent ${sent.length} times and shown ${state.asked} times`)
    await context.close()
  },

  async 'a refused microphone moves the conversation to typing, and the form there works'() {
    const { context, page, sent } = await agentPage({ mic: 'deny' })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => document.querySelector('.cg-state').textContent.trim() === 'Typed')
    assert(/microphone/i.test(await page.locator('.cg-alert').first().innerText()), 'nothing says the microphone was refused')
    assert(sent.length === 0, 'a refused microphone sent a question nobody asked')
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button').click()
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    assert((await page.locator('.cg-alert').count()) === 0, 'the notice about the microphone is still up after the next question')
    await context.close()
  },

  async 'with no microphone, or recognition that keeps failing, voice ends in typing instead of restarting for ever'() {
    for (const [mic, notice] of [
      ['none', /no microphone/i],
      ['flaky', /not responding/i],
    ]) {
      const { context, page } = await agentPage({ mic })
      await page.locator('.cg-start').click()
      await page.waitForFunction(() => document.querySelector('.cg-state').textContent.trim() === 'Typed')
      const said = await page.locator('.cg-alert').first().innerText()
      assert(notice.test(said), `${mic}: the notice says "${said}"`)
      const starts = await page.evaluate(() => window.__mic.starts)
      await page.waitForTimeout(300)
      const later = await page.evaluate(() => window.__mic.starts)
      assert(later === starts && starts <= 4, `${mic}: recognition was started ${starts} times and then ${later - starts} more`)
      await page.locator('.cg-input').fill('What does he do?')
      await page.locator('.cg-form button').click()
      await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
      await context.close()
    }
  },

  async 'where the recogniser cannot reach its service, the agent listens through ElevenLabs instead'() {
    const { context, page, sent } = await agentPage({ mic: 'flaky', hosted: 'on' })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__socket?.url)
    const url = new URL(await page.evaluate(() => window.__socket.url))
    assert(url.host === 'api.elevenlabs.io', `the socket went to ${url.host}`)
    assert(url.searchParams.get('token') === 'sutkn_check', 'the socket was not opened with the ticket')
    assert(url.searchParams.get('audio_format') === 'pcm_16000', `the audio is ${url.searchParams.get('audio_format')}`)
    assert(/ElevenLabs/.test(await page.locator('.cg-note').innerText()), 'the note does not say the audio goes to ElevenLabs')

    await page.evaluate(() => window.__socket.open())
    // The microphone's audio is on its way, a tenth of a second at a time.
    await page.waitForFunction(() => window.__socket.chunks >= 3)
    await page.evaluate(() => {
      window.__socket.say({ message_type: 'partial_transcript', text: 'what does he do' })
      window.__socket.say({ message_type: 'committed_transcript', text: 'What does he do?' })
    })
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    assert(sent.length === 1 && sent[0].question === 'What does he do?', `asked ${JSON.stringify(sent.map((b) => b.question))}`)
    assert((await page.locator('.cg-alert').count()) === 0, 'a notice is up although listening moved')
    assert(
      (await page.evaluate(() => window.__mic.starts)) === 1,
      'the browser recogniser was started again after the loop moved off it',
    )
    await context.close()
  },

  async 'a spoken question that Chrome delivers in pieces is asked whole, and once'() {
    const { context, page, sent } = await agentPage({ mic: 'allow' })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    // As recorded from Chrome: an opening it has settled on and a tail it is
    // still changing. The turn closes on the silence after them.
    await page.evaluate(() => window.__mic.hear([['what does he do', 0.9, false], [' at his current job', 0.01, false]]))
    await page.waitForFunction(() => document.querySelectorAll('.cg-msg-user').length === 1)
    // And then the recogniser's final for the same words.
    await page.evaluate(() => window.__mic.hear([['what does he do at his current job', 0.96, true]]))
    await page.waitForTimeout(1500)

    const shown = await page.locator('.cg-msg-user').count()
    assert(sent.length === 1, `one spoken question made ${sent.length} requests`)
    assert(sent[0].question === 'what does he do at his current job', `the question sent was "${sent[0].question}"`)
    assert(shown === 1, `the transcript shows the visitor ${shown} times`)
    await context.close()
  },

  async 'the agent does not interrupt or answer its own voice'() {
    const { context, page, sent } = await agentPage({ mic: 'allow' })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    await page.evaluate(() => window.__mic.hear([['what does he do', 0.96, true]]))
    await agentState(page, 'Speaking')
    // The microphone hears the speakers. As recorded: Chrome reports the
    // agent's sentence back, settled and then final, with high confidence.
    await page.evaluate((answer) => {
      const own = ' ' + answer.toLowerCase().replace(/[.,]/g, '')
      window.__mic.hear([[own.slice(0, 22), 0.9, false], [own.slice(22, 36), 0.01, false]])
      window.__mic.hear([[own, 0.96, true]])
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

  async 'Stop ends the answer, and the agent goes on listening'() {
    const { context, page, sent } = await agentPage({ mic: 'allow' })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    const stop = page.getByRole('button', { name: 'Stop', exact: true })
    assert(await stop.isDisabled(), 'Stop is offered with nothing to stop')
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button').click()
    await agentState(page, 'Speaking')

    await stop.click()
    await agentState(page, 'Listening')
    const state = await page.evaluate(() => ({
      answers: [...document.querySelectorAll('.cg-msg-assistant')].map((m) => m.textContent),
      starts: window.__mic.starts,
    }))
    assert(state.answers.length === 1 && state.answers[0].includes(ANSWER), 'the answer that was stopped is not in the transcript')
    assert(state.starts === 1, `stopping the answer restarted the microphone (${state.starts} starts)`)
    assert(await stop.isDisabled(), 'Stop is still offered after it was used')
    assert(sent.length === 1, `${sent.length} requests for one question`)
    await context.close()
  },

  async 'a question the visitor stopped is not asked again when the microphone then fails'() {
    const { context, page, sent } = await agentPage({ mic: 'allow', delay: 1500 })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button').click()
    await agentState(page, 'Thinking')
    await page.getByRole('button', { name: 'Stop', exact: true }).click()
    await agentState(page, 'Listening')

    await page.evaluate(() => window.__mic.refuse())
    await agentState(page, 'Typed')
    await page.waitForTimeout(2500)
    const asked = await page.locator('.cg-msg-user').count()
    assert(sent.length === 1 && asked === 1, `the stopped question was sent ${sent.length} times and shows ${asked} times`)
    await context.close()
  },

  async 'Safari is given the typed conversation, and the note says where speech is made'() {
    // Safari has a recogniser of its own kind; the voice loop was built for Chromium's.
    {
      const { context, page, sent } = await agentPage({ mic: 'allow', vendor: 'Apple Computer, Inc.' })
      await page.waitForSelector('.cg-chip')
      assert((await page.locator('.cg-start').count()) === 0, 'Safari is offered the microphone')
      await page.locator('.cg-chip').first().click()
      await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
      const note = await page.locator('.cg-note').innerText()
      assert(/Chrome and Edge/.test(note), `the note does not say where voice works: "${note}"`)
      assert(sent.length === 1, `${sent.length} requests for one question`)
      await context.close()
    }
    for (const [voices, claim, wrong] of [
      [[{ name: 'Samantha', lang: 'en-US', localService: true }], /by a voice on your device/, /provider, which is sent/],
      // Chrome on Linux with no speech engine: recorded, every voice it lists is an online one.
      [[{ name: 'Google US English', lang: 'en-US', localService: false }], /provider, which is sent the text/, /a voice on your device/],
    ]) {
      const { context, page } = await agentPage({ mic: 'allow', voices })
      await page.waitForSelector('.cg-start')
      const note = await page.locator('.cg-note').innerText()
      assert(claim.test(note) && !wrong.test(note), `with ${voices[0].name}, the note says: "${note}"`)
      assert(/ElevenLabs voice, so their text goes to ElevenLabs/.test(note), `the note does not say who speaks the answers: "${note}"`)
      await context.close()
    }
  },

  async 'a question typed over a spoken answer keeps that answer, on screen and in what the model is sent'() {
    const { context, page, sent } = await agentPage({ mic: 'allow' })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button').click()
    // The stand-in voice never finishes a sentence, so the answer is still being spoken.
    await page.waitForFunction(() => document.querySelector('.cg-state').textContent.trim() === 'Speaking')
    await page.locator('.cg-input').fill('And before that?')
    await page.locator('.cg-form button').click()
    await page.waitForFunction(() => document.querySelectorAll('.cg-msg-assistant').length === 2)
    await page.waitForFunction(() => document.querySelector('.cg-state').textContent.trim() === 'Speaking')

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
    const { context, page } = await agentPage({ mic: 'allow', stallAfter: 4 })
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button').click()
    await page.waitForFunction(() => document.querySelector('.cg-msg-assistant')?.textContent.includes('He is a Senior'))
    await page.locator('.cg-actions button', { hasText: 'Switch to voice' }).click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    const kept = await page.evaluate(() => ({
      answers: [...document.querySelectorAll('.cg-msg-assistant')].map((m) => m.textContent),
      dropped: window.__net.aborted,
    }))
    assert(kept.answers.length === 1 && kept.answers[0].includes('He is a Senior'), `on the voice screen the answers are: ${JSON.stringify(kept.answers)}`)
    assert(kept.dropped === true, 'the request nobody is reading was not dropped')
    await context.close()
  },

  async 'a question in flight when the microphone is refused is still answered, once'() {
    // The permission prompt can be answered late: the visitor is on the voice
    // screen, picks a question, and only then blocks the microphone.
    const { context, page, sent } = await agentPage({ mic: 'allow', delay: 700 })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    await page.locator('.cg-chip').first().click()
    await page.waitForFunction(() => document.querySelector('.cg-msg-user') !== null)
    await page.evaluate(() => window.__mic.refuse())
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
    const { context, page, sent } = await agentPage({ mic: 'allow', speak: 'on' })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    await page.evaluate(() => window.__mic.hear([['what does he do', 0.96, true]]))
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
    assert(/ElevenLabs voice/.test(await page.locator('.cg-note').innerText()), 'the note does not say who speaks the answers')
    await context.close()
  },

  async 'where the natural voice cannot be had, the browser speaks and the note says so'() {
    const { context, page } = await agentPage({ mic: 'allow', voices: [{ name: 'Samantha', lang: 'en-US', localService: true }] })
    await page.locator('.cg-start').click()
    await page.waitForFunction(() => window.__mic.starts === 1)
    await page.evaluate(() => window.__mic.hear([['what does he do', 0.96, true]]))
    await agentState(page, 'Speaking')
    const note = await page.locator('.cg-note').innerText()
    assert(/Answers are spoken by a voice on your device/.test(note), `the note says: "${note}"`)
    // The browser's voice reports no words, so the caption goes at its usual pace.
    await page.waitForFunction(() => (document.querySelector('.cg-caret p')?.textContent ?? '').length > 3)
    await context.close()
  },

  async 'a microphone refused at the browser prompt moves to typing before anything listens'() {
    const { context, page } = await agentPage({ mic: 'allow', media: 'deny' })
    await page.locator('.cg-start').click()
    await agentState(page, 'Typed')
    assert(/microphone/i.test(await page.locator('.cg-alert').first().innerText()), 'nothing says the microphone was refused')
    assert((await page.evaluate(() => window.__mic.starts)) === 0, 'recognition started without a microphone')
    await context.close()
  },

  async 'a typed answer finished while it is being typed out carries on, and is not typed out again'() {
    const { context, page } = await agentPage({ mic: 'allow', trickle: true })
    await page.locator('.cg-input').fill('What does he do?')
    await page.locator('.cg-form button').click()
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
    await page.locator('.cg-form button').click()
    await page.waitForFunction(() => (document.querySelector('.cg-msg-assistant p')?.textContent ?? '').length > 0)
    const first = await page.evaluate(() => document.querySelector('.cg-msg-assistant p').textContent)
    assert(first.length < ANSWER.length && ANSWER.startsWith(first), `the answer appeared as "${first}"`)
    await page.waitForFunction((text) => document.querySelector('.cg-msg-assistant')?.textContent.includes(text), ANSWER)
    await context.close()
  },
}

const ANSWER = 'He is a Senior AI Fullstack Engineer at Apex Health.'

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
    starts: window.__mic?.starts,
  }))
  throw new Error(`the agent never reached "${wanted}": ${JSON.stringify(now)}`)
}

/**
 * The agent's panel with the network, the microphone and the voice all stood in for.
 *
 * `mic` decides what the stand-in speech recognition does when started: 'allow'
 * starts listening, 'deny' refuses at once, the way a blocked permission does,
 * 'none' reports that there is no microphone, and 'flaky' fails with a network
 * error every time. `window.__mic.refuse()` refuses later, for a prompt answered
 * late. The real one cannot be used: a headless browser has no microphone to
 * offer or refuse.
 *
 * `window.__mic.hear(pieces)` makes the recogniser report speech, in the shape
 * Chrome uses: each piece is [transcript, confidence, final], and the pieces not
 * yet final replace the ones before them. That is how a spoken turn, and the
 * agent's own voice coming back through the microphone, are played to the loop.
 *
 * The stand-in voice starts a sentence and never finishes it, so an answer stays
 * "being spoken" until something interrupts it. `voices` is what the browser
 * lists as its voices, and `vendor` who it says made it (Safari's is Apple).
 *
 * `stallAfter` swaps the network stand-in for one inside the page that sends the
 * answer a word at a time and stops after that many words, which is the only way
 * to be in the middle of an answer for as long as a check needs.
 *
 * `hosted` is what the hosted listening (ElevenLabs, used when the recogniser
 * fails with a network error) finds: 'off' by default, the token function's
 * answer when it is not set up, or 'on', a token, a microphone made of silence,
 * and a stand-in socket. `window.__socket.say(message)` speaks for the service.
 */
async function agentPage({
  mic,
  delay = 0,
  stallAfter = null,
  vendor = null,
  voices = [],
  hosted = 'off',
  speak = 'off',
  media = 'allow',
  trickle = false,
}) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }
  const context = await browser.newContext(DESKTOP)
  const page = await context.newPage()
  const sent = []
  await page.addInitScript(
    ({ mode, answer, stallAfter, vendor, voices, media, trickle }) => {
    if (vendor) Object.defineProperty(Navigator.prototype, 'vendor', { get: () => vendor })
    const state = {
      starts: 0,
      live: null,
      /** Every result so far, as the browser keeps them: [transcript, confidence, final]. */
      results: [],
      refuse: () => state.live?.fail(),
      /**
       * The recogniser reports something, in the shape Chrome uses: the finals
       * so far, then whatever is not final yet, in as many pieces as given.
       */
      hear(pieces) {
        const finals = state.results.filter(([, , final]) => final)
        state.results = [...finals, ...pieces]
        const results = state.results.map(([transcript, confidence, final]) =>
          Object.assign([{ transcript, confidence }], { isFinal: final }),
        )
        state.live?.onresult?.({ resultIndex: finals.length, results })
      },
    }
    const failure = { deny: 'not-allowed', none: 'audio-capture', flaky: 'network' }[mode]
    class Recognition {
      start() {
        state.starts++
        state.live = this
        if (failure) setTimeout(() => this.fail(failure), 30)
        else setTimeout(() => this.onstart?.(), 10)
      }
      fail(error = 'not-allowed') {
        this.onerror?.({ error })
        this.onend?.()
      }
      stop() {
        this.onend?.()
      }
      abort() {
        this.onend?.()
      }
    }
    window.__mic = state
    window.SpeechRecognition = Recognition
    window.webkitSpeechRecognition = Recognition

    // Hosted listening: a microphone that hears silence, and a socket that
    // records what it is sent and says what a check tells it to.
    // `media: 'deny'` refuses the microphone at the browser's own prompt, before any recogniser starts.
    navigator.mediaDevices.getUserMedia = async () => {
      if (media === 'deny') throw new DOMException('Permission denied', 'NotAllowedError')
      return new AudioContext().createMediaStreamDestination().stream
    }
    window.__sockets = []
    window.WebSocket = class {
      constructor(url) {
        this.url = url
        this.chunks = 0
        this.texts = []
        window.__sockets.push(this)
        // The natural voice has its own socket; `__socket` stays the listening one.
        if (!url.includes('/stream-input')) window.__socket = this
        else window.__voice = this
      }
      send(data) {
        const message = JSON.parse(data)
        if (message.message_type === 'input_audio_chunk') this.chunks++
        if (typeof message.text === 'string') this.texts.push(message.text)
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

    const speaking = []
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text
      }
    }
    const voice = {
      // It starts a sentence and never finishes it, so an answer stays "being spoken".
      speak: (utterance) => {
        speaking.push(utterance)
        setTimeout(() => utterance.onstart?.(), 10)
      },
      // A cancelled utterance fires onerror, as in a real browser.
      cancel: () => speaking.splice(0).forEach((utterance) => utterance.onerror?.({ error: 'canceled' })),
      getVoices: () => voices,
      pause() {},
      resume() {},
      addEventListener() {},
      removeEventListener() {},
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => voice })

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
    { mode: mic, answer: ANSWER, stallAfter, vendor, voices, media, trickle },
  )
  await page.route('**/concierge-speak', (route) =>
    speak === 'on'
      ? route.fulfill({ status: 200, headers: cors, json: { token: 'sutkn_voice', voiceId: 'voice-check', model: 'eleven_flash_v2_5' } })
      : route.fulfill({ status: 503, headers: cors, json: { error: 'The natural voice is not set up.', reason: 'off' } }),
  )
  await page.route('**/concierge-listen', (route) =>
    hosted === 'on'
      ? route.fulfill({ status: 200, headers: cors, json: { token: 'sutkn_check', model: 'scribe_v2_realtime', sessionSeconds: 300 } })
      : route.fulfill({ status: 503, headers: cors, json: { error: 'Hosted listening is not set up.', reason: 'off' } }),
  )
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
  return { context, page, sent }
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
