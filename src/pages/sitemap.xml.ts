/**
 * The sitemap robots.txt points to: the page in each language, each naming the
 * other as its alternate.
 */
import type { APIRoute } from 'astro'
import { LANGS, PATHS } from '../i18n'

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://abdash.net')
  const url = (path: string) => new URL(path, origin).href
  const alternates = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${url(PATHS[l])}"/>`).join('\n')
  const entries = LANGS.map((l) => `  <url>\n    <loc>${url(PATHS[l])}</loc>\n${alternates}\n  </url>`).join('\n')

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    entries +
    '\n</urlset>\n'

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
