import { Bot, Building2, Calculator, Dna, Factory, FileText, Globe2, Handshake, IdCard, Mail, Medal, PlayCircle, Settings, ShieldCheck, Swords, TrendingDown, Users, type LucideIcon } from 'lucide-react'

export interface NavItem { to: string; key: string; icon: LucideIcon; tint: string }

const green = 'bg-green-100 text-green-900'
const gold = 'bg-gold-soft text-gold-dark'
const blue = 'bg-blue-100 text-blue-900'
const rose = 'bg-rose-100 text-rose-800'

/** Every screen, grouped the way a maker thinks about the job. Used by the home tiles, sidebar and menu. */
export const GROUPS: { key: string; items: NavItem[] }[] = [
  { key: 'group.start', items: [
    { to: '/run', key: 'nav.run', icon: PlayCircle, tint: 'bg-green-900 text-white' },
    { to: '/intake', key: 'nav.intake', icon: Factory, tint: gold },
    { to: '/rfq', key: 'nav.rfq', icon: Mail, tint: blue },
  ] },
  { key: 'group.deal', items: [
    { to: '/quote', key: 'nav.quote', icon: Calculator, tint: green },
    { to: '/compliance', key: 'nav.compliance', icon: ShieldCheck, tint: blue },
    { to: '/simulator', key: 'nav.simulator', icon: TrendingDown, tint: rose },
    { to: '/documents', key: 'nav.documents', icon: FileText, tint: gold },
  ] },
  { key: 'group.grow', items: [
    { to: '/dna', key: 'nav.dna', icon: Dna, tint: green },
    { to: '/markets', key: 'nav.markets', icon: Globe2, tint: blue },
    { to: '/buyers', key: 'nav.buyers', icon: Users, tint: gold },
    { to: '/alliance', key: 'nav.alliance', icon: Handshake, tint: green },
    { to: '/roi', key: 'nav.roi', icon: Medal, tint: gold },
  ] },
  { key: 'group.tools', items: [
    { to: '/dojo', key: 'nav.dojo', icon: Swords, tint: rose },
    { to: '/passport', key: 'nav.passport', icon: IdCard, tint: green },
    { to: '/cluster', key: 'nav.cluster', icon: Building2, tint: blue },
    { to: '/settings', key: 'nav.settings', icon: Settings, tint: 'bg-gray-100 text-gray-700' },
  ] },
]

export const AgentIcon = Bot
