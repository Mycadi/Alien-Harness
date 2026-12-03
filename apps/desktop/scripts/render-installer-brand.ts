/**
 * Render the installer artwork from the Alien Harness tray mark.
 *
 * The native welcome page draws one PNG centred in its header band: the navy
 * rounded application tile with the white alien glyph, and the product wordmark
 * beneath it. The four brand variants differ only in tile shadow and text color
 * so the light and dark installer themes both read clearly, and each is emitted
 * at 1x (600px) and 2x (1200px) for high-DPI displays. The uninstaller sidebar
 * shows the same tile on a rounded white card.
 *
 * Source art: `icons/tray128_blue/logo_tile_128_blue.png`. Run from
 * `apps/desktop`: `pnpm run render:installer-brand`.
 * @module render-installer-brand
 */

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

/** Canvas the installer reserves for its brand block, at the 1x logical size. */
const CANVAS = { width: 600, height: 196 } as const

/** Rendered tile edge in 1x logical pixels. */
const TILE_EDGE = 120

/** Distance from the canvas top to the tile's top edge. */
const TILE_TOP = 16

/** Distance from the tile's bottom edge to the wordmark's hanging baseline. */
const WORDMARK_GAP = 30

/** Wordmark text and its font. */
const WORDMARK = 'Alien Harness'
const WORDMARK_FONT = 'Segoe UI Semibold, Segoe UI, Arial'
const WORDMARK_WEIGHT = 600
const WORDMARK_SIZE = 34

/** Uninstaller sidebar canvas and the white card the tile sits on. */
const SIDEBAR = { width: 164, height: 314, cardInset: 22, cardSize: 120, cardRadius: 22 } as const

/** One artwork variant: theme background and wordmark ink. */
interface Variant {
  readonly file: string
  readonly scale: number
  readonly background: { r: number; g: number; b: number } | null
  readonly ink: string
  readonly tileShadow: boolean
}

const VARIANTS: readonly Variant[] = [
  { file: 'brand.png', scale: 1, background: { r: 255, g: 255, b: 255 }, ink: '#0F1115', tileShadow: true },
  { file: 'brand-2x.png', scale: 2, background: { r: 255, g: 255, b: 255 }, ink: '#0F1115', tileShadow: true },
  { file: 'brand-dark.png', scale: 1, background: { r: 21, g: 21, b: 23 }, ink: '#FFFFFF', tileShadow: false },
  { file: 'brand-dark-2x.png', scale: 2, background: { r: 21, g: 21, b: 23 }, ink: '#FFFFFF', tileShadow: false },
]

/** Escape text for XML content. */
function xml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

/**
 * Draw one brand variant from the source tile PNG.
 * @param tile - Source tile PNG bytes.
 * @param variant - Theme colors and output scale.
 * @returns PNG bytes at `CANVAS` times `variant.scale`.
 */
async function renderVariant(tile: Buffer, variant: Variant): Promise<Buffer> {
  const width = CANVAS.width * variant.scale
  const height = CANVAS.height * variant.scale
  const edge = TILE_EDGE * variant.scale
  const tileLeft = Math.round((width - edge) / 2)
  const tileTop = TILE_TOP * variant.scale
  const resized = await sharp(tile).resize(edge, edge, { fit: 'contain', kernel: 'lanczos3' }).png().toBuffer()

  const wordmarkSize = WORDMARK_SIZE * variant.scale
  const wordmarkY = tileTop + edge + WORDMARK_GAP * variant.scale
  const text = `<text x="50%" y="${wordmarkY}" text-anchor="middle" dominant-baseline="hanging"`
    + ` font-family="${WORDMARK_FONT}" font-size="${wordmarkSize}" font-weight="${WORDMARK_WEIGHT}"`
    + ` fill="${variant.ink}" letter-spacing="-0.4">${xml(WORDMARK)}</text>`

  const shadow = variant.tileShadow
    ? '<filter id="s" x="-20%" y="-20%" width="140%" height="140%">'
      + '<feDropShadow dx="0" dy="3" stdDeviation="6" flood-color="#0f1115" flood-opacity="0.16"/></filter>'
    : ''

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
    + '<defs>' + shadow + '</defs>'
    + (variant.background === null ? ''
      : `<rect width="${width}" height="${height}" fill="rgb(${variant.background.r},${variant.background.g},${variant.background.b})"/>`)
    + text
    + '</svg>'

  return sharp(Buffer.from(svg))
    .composite([{ input: resized, left: tileLeft, top: tileTop }])
    .png()
    .toBuffer()
}

/**
 * Draw the uninstaller sidebar: the tray tile on a rounded white card centered in the band.
 * @param tile - Source tile PNG bytes.
 * @returns PNG bytes at `SIDEBAR` size.
 */
async function renderSidebar(tileSource: Buffer): Promise<Buffer> {
  const { width, height, cardSize, cardRadius } = SIDEBAR
  const cardLeft = Math.round((width - cardSize) / 2)
  const cardTop = Math.round((height - cardSize) / 2)
  const tile = await sharp(tileSource).resize(cardSize - 24, cardSize - 24, { fit: 'contain', kernel: 'lanczos3' }).png().toBuffer()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
    + '<rect width="100%" height="100%" fill="#F3F4F6"/>'
    + `<rect x="${cardLeft}" y="${cardTop}" width="${cardSize}" height="${cardSize}" rx="${cardRadius}" fill="#FFFFFF"/>`
    + '</svg>'
  return sharp(Buffer.from(svg))
    .composite([{ input: tile, left: cardLeft + 12, top: cardTop + 12 }])
    .png()
    .toBuffer()
}

async function main(): Promise<void> {
  const source = await readFile(fileURLToPath(new URL('../../../icons/tray128_blue/logo_tile_128_blue.png', import.meta.url)))
  const directory = fileURLToPath(new URL('../installer/assets/', import.meta.url))
  for (const variant of VARIANTS) {
    await writeFile(`${directory}${variant.file}`, await renderVariant(source, variant))
    process.stdout.write(`wrote ${variant.file}\n`)
  }
  await writeFile(`${directory}uninstaller-sidebar.png`, await renderSidebar(source))
  process.stdout.write('wrote uninstaller-sidebar.png\n')
}

await main()
