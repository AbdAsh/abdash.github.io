// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';

// https://astro.build/config
export default defineConfig({
  site: 'https://abdash.net',
  output: 'static',
  // English at /, Arabic at /ar/. Components read the page's language from Astro.currentLocale.
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'ar'],
    routing: { prefixDefaultLocale: false },
  },
  // React is here for one island: the voice agent in the Interview chapter.
  integrations: [react()],
});