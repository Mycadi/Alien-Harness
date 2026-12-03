/** Windows system tray: the always-present way back to a hidden window, its reminder flash, and the explicit quit entry. */

import { Menu, nativeImage, Tray, type NativeImage, type Rectangle } from 'electron'
import type { DesktopLocale } from './locale.ts'

/** Half-period of the reminder flash; one full on/off cycle stays perceptible without distracting. */
export const TRAY_ATTENTION_FLASH_MS = 600

/** Attention badge bitmap edge; the tray draws the icon at 16 logical pixels. */
const ATTENTION_EDGE = 16
/** Badge circle: centered near the lower-right corner so it reads as a notification dot. */
const ATTENTION_CENTER = 11.5
const ATTENTION_RADIUS = 3.4

/** Main-process actions the tray triggers; both run the same paths as the window and application menu. */
export interface DesktopTrayOptions {
  /** Multi-size ICO rendered by `scripts/render-tray-icon.ts`; Windows picks the bitmap for the display scale. */
  readonly iconPath: string
  readonly locale: () => DesktopLocale
  /** Show and focus the primary window. */
  readonly open: () => void
  /** Left click on the icon; defaults to `open`. */
  readonly click?: () => void
  /** Request quit through the same confirmation as every other quit entry. */
  readonly quit: () => void
  /** Pointer entered or left the icon; the hover popup opens and closes through it. */
  readonly hover?: { enter(): void; leave(): void }
}

/**
 * Draw the reminder badge: an orange dot composited over the tray glyph.
 * @param image - Loaded tray icon.
 * @returns A 16 px bitmap with the dot, or undefined when the icon cannot be read.
 */
function attentionIcon(image: NativeImage): NativeImage | undefined {
  try {
    if (image.isEmpty()) return undefined
    const bitmap = image.resize({ width: ATTENTION_EDGE, height: ATTENTION_EDGE }).toBitmap()
    if (bitmap.length !== ATTENTION_EDGE * ATTENTION_EDGE * 4) return undefined
    for (let y = 0; y < ATTENTION_EDGE; y++) {
      for (let x = 0; x < ATTENTION_EDGE; x++) {
        const dx = x + 0.5 - ATTENTION_CENTER
        const dy = y + 0.5 - ATTENTION_CENTER
        if (dx * dx + dy * dy > ATTENTION_RADIUS * ATTENTION_RADIUS) continue
        const at = (y * ATTENTION_EDGE + x) * 4
        // Electron bitmaps are BGRA; this is opaque orange (R 255, G 159, B 10).
        bitmap[at] = 0x0a
        bitmap[at + 1] = 0x9f
        bitmap[at + 2] = 0xff
        bitmap[at + 3] = 0xff
      }
    }
    return nativeImage.createFromBitmap(bitmap, { width: ATTENTION_EDGE, height: ATTENTION_EDGE })
  } catch (error) {
    console.warn('desktop tray: attention icon unavailable', error)
    return undefined
  }
}

/** Tray icon present for the whole run, not only while the window is hidden. */
export class DesktopTray {
  private tray: Tray | undefined
  private readonly normalImage: NativeImage
  private readonly attentionImage: NativeImage | undefined
  private flash: ReturnType<typeof setInterval> | undefined
  private attentionActive = false

  /** @param options - Icon path, locale reader, open, quit, and hover actions. */
  constructor(private readonly options: DesktopTrayOptions) {
    const image = nativeImage.createFromPath(options.iconPath)
    const tray = new Tray(image)
    this.tray = tray
    this.normalImage = image
    this.attentionImage = attentionIcon(image)
    tray.on('click', () => { (options.click ?? options.open)() })
    tray.on('mouse-enter', () => { options.hover?.enter() })
    tray.on('mouse-leave', () => { options.hover?.leave() })
    this.relabel()
  }

  /** Rebuild the tooltip and context menu in the current locale. */
  relabel(): void {
    const tray = this.tray
    if (tray === undefined) return
    const { messages } = this.options.locale()
    // The hover popup lists what needs attention, so the floating application name stays off while flashing.
    tray.setToolTip(this.attentionActive ? '' : messages.aboutProduct)
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: messages.openApplication, click: () => { this.options.open() } },
      { type: 'separator' },
      { label: messages.quitApplication, click: () => { this.options.quit() } },
    ]))
  }

  /**
   * Alternate the icon with and without its dot until cleared, so the tray draws attention to new rows. The tooltip is empty meanwhile.
   * @param active - Whether any undismissed interaction reminder is pending.
   */
  setAttention(active: boolean): void {
    if (this.attentionActive === active) return
    this.attentionActive = active
    this.relabel()
    const tray = this.tray
    if (tray === undefined) return
    if (!active) {
      this.stopFlash()
      tray.setImage(this.normalImage)
      return
    }
    const attention = this.attentionImage
    if (attention === undefined) return
    let shown = true
    tray.setImage(attention)
    this.flash = setInterval(() => {
      shown = !shown
      tray.setImage(shown ? attention : this.normalImage)
    }, TRAY_ATTENTION_FLASH_MS)
  }

  /**
   * Screen-space icon bounds, used to place the hover popup above the taskbar.
   * @returns The icon rectangle, or undefined once disposed.
   */
  getBounds(): Rectangle | undefined {
    return this.tray?.getBounds()
  }

  /** Remove the icon; called once the quit is confirmed so no dead icon outlives the process. */
  dispose(): void {
    const tray = this.tray
    this.tray = undefined
    this.stopFlash()
    tray?.destroy()
  }

  private stopFlash(): void {
    if (this.flash !== undefined) clearInterval(this.flash)
    this.flash = undefined
  }
}
