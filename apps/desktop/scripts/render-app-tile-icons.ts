/**
 * Derive the application tile icons from the designer tray artwork.
 *
 * The tray ships one alien bitmap per display scale on a navy rounded tile
 * (`icons/tray128_blue/tray-128.png` and its smaller siblings). The application
 * window, its taskbar grouping, and the installer all present that same mark, so
 * this script redraws the tile at 1024 px from the tray geometry instead of the
 * older white-tile artwork: navy #102A5C rounded square, the white alien glyph,
 * and the tile's rounded corners kept transparent for taskbar and shell masks.
 *
 * Outputs, all written beside this script's `resources/` directory:
 *   - icon-windows.png  application/installer icon (transparent rounded corners)
 *   - icon.png          packaged window icon (`resources/icon.png`)
 *   - icon-macos.png    macOS bundle icon (full square with rounded tile)
 *
 * Run from `apps/desktop`: `pnpm run render:app-tile-icons`.
 * @module render-app-tile-icons
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

/** Navy tile fill sampled from the designer tray bitmaps. */
const TILE_FILL = { r: 0x10, g: 0x2a, b: 0x5c } as const

/** Alien glyph fill on the tile. */
const GLYPH_FILL = '#ffffff'

/** Square edge of the generated application icons. */
const EDGE = 1024

/**
 * Glyph footprint measured from `tray-128.png`: the white alien spans 84 of the
 * 128 px tile, inset 22 px on every side. Both are kept as fractions of the edge
 * so every render density matches the tray's proportions.
 */
const STEPS = 8
const GLYPH_EDGE_RATIO = 84 / 128
const GLYPH_INSET_RATIO = 22 / 128

/**
 * Build the alien glyph as one SVG path in an 8-unit viewBox.
 * @returns SVG path data for the white alien silhouette.
 */
function glyphPath(): string {
  return [
    'M2 0h4v1H2z', 'M1 1h6v1H1z', 'M0 2h8v1H0z',
    'M0 3h1v2H0z', 'M3 3h2v2H3z', 'M7 3h1v2H7z',
    'M0 5h8v1H0z', 'M1 6h6v1H1z', 'M2 7h1v1H2z', 'M5 7h1v1H5z',
  ].join('')
}

/**
 * Render one square tile at the requested edge with transparent rounded corners.
 * @param edge - Output edge in pixels.
 * @param radiusRatio - Corner radius as a fraction of the edge.
 * @returns PNG bytes.
 */
async function renderTile(edge: number, radiusRatio: number): Promise<Buffer> {
  const radius = Math.round(edge * radiusRatio)
  // Map the 8-unit glyph onto the same edge:inset proportion the tray bitmaps use.
  const innerEdge = Math.round(edge * GLYPH_EDGE_RATIO)
  const inset = Math.round(edge * GLYPH_INSET_RATIO)
  const glyph = glyphPath()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${edge}" height="${edge}" viewBox="0 0 ${edge} ${edge}">`
    + `<rect width="${edge}" height="${edge}" rx="${radius}" ry="${radius}" fill="rgb(${TILE_FILL.r},${TILE_FILL.g},${TILE_FILL.b})"/>`
    + `<g transform="translate(${inset} ${inset}) scale(${innerEdge / STEPS})" shape-rendering="crispEdges">`
    + `<path d="${glyph}" fill="${GLYPH_FILL}"/>`
    + '</g></svg>'
  return sharp(Buffer.from(svg)).png().toBuffer()
}

async function main(): Promise<void> {
  const out = (name: string): string => fileURLToPath(new URL(`../resources/${name}`, import.meta.url))
  const windows = await renderTile(EDGE, 192 / 1024)
  const macos = await renderTile(EDGE, 230 / 1024)
  await mkdir(fileURLToPath(new URL('../resources', import.meta.url)), { recursive: true })
  await writeFile(out('icon-windows.png'), windows)
  await writeFile(out('icon.png'), windows)
  await writeFile(out('icon-macos.png'), macos)
  process.stdout.write(`rendered app tile icons at ${String(EDGE)}px\n`)
}

await main()
