/** Locale-owned copy for the agent-simulation composer selector and bundle setting. */
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'

/** Dictionary namespace for every agent-simulation control. */
export const NS = 'agent-simulation'

/** Chinese dictionary and key source. */
export const zh = {
  'select.label': 'Agent 模拟，当前：{name}',
  'select.unavailable': 'Agent 模拟不可用',
  'settings.title': 'Agent 模拟',
  'settings.description': '选择新会话默认的 Agent 身份',
  'settings.loading': '加载中',
  'settings.unavailable': '不可用',
  'settings.failed': '默认身份没有保存，请稍后再试',
}

/** Every dictionary key. */
export type AgentSimulationKey = keyof typeof zh

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Agent-simulation composer selector and bundle setting. */
    'agent-simulation': AgentSimulationKey
  }
}

/** English dictionary with the same complete key set. */
export const en = {
  'select.label': 'Agent simulation, current: {name}',
  'select.unavailable': 'Agent simulation is unavailable',
  'settings.title': 'Agent simulation',
  'settings.description': 'Choose the default agent identity for new sessions',
  'settings.loading': 'Loading',
  'settings.unavailable': 'Unavailable',
  'settings.failed': 'The default identity was not saved. Try again in a moment',
} satisfies Record<AgentSimulationKey, string>

/** Japanese copy, checked against the Chinese keys. */
export const ja = {
  'select.label': 'Agent シミュレーション、現在: {name}',
  'select.unavailable': 'Agent シミュレーションは利用できません',
  'settings.title': 'Agent シミュレーション',
  'settings.description': '新しいセッションのデフォルトの Agent 身份を選択',
  'settings.loading': '読み込み中',
  'settings.unavailable': '利用不可',
  'settings.failed': 'デフォルトの身份が保存されませんでした。しばらくしてからもう一度お試しください',
} satisfies Record<AgentSimulationKey, string>

/** Spanish copy, checked against the Chinese keys. */
export const es = {
  'select.label': 'Simulación de agente, actual: {name}',
  'select.unavailable': 'La simulación de agente no está disponible',
  'settings.title': 'Simulación de agente',
  'settings.description': 'Elija la identidad de agente predeterminada para las nuevas sesiones',
  'settings.loading': 'Cargando',
  'settings.unavailable': 'No disponible',
  'settings.failed': 'La identidad predeterminada no se guardó. Inténtelo de nuevo en un momento',
} satisfies Record<AgentSimulationKey, string>

/** French copy, checked against the Chinese keys. */
export const fr = {
  'select.label': "Simulation d'agent, actuel : {name}",
  'select.unavailable': "La simulation d'agent est indisponible",
  'settings.title': "Simulation d'agent",
  'settings.description': "Choisissez l'identité d'agent par défaut pour les nouvelles sessions",
  'settings.loading': 'Chargement',
  'settings.unavailable': 'Indisponible',
  'settings.failed': "L'identité par défaut n'a pas été enregistrée. Réessayez dans un instant",
} satisfies Record<AgentSimulationKey, string>

/** German copy, checked against the Chinese keys. */
export const de = {
  'select.label': 'Agent-Simulation, aktuell: {name}',
  'select.unavailable': 'Agent-Simulation ist nicht verfügbar',
  'settings.title': 'Agent-Simulation',
  'settings.description': 'Wählen Sie die Standard-Agent-Identität für neue Sitzungen',
  'settings.loading': 'Laden',
  'settings.unavailable': 'Nicht verfügbar',
  'settings.failed': 'Die Standardidentität wurde nicht gespeichert. Versuchen Sie es gleich noch einmal',
} satisfies Record<AgentSimulationKey, string>

/** Russian copy, checked against the Chinese keys. */
export const ru = {
  'select.label': 'Симуляция агента, сейчас: {name}',
  'select.unavailable': 'Симуляция агента недоступна',
  'settings.title': 'Симуляция агента',
  'settings.description': 'Выберите идентичность агента по умолчанию для новых сеансов',
  'settings.loading': 'Загрузка',
  'settings.unavailable': 'Недоступно',
  'settings.failed': 'Идентичность по умолчанию не сохранена. Повторите попытку через мгновение',
} satisfies Record<AgentSimulationKey, string>

/** Portuguese copy, checked against the Chinese keys. */
export const pt = {
  'select.label': 'Simulação de agente, atual: {name}',
  'select.unavailable': 'A simulação de agente está indisponível',
  'settings.title': 'Simulação de agente',
  'settings.description': 'Escolha a identidade de agente padrão para novas sessões',
  'settings.loading': 'Carregando',
  'settings.unavailable': 'Indisponível',
  'settings.failed': 'A identidade padrão não foi guardada. Tente novamente daqui a pouco',
} satisfies Record<AgentSimulationKey, string>
