import { create } from 'zustand'
import { localStorageSafe } from './api'

export type Lang = 'en' | 'ur' | 'roman'

export interface Explain {
  title: string
  value?: string
  formula?: string
  inputs?: Record<string, unknown>
  provenance?: Provenance
  notes?: string
}

export interface Provenance {
  kind: 'VERIFIED_DOCUMENT' | 'PUBLIC_SOURCE' | 'USER_DECLARED' | 'AI_SUGGESTED' | 'SIMULATED'
  source_title?: string | null
  source_url?: string | null
  retrieved_at?: string | null
  confidence?: number | null
  notes?: string | null
}

interface State {
  lang: Lang
  fontScale: number
  explain: Explain | null
  setLang: (l: Lang) => void
  setFontScale: (n: number) => void
  openExplain: (e: Explain) => void
  closeExplain: () => void
  agentOpen: boolean
  openAgent: () => void
  closeAgent: () => void
}

export const useApp = create<State>((set) => ({
  lang: (localStorageSafe('ec_lang') as Lang) || 'en',
  fontScale: Number(localStorageSafe('ec_fs') || 17),
  explain: null,
  setLang: (lang) => { localStorageSafe('ec_lang', lang); set({ lang }) },
  setFontScale: (fontScale) => { localStorageSafe('ec_fs', String(fontScale)); set({ fontScale }) },
  openExplain: (explain) => set({ explain }),
  closeExplain: () => set({ explain: null }),
  agentOpen: false,
  openAgent: () => set({ agentOpen: true }),
  closeAgent: () => set({ agentOpen: false }),
}))
