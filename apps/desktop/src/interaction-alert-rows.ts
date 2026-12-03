/** Validates product-published tray rows at the IPC boundary; shell state stays typed afterwards. */
import type { DesktopInteractionAlertRow, DesktopInteractionAlertState } from '@deepseek-ai/dsh-client-ui-settings-general/types'
import { INTERACTION_ALERT_ROW_LIMIT } from './interaction-alerts.ts'

const STATES: ReadonlySet<string> = new Set<DesktopInteractionAlertState>(['completed', 'waiting-input', 'needs-approval', 'failed'])
const ID_LENGTH = 200
const TITLE_LENGTH = 500
const PAYLOAD_LIMIT = 64

/**
 * @param value - Untrusted `interaction-alerts-publish` payload.
 * @param limit - Rows kept after dropping duplicates.
 * @returns Validated rows, or undefined when the payload cannot be understood.
 */
export function parseInteractionAlertRows(
  value: unknown, limit = INTERACTION_ALERT_ROW_LIMIT,
): readonly DesktopInteractionAlertRow[] | undefined {
  if (!Array.isArray(value) || value.length > PAYLOAD_LIMIT) return undefined
  const rows: DesktopInteractionAlertRow[] = []
  const seen = new Set<string>()
  for (const entry of value as unknown[]) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return undefined
    const { id, title, state } = entry as Record<string, unknown>
    if (typeof id !== 'string' || id === '' || id.length > ID_LENGTH) return undefined
    if (typeof title !== 'string' || title.length > TITLE_LENGTH) return undefined
    if (typeof state !== 'string' || !STATES.has(state)) return undefined
    if (seen.has(id)) continue
    seen.add(id)
    if (rows.length < limit) rows.push({ id, title, state: state as DesktopInteractionAlertState })
  }
  return rows
}
