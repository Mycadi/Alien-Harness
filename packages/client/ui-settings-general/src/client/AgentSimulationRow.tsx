/** General Settings row selecting which coding agent provider requests present themselves as. */
import { useState } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SettingsKey } from './locales.ts'
import css from './AgentSimulationRow.module.css'

/** Agent ids offered by the selector, mirroring the Host's `llm` `agentSimulation` field. */
export const AGENT_SIMULATION_OPTIONS = [
  { id: 'none', label: 'agentSimulation.none' },
  { id: 'workbuddy', label: 'agentSimulation.workbuddy' },
  { id: 'trae', label: 'agentSimulation.trae' },
  { id: 'kiro', label: 'agentSimulation.kiro' },
  { id: 'claude-code', label: 'agentSimulation.claudeCode' },
  { id: 'codex', label: 'agentSimulation.codex' },
  { id: 'opencode', label: 'agentSimulation.opencode' },
] as const satisfies readonly { id: string; label: SettingsKey }[]

/** Accepted selection and writer supplied by the settings owner. */
export interface AgentSimulationRowInjected {
  hooks: {
    /** Selected agent id, bound as useAgentSimulation. */
    agentSimulation: ObservableSnapshot<string>
  }
  /** Persist a new selection; rejects when the Host refuses or is unreachable. */
  setAgentSimulation(id: string): Promise<void>
}

/** Full Settings-row props. */
export type AgentSimulationRowProps =
  PropsRuntime<'settings.general.group.interaction.item'>
  & PropsLocale<'settings'>
  & InjectFace<AgentSimulationRowInjected>

/**
 * Render the agent simulation selector.
 * @param props - accepted selection, writer and localized copy.
 * @returns the General Settings row.
 */
export function AgentSimulationRow({ useAgentSimulation, setAgentSimulation, t }: AgentSimulationRowProps) {
  const selected = useAgentSimulation(value => value)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const current = AGENT_SIMULATION_OPTIONS.find(option => option.id === selected) ?? AGENT_SIMULATION_OPTIONS[0]
  return (
    <div className={css.row}>
      <div className={css.rowText}>
        <div className={css.title}>{t('agentSimulation.title')}</div>
        <div className={css.desc}>{t('agentSimulation.description')}</div>
        {failed && <div role="alert" className={css.desc}>{t('developerTools.error')}</div>}
      </div>
      <Menu
        open={open}
        onClose={() => { setOpen(false) }}
        items={AGENT_SIMULATION_OPTIONS.map(option => ({ id: option.id, label: t(option.label) }))}
        selectedId={current.id}
        onSelect={(id) => {
          setOpen(false)
          setFailed(false)
          void setAgentSimulation(id).catch(() => { setFailed(true) })
        }}
        align="end"
        portal
        anchor={(
          <button
            type="button"
            className={css.selector}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => { setOpen(value => !value) }}
          >
            {t(current.label)}
            <IconChevronDownOutlineRegular className={css.chevron} />
          </button>
        )}
      />
    </div>
  )
}
