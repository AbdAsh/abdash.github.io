/**
 * Shared by the browser checks: a static server for dist/ and a Chrome to drive.
 *
 * The checks use playwright-core, which brings no browser of its own, so they
 * run against the Chrome already on the machine. Set CHROME_PATH if it is not
 * in one of the usual places.
 */
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

export const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
export const DIST = join(ROOT, 'dist')

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

/** Serves dist/ the way GitHub Pages does: a directory answers with its index.html. */
export async function serve() {
  if (!existsSync(join(DIST, 'index.html'))) {
    throw new Error('There is no dist/index.html. Run `npm run build` first.')
  }
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname))
    let file = join(DIST, path)
    if (!file.startsWith(DIST)) return res.writeHead(403).end()
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file)) return res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found')
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const { port } = server.address()
  return { origin: `http://127.0.0.1:${port}`, close: () => new Promise((done) => server.close(done)) }
}

const CHROME = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean)

export async function launch() {
  const executablePath = CHROME.find((p) => existsSync(p))
  if (!executablePath) {
    throw new Error('No Chrome found. Set CHROME_PATH to a Chrome or Chromium binary.')
  }
  return chromium.launch({ executablePath, headless: true, args: ['--hide-scrollbars'] })
}
