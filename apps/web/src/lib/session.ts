/* The maker's own factory profile and current buyer inquiry.
   Both stay in this browser; they are sent with each request and not stored on the server for guests. */

export interface FactoryInput {
  name: string; city: string; workers: number; product_family: string; product_description: string
  monthly_capacity_units: number; committed_units_per_month: number; lead_time_days_min: number
  process_stages: string[]; materials_available: string[]; machinery: string[]
  certifications: { code: string; name: string; expiry: string | null }[]
  bom: { name: string; qty_per_unit: string; unit_price_pkr: string }[]
  labour: { name: string; minutes_per_unit: string; wage_pkr_per_minute: string }[]
  packaging_pkr_per_unit: string; overhead_pct_of_direct: string; waste_pct: string; fx_pkr_per_usd: string
}

export interface ActiveRfq { text: string; sender: string }

function read<T>(key: string): T | null {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : null } catch { return null }
}
function write(key: string, value: unknown) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage may be blocked */ }
}

let profile: FactoryInput | null = read<FactoryInput>('ec_profile')
let rfq: ActiveRfq | null = read<ActiveRfq>('ec_rfq')

export const getProfile = () => profile
export const setProfile = (p: FactoryInput | null) => { profile = p; write('ec_profile', p) }
export const getRfq = () => rfq
export const setRfq = (r: ActiveRfq | null) => { rfq = r; write('ec_rfq', r) }

/** base64 of the UTF-8 JSON (profile names may contain Urdu). */
export function profileHeaders(): Record<string, string> {
  if (!profile) return {}
  const bytes = new TextEncoder().encode(JSON.stringify(profile))
  return { 'X-Factory-Profile': btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')) }
}

/** Body fields that point endpoints at the maker's own inquiry, else the demo RFQ. */
export const rfqBody = (): { rfq_id: string; rfq_text?: string } => ({ rfq_id: 'rfq-nordfeld', ...(rfq ? { rfq_text: rfq.text } : {}) })

export const STAGE_OPTIONS = ['panel cutting', 'screen printing', 'hand stitching', 'machine stitching', 'bladder insertion', 'thermal bonding', 'inflation testing', 'leather cutting', 'glove stitching', 'latex palm bonding', 'forging', 'grinding', 'polishing', 'packing']
export const CERT_OPTIONS: [string, string][] = [['ISO9001', 'ISO 9001 quality management'], ['BSCI', 'amfori BSCI social audit'], ['SMETA', 'SMETA social audit'], ['FIFA_QUALITY', 'FIFA Quality mark'], ['ISO13485', 'ISO 13485 medical devices'], ['CE_MDR', 'CE marking (MDR)'], ['REACH', 'REACH compliance']]

export const PRESETS: { label: string; value: FactoryInput }[] = [
  {
    label: 'Football workshop (sample)',
    value: {
      name: 'My Sports Works', city: 'Sialkot', workers: 40, product_family: 'footballs', product_description: 'Hand-stitched PU match and training footballs, size 3-5, custom logo printing',
      monthly_capacity_units: 4500, committed_units_per_month: 1000, lead_time_days_min: 35,
      process_stages: ['panel cutting', 'screen printing', 'hand stitching', 'bladder insertion', 'inflation testing', 'packing'],
      materials_available: ['PU synthetic leather', 'latex bladder', 'butyl bladder'], machinery: ['cutting press', 'screen printing table', 'air compressor'],
      certifications: [{ code: 'ISO9001', name: 'ISO 9001 quality management', expiry: null }],
      bom: [{ name: 'PU synthetic leather (sq ft)', qty_per_unit: '1.6', unit_price_pkr: '260' }, { name: 'Lining and thread', qty_per_unit: '1', unit_price_pkr: '225' }, { name: 'Latex bladder', qty_per_unit: '1', unit_price_pkr: '450' }],
      labour: [{ name: 'Cutting, printing, testing', minutes_per_unit: '18', wage_pkr_per_minute: '4' }, { name: 'Hand stitching', minutes_per_unit: '150', wage_pkr_per_minute: '3.2' }],
      packaging_pkr_per_unit: '45', overhead_pct_of_direct: '0.12', waste_pct: '0.06', fx_pkr_per_usd: '280',
    },
  },
  {
    label: 'Surgical instruments (sample)',
    value: {
      name: 'My Surgical Works', city: 'Sialkot', workers: 25, product_family: 'surgical instruments', product_description: 'Reusable stainless steel surgical scissors and forceps',
      monthly_capacity_units: 8000, committed_units_per_month: 2000, lead_time_days_min: 40,
      process_stages: ['forging', 'grinding', 'polishing', 'packing'], materials_available: ['stainless steel'], machinery: ['forging hammer', 'grinding wheels', 'polishing motors'],
      certifications: [{ code: 'ISO9001', name: 'ISO 9001 quality management', expiry: null }],
      bom: [{ name: 'Stainless steel blank', qty_per_unit: '1', unit_price_pkr: '260' }, { name: 'Consumables', qty_per_unit: '1', unit_price_pkr: '40' }],
      labour: [{ name: 'Forging and grinding', minutes_per_unit: '25', wage_pkr_per_minute: '4' }, { name: 'Polishing and inspection', minutes_per_unit: '20', wage_pkr_per_minute: '4' }],
      packaging_pkr_per_unit: '15', overhead_pct_of_direct: '0.15', waste_pct: '0.04', fx_pkr_per_usd: '280',
    },
  },
]
