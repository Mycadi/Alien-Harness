/**
 * Composer control selecting which coding-agent identity the current Session's provider requests present
 * themselves as. The control reads the process catalog for its options and the Session's `agentSimulation`
 * projection for the active mark, and writes through the host `/agent-simulation` command, so the composer
 * and the slash popup share one write path and the pushed projection frame is the one confirmation. A
 * Session that recorded nothing follows the configured default, so the mark comes from the catalog then.
 */
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
// Type-only: pulls the conversation-owned input slots and the standard session projection hook into this program.
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { AgentSimulationCatalogState } from './catalog.ts'
import { NS } from './locales.ts'
import css from './AgentSimulationSelect.module.css'

/** Business face injected by this package's slot registration. */
export interface AgentSimulationSelectInjected {
  hooks: {
    /** One process catalog shared with the bundle setting. */
    agentSimulationCatalog: HostObservable<AgentSimulationCatalogState>
  }
  /** Submit one current-session agent identity through the existing command writer. */
  select: (agent: string) => Promise<boolean>
}

/** Complete props derived from the conversation slot, injected hooks, and locale. */
export type AgentSimulationSelectProps =
  PropsRuntime<'conversation.input.left'>
  & InjectFace<AgentSimulationSelectInjected>
  & PropsLocale<typeof NS>

/**
 * Render the current-session agent identity selector.
 * @param props - the injected catalog hook and writer, and the translator.
 * @returns the composer control, or null while the host serves no catalog or the Session carries no projection.
 */
export function AgentSimulationSelect({
  select, useAgentSimulationCatalog, useProjection, t,
}: AgentSimulationSelectProps) {
  const selection = useProjection('agentSimulation')
  const catalog = useAgentSimulationCatalog(state => state.value)
  const [pick, setPick] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (selection !== undefined && catalog !== null) return
    setOpen(false)
    setPick(null)
  }, [catalog, selection])

  if (selection === undefined || catalog === null) return null

  // An unrecorded Session follows the configured default, which changes
  // without a Session event; the catalog carries it and re-reads on change.
  const effective = selection.recorded ? selection.currentValue : catalog.defaultAgent
  const currentValue = pick !== null && catalog.options.some(option => option.value === pick)
    ? pick : effective
  const current = catalog.options.find(option => option.value === currentValue)
  const currentLabel = current === undefined ? currentValue : current.name
  const busy = pick !== null

  const items: MenuEntry[] = catalog.options.map(option => ({ id: option.value, label: option.name }))

  const submit = (id: string): void => {
    setPick(id)
    void select(id)
      .catch(() => false)
      .then(() => { setPick(null) })
  }

  const choose = (id: string): void => {
    setOpen(false)
    // An unrecorded Session presents the default without holding it, so
    // choosing it records the default as this Session's own identity.
    if (id === effective && selection.recorded) return
    submit(id)
  }

  return (
    <Menu
      open={open}
      items={items}
      selectedId={currentValue}
      onSelect={choose}
      onClose={() => { setOpen(false) }}
      side="top"
      portal
      anchor={
        <button
          type="button"
          className={css.trigger}
          aria-label={t('select.label', { name: currentLabel })}
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={busy}
          onClick={() => { setOpen(!open) }}
        >
          <span className={css.triggerLabel}>{currentLabel}</span>
          <span className={clsx(css.chevron, open && css.chevronOpen)} aria-hidden>
            <IconChevronDownOutlineRegular />
          </span>
        </button>
      }
    />
  )
}
