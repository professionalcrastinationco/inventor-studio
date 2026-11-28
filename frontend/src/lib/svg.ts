import { imageUrl, resolveContentPath } from './content'

/**
 * Turn a wiring map's SVG text into a safe <svg> element for inlining.
 * - drops <script>, <foreignObject> and on* attributes (it's our own content, so minimal)
 * - drops the root width/height so CSS can size it from the viewBox
 * - rewrites every <image href> (relative to the SVG file) through imageUrl()
 */
export function prepareSvg(svgText: string, svgPath: string): SVGSVGElement | null {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
  const svg = doc.documentElement
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return null

  doc.querySelectorAll('script, foreignObject').forEach((n) => n.remove())
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      if (name.startsWith('on')) el.removeAttribute(attr.name)
      if ((name === 'href' || name === 'xlink:href') && /^\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name)
    }
  })

  doc.querySelectorAll('image').forEach((img) => {
    const raw = img.getAttribute('href') ?? img.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
    if (!raw || /^(data:|https?:)/i.test(raw)) return
    const rel = resolveContentPath(svgPath, raw)
    img.removeAttributeNS('http://www.w3.org/1999/xlink', 'href')
    if (rel) img.setAttribute('href', imageUrl(rel))
    else img.removeAttribute('href')
  })

  svg.removeAttribute('width')
  svg.removeAttribute('height')
  if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 1180 600')
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.setAttribute('role', 'img')
  return document.importNode(svg, true) as unknown as SVGSVGElement
}
