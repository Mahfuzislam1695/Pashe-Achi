import type { Metadata } from 'next'

import { APP_LOGO, APP_NAME, scene, serviceArt } from '@/shared'
import { publicFontVariables } from './fonts'

export const metadata: Metadata = {
  title: `404 · ${APP_NAME.en}`,
  icons: { icon: [{ url: '/icon-32x32.png', sizes: '32x32', type: 'image/png' }], apple: '/apple-icon.png' },
}

// The colours are the customer site's tokens (--dawn, --navy, --muted, --blue, --blue-hover and --surface in
// (customer)/globals.css), written out because this page loads neither stylesheet.
const STYLES = `
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;overflow-x:hidden;background:#fce9d0;color:#18383c;font-family:var(--font-latin),var(--font-bangla),ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}
.nf-logo{position:relative;z-index:1;display:block;width:56px;margin:16px 0 0 16px}
.nf-logo img{display:block;width:56px;height:56px;object-fit:contain}
main{position:relative;z-index:1;padding:16px 16px 0;max-width:470px}
.nf-number{display:flex;align-items:flex-end;gap:6px;margin:0;color:#11645f;font-size:clamp(104px,14vw,180px);font-weight:800;line-height:.82;letter-spacing:-.02em}
.nf-number img{width:.86em;height:auto;margin-bottom:-.02em}
h1{margin:22px 0 4px;font-size:28px;line-height:1.35}
main p:not(.nf-number){margin:0;color:#506865;font-size:17px}
.nf-home{display:inline-flex;align-items:center;min-height:52px;margin-top:22px;padding:0 24px;border-radius:12px;background:#11645f;color:#fffef9;font-weight:700;text-decoration:none}
.nf-home:hover{background:#0a504c}
a:focus-visible{outline:2px solid #11645f;outline-offset:3px;border-radius:12px}
.nf-road{display:block;margin-top:auto}
.nf-road img{display:block;width:100%;height:46vh;object-fit:cover;object-position:100% 100%;-webkit-mask-image:linear-gradient(180deg,transparent,#000 22%);mask-image:linear-gradient(180deg,transparent,#000 22%)}
@media (min-width:800px) and (min-aspect-ratio:11/10){
.nf-logo{margin:28px 0 0 clamp(32px,6vw,96px)}
main{margin:auto 0;padding:0 0 9vh clamp(32px,6vw,96px);max-width:620px}
.nf-road{position:absolute;right:0;bottom:0;margin:0;height:100vh;height:100dvh;overflow:hidden}
.nf-road img{width:auto;max-width:none;height:100%;-webkit-mask-image:linear-gradient(90deg,transparent,#000 18%);mask-image:linear-gradient(90deg,transparent,#000 18%)}
}
`

/**
 * Any URL that matches no page: a parcel lost on an empty road. The customer site and the admin panel have
 * separate root layouts (and stylesheets), so this page brings its own small one.
 */
export default function GlobalNotFound() {
  const road = scene('emptyRoad')
  const { width, height, src, srcSet } = serviceArt('parcel')
  return (
    <html lang="bn" className={publicFontVariables}>
      <body>
        <style dangerouslySetInnerHTML={{ __html: STYLES }} />
        <a className="nf-logo" href="/" aria-label={APP_NAME.bn}>
          <img src={APP_LOGO} alt="" width={128} height={128} />
        </a>
        <main>
          <p className="nf-number" role="img" aria-label="404">
            4
            <img src={src} srcSet={srcSet} sizes="160px" alt="" width={width} height={height} />4
          </p>
          <h1>পাতাটি পাওয়া যায়নি</h1>
          <p>This page could not be found.</p>
          <a className="nf-home" href="/">
            হোমে ফিরুন · Go home
          </a>
        </main>
        <picture className="nf-road">
          <source type="image/avif" srcSet={road.avif} sizes="1150px" />
          <img src={road.src} alt="" width={road.width} height={road.height} />
        </picture>
      </body>
    </html>
  )
}
