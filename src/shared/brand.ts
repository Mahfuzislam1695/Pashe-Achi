// The app's name in one place. The customer site, the admin panel (tab title, logo, welcome screen) and the API
// (order codes, notification text) read from here. The logo files and the icons in public/ (logo-mark, logo-256,
// logo-512, icon-32x32, icon-192x192, icon-512x512, apple-icon, share-card.jpg) are made from the transparent
// public/logo/logo.png, so re-render them if the logo changes.
// The name is "Kingfisher" with "BD24" after it (the domain is kingfisherbd24.com), BD24 in English letters in both
// languages. Wherever the name is seen on a page (logo, headings, sentences, footers), BD24 is half the height of
// the word and sits on its baseline: render the text through `BrandText` (src/customer/components/ui.tsx,
// src/admin/components/app-name.tsx, mobile/lib/ui/widgets.dart). APP_NAME stays plain only where text can't be
// styled: tab titles, share cards, alt and aria labels, the manifest.
export const APP_NAME_BASE = { bn: 'কিংফিশার', en: 'Kingfisher' } as const
export const APP_NAME_SUFFIX = 'BD24'
export const APP_NAME = { bn: `${APP_NAME_BASE.bn} ${APP_NAME_SUFFIX}`, en: `${APP_NAME_BASE.en} ${APP_NAME_SUFFIX}` } as const

/** `text` cut at every " BD24", for `BrandText` to draw BD24 small between the pieces. */
export function splitBrand(text: string): string[] {
  return text.split(` ${APP_NAME_SUFFIX}`)
}
export const APP_LOGO = '/logo/logo-mark.webp'
export const APP_LOGO_LARGE = '/logo/logo-256.webp'
export const APP_LOGO_HERO = '/logo/logo-512.webp'
export const ORDER_PREFIX = 'PA'

// The developer credit (a link to the developer's site) in the landing footer, the sign-in screens and both sidebars.
export const DEVELOPER = { name: 'Aethrasoft', url: 'https://www.aethrasoft.com/' } as const
export const DEVELOPED_BY = { bn: 'ডেভেলপ করেছে', en: 'Developed by' } as const

// These phrases depend on the name's wording and grammar, so they live with it.
export const APP_WELCOME = { bn: 'কিংফিশার BD24-এ স্বাগতম', en: 'WELCOME TO KINGFISHER BD24' } as const
export const APP_TAGLINE = { bn: 'উন্নত জীবনের – সহজ সমাধান', en: 'Better living – simple solutions' } as const

// The head office, shown in the landing page's footer and contact card. `map` opens it in Google Maps (no key).
export const HEAD_OFFICE = {
  label: { bn: 'হেড অফিস', en: 'Head office' },
  address: {
    bn: '(সুন্দরবন কুরিয়ার সার্ভিস সংলগ্ন) রোড ২, বাসা ৫, ধউর মেইন রোড, তুরাগ, উত্তরা, ঢাকা',
    en: '(Next to Sundarban Courier Service) Road 2, House 5, Dhour Main Road, Turag, Uttara, Dhaka',
  },
  map: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Sundarban Courier Service, Dhour Main Road, Turag, Uttara, Dhaka')}`,
} as const

// The Kingfisher app's links on /app-download. null shows "শীঘ্রই আসছে" (coming soon) in place of the button.
// playStore: the listing's id is kingfisherbd24.com, which the Play bundle from mobile/ is built with; the
// website's APK is com.kingfisherbd24.app, so phones treat the two as two apps (mobile/README.md, "App ids").
// apk: the API's GET /app/apk, which serves the APK uploaded on the admin panel's System page, or else
// public/downloads/kingfisher.apk (mobile/README.md, "The APK on the website"). A full https:// URL works too.
export const APK_DOWNLOAD_PATH = '/api/v1/app/apk'
export const APP_DOWNLOADS: { playStore: string | null; apk: string | null } = {
  playStore: 'https://play.google.com/store/apps/details?id=kingfisherbd24.com',
  apk: APK_DOWNLOAD_PATH,
}

// The painted pictures (the owner's "Serenity" design kit). The full-size originals are in design/serenity/, outside
// public/, and were cropped by hand (x, y, width, height in the original):
//   scene-road        banner.png whole          the landing page's hero; its left third is plain cream (--dawn)
//   scene-road-phone  banner.png 860,0,884,793  the same rider for phones
//   scene-lake        banner.png 480,100,692,693   the landing page's app section
//   scene-empty-road  banner.png 0,0,1150,793   the 404 page
//   scene-door        login.png whole           sign-in on a wide screen
//   scene-handover    login.png 0,272,1122,748  sign-in on a phone, the landing page's last section
//   horizon.webp      banner.png 0,712,600,70 as an alpha mask, mirrored, so it repeats
// Each scene is in public/images as {base}-{width}.avif and .webp. public/share-card.jpg (the picture shown when a
// link is shared) is banner.png 185,0,1510,793 with the logo and the name drawn on it (Segoe UI Bold 64px, BD24 at 32px).
// public/images/app-bn.webp and app-en.webp (780×1688) are screenshots of the fresh market screen on a
// phone with the demo customer, shown in the landing page's phone frame; retake them when that screen changes.
export const SCENES = {
  road: { base: '/images/scene-road', widths: [1280, 1600, 1983], width: 1983, height: 793 },
  roadPhone: { base: '/images/scene-road-phone', widths: [480, 720, 884], width: 884, height: 793 },
  lake: { base: '/images/scene-lake', widths: [692], width: 692, height: 693 },
  emptyRoad: { base: '/images/scene-empty-road', widths: [1150], width: 1150, height: 793 },
  door: { base: '/images/scene-door', widths: [800, 1122], width: 1122, height: 1402 },
  handover: { base: '/images/scene-handover', widths: [480, 750, 1122], width: 1122, height: 748 },
} as const

export type SceneName = keyof typeof SCENES

/** A scene's sources for a <picture>: AVIF, WebP, the plain `src` and its size (so the page doesn't jump). */
export function scene(name: SceneName) {
  const { base, widths, width, height } = SCENES[name]
  const srcSet = (type: 'avif' | 'webp') => widths.map(w => `${base}-${w}.${type} ${w}w`).join(', ')
  return { avif: srcSet('avif'), webp: srcSet('webp'), src: `${base}-${widths[Math.min(1, widths.length - 1)]}.webp`, width, height }
}

// Each service's painted object, cut out of design/serenity/service-illustrations.png with its shadow on the ground:
// public/images/art/{service}-400.webp (its full size, below) and -200.webp (fitted in 200 px), both transparent.
// They belong on light colours only. tile-{service}-400.webp is the object on its plate, a square for small tiles.
const SERVICE_ART = {
  bazar: { width: 445, height: 415, small: 200 },
  shifting: { width: 412, height: 331, small: 200 },
  medicine: { width: 413, height: 388, small: 200 },
  parcel: { width: 412, height: 347, small: 200 },
  lpg: { width: 322, height: 427, small: 151 },
} as const

/** The `src`, `srcSet` and size of a service's painted object, for an <img> with a `sizes` attribute. */
export function serviceArt(service: keyof typeof SERVICE_ART) {
  const { width, height, small } = SERVICE_ART[service]
  const base = `/images/art/${service}`
  return { src: `${base}-200.webp`, srcSet: `${base}-200.webp ${small}w, ${base}-400.webp ${width}w`, width, height }
}

/** The square picture of a service's tile on Home, until staff upload another. */
export function serviceTile(service: keyof typeof SERVICE_ART): string {
  return `/images/tile-${service}-400.webp`
}

// Photos from before the painted pictures, still in public/images because installed apps and database rows name
// them (the home_page migration's banner is bazar-1600.webp): hero, welcome, street, city and the five services,
// as {name}-800.webp and -1600.webp. All are from Unsplash under the Unsplash License (free for commercial use,
// no credit required):
//   hero      grocery bags              unsplash.com/photos/8RaUEd8zD-U
//   welcome   fruit stalls, Ahsan Manzil unsplash.com/photos/LqAfMq42qdg
//   street    rickshaws, Dhaka          unsplash.com/photos/PoV905Bpaqo
//   city      aerial view of Dhaka      unsplash.com/photos/sJ4VPkOJKHk
//   bazar     basket of vegetables      unsplash.com/photos/NLU117HCVuc
//   shifting  mover with a box trolley  unsplash.com/photos/GgmZ23grWNY
//   medicine  pharmacist at the shelves unsplash.com/photos/byGTytEGjBo
//   parcel    a parcel handed over      unsplash.com/photos/BFdSCxmqvYc
//   lpg       yellow gas cylinders      unsplash.com/photos/YFgxYErvrx4

// The starting pictures of Home's category tiles (the home_page migration's rows name them; staff replace
// them on /admin/home): public/images/cat-{name}-400.webp and -800.webp, 4:3. Unsplash License, from
// images.unsplash.com:
//   fish        fish on ice              photo-1563557908-b7787229f123
//   meat        two cuts of beef         photo-1603048297172-c92544798d5a
//   vegetables  a vegetable stall        photo-1550989460-0adf9ea622e2
//   rice        bowls of grains, lentils photo-1766791620623-fab070962a90
//   daily       shelves of jars, bottles photo-1545601445-4d6a0a0565f0
//   more        a bag of groceries       photo-1543168256-418811576931

// All dates (delivery schedule, "today" on the dashboard) are interpreted in Bangladesh time.
export const APP_TIME_ZONE = 'Asia/Dhaka'
