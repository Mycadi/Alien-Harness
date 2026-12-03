/** General Settings control for the Windows tray reminder of Sessions that finished or need the user. */
import { useState } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './InteractionAlertsRow.module.css'

/** Accepted preference and ordered mutation supplied by the settings owner. */
export interface InteractionAlertsRowInjected {
  hooks: { interactionAlerts: ObservableSnapshot<boolean> }
  setEnabled(enabled: boolean): Promise<void>
}

/**
 * Render the interaction reminder toggle.
 * @param props - accepted preference, writer and localized copy.
 * @returns the General Settings row.
 */
export function InteractionAlertsRow({ useInteractionAlerts, setEnabled, t }:
  PropsRuntime<'settings.general.group.interaction.item'> & PropsLocale<'settings'> & InjectFace<InteractionAlertsRowInjected>) {
  const enabled = useInteractionAlerts(value => value)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  return <div className={css.row}>
    <div>
      <div className={css.title}>{t('interactionAlerts.title')}</div>
      <div className={css.description}>{t('interactionAlerts.description')}</div>
      {failed && <div role="alert">{t('interactionAlerts.error')}</div>}
    </div>
    <Switch checked={enabled} disabled={busy} label={t('interactionAlerts.title')}
      onChange={(next) => {
        setFailed(false)
        setBusy(true)
        void setEnabled(next).catch(() => { setFailed(true) }).finally(() => { setBusy(false) })
      }} />
  </div>
}
