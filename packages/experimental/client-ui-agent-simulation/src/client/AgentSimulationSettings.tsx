/**
 * Bundle details: the default agent identity new Sessions start with. Current-session switches remain on the
 * composer selector, which writes the Session log instead of this setting.
 */
import { useEffect, useState } from 'react'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AgentSimulationSettingsState } from './settings-store.ts'
import { NS } from './locales.ts'
import css from './AgentSimulationSettings.module.css'

/** Registration-side business face for the host-backed default identity. */
export interface AgentSimulationSettingsInjected {
  hooks: {
    /** Default-identity snapshot bound by the renderer as useAgentSimulation. */
    agentSimulation: SnapshotStore<AgentSimulationSettingsState>
  }
  /** Load the catalog and descriptor when the section first renders. */
  load: () => Promise<void>
  /** Persist one advertised agent as the default for Sessions created later. */
  select: (agent: string) => Promise<void>
}

/** Full component props. */
export type AgentSimulationSettingsProps =
  InjectFace<AgentSimulationSettingsInjected>
  & PropsLocale<typeof NS>

/**
 * Render the default agent identity section of the bundle's details.
 * @param props - the injected state hook and verbs, and the translator.
 * @returns the default selector, or null when the host does not expose the plugin's settings.
 */
export function AgentSimulationSettings({ load, select, useAgentSimulation, t }: AgentSimulationSettingsProps) {
  const state = useAgentSimulation(snapshot => snapshot)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (state.writable && state.status !== 'unavailable') return
    setOpen(false)
  }, [state.status, state.writable])

  if (state.status === 'unavailable') return null
  const selected = state.options.find(option => option.id === state.currentValue)
  const busy = state.status === 'loading' || state.status === 'saving'
  const label = selected !== undefined ? selected.label : (busy ? t('settings.loading') : t('settings.unavailable'))
  const description = state.error ?? t('settings.description')

  return (
    <div className={css.row}>
      <div className={css.rowText}>
        <div className={css.title}>{t('settings.title')}</div>
        <div className={css.desc} role={state.error === null ? undefined : 'alert'}>{description}</div>
      </div>
      <Menu
        open={open}
        onClose={() => { setOpen(false) }}
        items={state.options.map(option => ({ id: option.id, label: option.label }))}
        selectedId={state.currentValue}
        onSelect={(id) => {
          setOpen(false)
          if (id === state.currentValue) return
          void select(id)
        }}
        align="end"
        portal
        anchor={(
          <button
            type="button"
            className={css.selector}
            aria-haspopup="menu"
            aria-expanded={open}
            disabled={busy || !state.writable || state.options.length === 0}
            onClick={() => { setOpen(value => !value) }}
          >
            {label}
            <IconChevronDownOutlineRegular className={css.chevron} />
          </button>
        )}
      />
    </div>
  )
}
