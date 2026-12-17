'use client'

/** A5 portrait, in mm. */
const PAGE = { width: 148, height: 210 }
/** The blank band above a continuation page and below every page but the last, in mm. */
const MARGIN = 10
/** Under iPhone Safari's canvas limit (about 16.7 million pixels), with room to spare. */
const MAX_PIXELS = 14_000_000

/**
 * Downloads the order slip as an A5 PDF. PDF libraries can't shape Bangla, so the browser draws the
 * slip: html-to-image renders the node to a canvas, and jsPDF puts that picture on the pages. A slip
 * longer than a page is cut between its `[data-slip-row]` elements, never through one (unless a
 * single row is taller than a page). Both libraries load only when this runs.
 */
export async function downloadSlipPdf(node: HTMLElement, fileName: string) {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
  await document.fonts.ready

  const width = node.offsetWidth
  const height = node.offsetHeight
  const pixelRatio = Math.min(3, Math.sqrt(MAX_PIXELS / (width * height)))
  // The copy it draws keeps the computed styles: drop the centring margin (it would shift the sheet
  // off the page) and the on-screen shadow.
  const canvas = await toCanvas(node, { pixelRatio, backgroundColor: '#ffffff', style: { margin: '0', boxShadow: 'none' } })
  const scale = canvas.width / width

  const pdf = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'portrait', compress: true })
  const mm = width / PAGE.width
  const links = linkAreas(node)
  slices(node).forEach(([start, end], index) => {
    const part = document.createElement('canvas')
    part.width = canvas.width
    part.height = Math.max(1, Math.round((end - start) * scale))
    const context = part.getContext('2d')!
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, part.width, part.height)
    context.drawImage(canvas, 0, Math.round(start * scale), part.width, part.height, 0, 0, part.width, part.height)
    if (index > 0) pdf.addPage('a5', 'portrait')
    const top = index === 0 ? 0 : MARGIN
    pdf.addImage(part, 'PNG', 0, top, PAGE.width, (part.height / part.width) * PAGE.width, undefined, 'FAST')
    // The picture can't be clicked, so each [data-slip-link] on this page gets a link over it.
    for (const link of links.filter(area => area.top >= start && area.top < end)) {
      pdf.link(link.left / mm, top + (link.top - start) / mm, link.width / mm, link.height / mm, { url: link.url })
    }
  })
  pdf.save(fileName)
}

/** Each `[data-slip-link]` element's box, in CSS pixels from the node's top left, and its address. */
function linkAreas(node: HTMLElement) {
  const origin = node.getBoundingClientRect()
  return [...node.querySelectorAll<HTMLElement>('[data-slip-link]')].map(element => {
    const box = element.getBoundingClientRect()
    return { url: element.dataset.slipLink!, left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height }
  })
}

/** Where each page starts and ends, in CSS pixels from the top of the node. */
function slices(node: HTMLElement): [number, number][] {
  const total = node.offsetHeight
  const mm = node.offsetWidth / PAGE.width
  const page = PAGE.height * mm
  const margin = MARGIN * mm
  const top = node.getBoundingClientRect().top
  const bottoms = [...node.querySelectorAll('[data-slip-row]')].map(row => row.getBoundingClientRect().bottom - top)

  const result: [number, number][] = []
  let start = 0
  // The first page starts with the sheet's own padding; the others start below a margin.
  const room = () => (result.length === 0 ? page : page - margin)
  while (total - start > room() + 1) {
    const limit = start + room() - margin
    const fits = bottoms.filter(bottom => bottom > start + 1 && bottom <= limit)
    const cut = fits.length ? Math.max(...fits) : limit
    result.push([start, cut])
    start = cut
  }
  result.push([start, total])
  return result
}
