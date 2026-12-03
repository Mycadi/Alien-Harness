/** One shell-owned tray reminder preference shared by every Settings view. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { DesktopInteractionAlertsBridge } from '../types.ts'

/** Client observation of the Desktop preference; the shell owns persistence and the tray. */
export class DesktopInteractionAlertsSource {
  /** Whether the tray reminder is enabled; false until the shell answers. */
  readonly enabled = createSnapshotStore(false)
  private live = true
  private revision = 0
  private readonly unsubscribe: () => void

  /** @param bridge - Isolated shell API, present only in Windows Desktop. */
  constructor(private readonly bridge: DesktopInteractionAlertsBridge) {
    this.unsubscribe = bridge.subscribe((state) => {
      if (!this.live) return
      this.revision++
      this.enabled.set(state.enabled)
    })
    void bridge.get().then((state) => {
      if (this.live && this.revision === 0) this.enabled.set(state.enabled)
    }, () => {
      // The row keeps showing the reminder as off; the next explicit change reports its own failure.
    })
  }

  /**
   * Persist an explicit choice.
   * @param enabled - Requested preference.
   * @returns After the shell confirms the saved value; rejects when the shell could not save it.
   */
  async setEnabled(enabled: boolean): Promise<void> {
    const state = await this.bridge.set(enabled)
    if (!this.live) return
    this.revision++
    this.enabled.set(state.enabled)
  }

  /** Detach the shell subscription and ignore late IPC responses. */
  dispose(): void { this.live = false; this.unsubscribe() }
}
