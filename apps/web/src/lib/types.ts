/* Shapes returned by the API (subset used by the UI). */
export interface TraceStep { key: string; label: string; formula: string; inputs: Record<string, unknown>; value: unknown; unit?: string | null }
export interface WaterfallLine { key: string; label: string; amount: string; kind: string; formula: string }
export interface Concession { key: string; label: string; cost_to_maker_per_unit: string; value_to_buyer: string; ratio: string; explanation: string }
export interface QuoteResult {
  currency: string; evaluated_price: string; quantity: number; waterfall: WaterfallLine[]; variable_cost_per_unit: string; price_rate_total: string
  fixed_costs_per_order: string; landed_cost_per_unit: string; break_even_price: string; margin_per_unit: string; margin_pct: string
  walk_away_price: string; anchor_price: string; min_viable_quantity: number | null; min_viable_quantity_note: string; verdict: string
  concessions: Concession[]; strategies: string[]; trace: TraceStep[]; warnings: string[]
}
export interface Span { start: number; end: number; text: string }
export interface Field { key: string; label: string; value: string | null; normalized: unknown; span: Span | null; confidence: number; extractor: string; provenance: string }
export interface RfqParse {
  fields: Record<string, Field>; missing_questions: string[]; suspicious: { span: Span; reason: string }[]; product_family: string | null
  required_stages: string[]; required_certifications: string[]; optional_certifications: string[]; days_until_deadline: number | null
  extractor_used: string; notes: string[]
}
export interface TrustResult { risk_level: string; score: number; flags: { key: string; label: string; weight: number; evidence: string; explanation: string }[]; safeguards: string[]; disclaimer: string }
export interface SimResult {
  seed: number; runs: number; expected_profit_pkr: number; p10: number; p50: number; p90: number; prob_loss: number; prob_late: number
  peak_cash_gap_p50: number; peak_cash_gap_p90: number; histogram: { from: number; to: number; count: number }[]
  tornado: { factor: string; low_profit: number; high_profit: number; swing: number }[]; cash_timeline: { day: number; p50_cumulative: number; p10_cumulative: number }[]
  base_profit_pkr: number
}
export interface Mitigation { key: string; label: string; why: string; result: SimResult; delta_prob_loss: number; delta_p50: number; delta_peak_gap_p90: number }
export interface ComplianceItem {
  id: string; requirement: string; type: string; text: string; status: string; source_title: string | null; source_url: string | null; last_verified: string | null
  freshness: string; who: string | null; est_cost_pkr: number | null; est_days: number | null; estimate_provenance: string | null; next_action: string; blocks_deal: boolean; depends_on: string[]
}
export interface ComplianceResult {
  product_family: string; market: string; region: string; hs_candidates: { code: string; description: string; confidence: number; note: string }[]
  items: ComplianceItem[]; graph: { nodes: { id: string; label: string; status: string; type: string }[]; edges: { from: string; to: string }[] }; gaps: number; summary: string; disclaimer: string
}
export interface Allocation { factory_id: string; factory_name: string; stage: string; units: number; unit_cost_usd: number; cost_usd: number }
export interface AllianceResult {
  feasible: boolean; solver: string; status: string; partners: string[]; allocations: Allocation[]; total_cost_usd: number; cost_per_unit_usd: number
  coordination_cost_usd: number; bottlenecks: string[]; single_points_of_failure: string[]; payment_split: Record<string, number>; notes: string[]
}
export interface FactorScore { key: string; label: string; value: number; weight: number; contribution: number; explanation: string }
export interface BuyerSignal { id: string; buyer_label: string; region: string; signal_type: string; product_interest: string; quantity: number | null; required_certifications: string[]; indicative_price_usd: number | null; incoterm: string | null; retrieved_at: string; confidence: number; evidence: string; source_url: string | null }
export interface Match { signal: BuyerSignal; match: { buyer_id: string; score: number; factors: FactorScore[]; why: string }; outreach?: string }
export interface StageEvent { type: 'stage'; key: string; label: string; status: 'running' | 'done' | 'failed'; message?: string; finding?: string; ms?: number }
