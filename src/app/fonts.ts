import { Anek_Bangla, DM_Sans, Hind_Siliguri, Inter, Noto_Sans_Bengali } from 'next/font/google'

/**
 * Two variables carry the fonts: `--font-latin` for English text and numbers, `--font-bangla` for Bangla. The Latin
 * faces have no Bengali glyphs, so stacks list them first and Bangla falls through:
 * `var(--font-latin), var(--font-bangla), …`.
 *
 * None is preloaded: Turbopack preloads every font of the app on every page, the admin's included (about 700 KB).
 * Without it a page fetches only the files its own text needs.
 */
const inter = Inter({ subsets: ['latin'], variable: '--font-latin', preload: false })
const hindSiliguri = Hind_Siliguri({ subsets: ['bengali', 'latin'], weight: ['400', '500', '600', '700'], variable: '--font-bangla', preload: false })

/** Both root layouts: the signed-in customer screens and the admin panel, whose labels, tables and A5 slip are laid out in these. */
export const fontVariables = `${inter.variable} ${hindSiliguri.variable}`

const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-latin', preload: false })
const notoSansBengali = Noto_Sans_Bengali({ subsets: ['bengali', 'latin'], variable: '--font-bangla', preload: false })

/**
 * The public pages (the owner's design kit), set on the page's own root element as `fontClass`. They are wider
 * than the pair above and would wrap labels on the signed-in phone screens, so they stay out of there.
 */
export const publicFontVariables = `${dmSans.variable} ${notoSansBengali.variable}`

/**
 * The headline face of the landing and download pages (Bangla and Latin, with a width axis for condensed
 * headlines). Only those pages carry its variable and load it.
 */
export const displayFont = Anek_Bangla({
  subsets: ['bengali', 'latin'],
  axes: ['wdth'],
  variable: '--font-display',
  preload: false,
})
