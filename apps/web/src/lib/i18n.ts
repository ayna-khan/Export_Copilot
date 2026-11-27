import { useApp } from './store'

// Urdu strings — to be reviewed by a native speaker before production.
const UR: Record<string, string> = {
  'nav.run': 'ریورس انجینئرنگ رن',
  'nav.dna': 'ایکسپورٹ ڈی این اے',
  'nav.markets': 'منڈیاں',
  'nav.buyers': 'خریدار',
  'nav.rfq': 'خریدار کی ای میل',
  'nav.quote': 'قیمت',
  'nav.compliance': 'تقاضے',
  'nav.simulator': 'خطرہ',
  'nav.alliance': 'فیکٹری اتحاد',
  'nav.dojo': 'مذاکرات کی مشق',
  'nav.passport': 'ایکسپورٹ پاسپورٹ',
  'nav.documents': 'دستاویزات',
  'nav.roi': 'سرٹیفکیٹ منافع',
  'nav.settings': 'ترتیبات',
  'nav.intake': 'اپنی فیکٹری بتائیں',
  'hero.title': 'پاکستان میں بنا۔ دنیا میں بِکا۔',
  'hero.tagline': 'آپ کی فیکٹری مقامی ہے، آپ کے مواقع نہیں۔',
  'hero.cta': 'سیالکوٹ ڈیمو چلائیں',
  'demo.banner': 'ڈیمو ڈیٹا: فیکٹری، خریدار اور شراکت دار فرضی ہیں۔',
  'run.start': 'رن شروع کریں',
  'explain.simple': 'آسان الفاظ میں سمجھائیں',
  'decision': 'فیصلہ',
}

const EN: Record<string, string> = {
  'nav.run': 'Reverse Engineering Run',
  'nav.dna': 'Export DNA',
  'nav.markets': 'Opportunity Map',
  'nav.buyers': 'Buyer Radar',
  'nav.rfq': 'RFQ Translator',
  'nav.quote': 'ReverseQuote',
  'nav.compliance': 'Compliance Radar',
  'nav.simulator': 'Deal Simulator',
  'nav.alliance': 'Alliance Builder',
  'nav.dojo': 'Negotiation Dojo',
  'nav.passport': 'Export Passport',
  'nav.documents': 'Documents',
  'nav.roi': 'Certification ROI',
  'nav.settings': 'Settings & Privacy',
  'nav.intake': 'Tell us about your factory',
  'hero.title': 'Made in Pakistan. Sold to the world.',
  'hero.tagline': "Your factory is local. Your opportunities aren't.",
  'hero.cta': 'Try the Sialkot demo',
  'demo.banner': 'Demo data: the factory, buyers, partners and market scores on screen are SIMULATED.',
  'run.start': 'Start the run',
  'explain.simple': 'Explain in simple words',
  'decision': 'Decision',
}

export function useT() {
  const lang = useApp((s) => s.lang)
  return (key: string) => (lang === 'ur' ? UR[key] ?? EN[key] : EN[key]) ?? key
}

export const URDU_TAGLINE = 'آپ کی فیکٹری مقامی ہے، آپ کے مواقع نہیں۔'
