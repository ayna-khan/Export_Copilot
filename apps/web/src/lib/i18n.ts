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
  'nav.cluster': 'کلسٹر معلومات',
  'demo.banner.own': 'آپ کی فیکٹری کی معلومات استعمال ہو رہی ہیں۔ خریدار، منڈیوں کے اسکور اور شراکت دار فرضی ہیں۔',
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
  'nav.cluster': 'Cluster Intelligence',
  'demo.banner.own': 'Using your factory profile. Buyers, market scores and partner workshops are still SIMULATED demo data.',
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

/** Plain-Urdu page summaries (to be reviewed by a native speaker). */
export const PAGE_UR: Record<string, string> = {
  '/run': 'ایک بٹن: آپ کی فیکٹری اور خریدار کی ای میل سے منڈی، قیمت، تقاضے، خطرہ اور دستاویزات تک۔',
  '/dna': 'آپ کی فیکٹری آج کیا بنا سکتی ہے، اور ایک قدم آگے کیا ممکن ہے۔',
  '/markets': 'آپ کے مال کے لیے بہترین منڈیاں، اور ہر درجے کی وجہ۔',
  '/buyers': 'وہ خریدار جنہیں آپ کی مصنوعات چاہئیں۔',
  '/rfq': 'خریدار کا پیغام یہاں ڈالیں۔ ہم ہر شرط نکال کر بتائیں گے کہ آپ یہ آرڈر کر سکتے ہیں یا نہیں۔',
  '/quote': 'خریدار کی قیمت سے الٹا حساب: لاگت، منافع اور وہ کم از کم قیمت جس سے نیچے نہ جائیں۔',
  '/compliance': 'کون سے سرٹیفکیٹ اور کاغذات چاہئیں۔ کسٹم بروکر سے تصدیق ضرور کریں۔',
  '/simulator': 'ہاں کہنے سے پہلے دیکھیں کہ سودے میں کیا غلط ہو سکتا ہے۔',
  '/alliance': 'بڑا آرڈر چند چھوٹی فیکٹریاں مل کر پورا کر سکتی ہیں۔',
  '/dojo': 'اصل بات چیت سے پہلے قیمت پر مذاکرات کی مشق کریں۔',
  '/passport': 'آپ کی فیکٹری کی قابلِ تصدیق پہچان۔',
  '/documents': 'کوٹیشن اور واٹس ایپ خلاصہ تیار کریں۔',
  '/roi': 'کون سا سرٹیفکیٹ سب سے زیادہ فائدہ دے گا۔',
  '/intake': 'اپنی فیکٹری بتائیں: بول کر، تصویر سے یا فارم بھر کر۔',
  '/cluster': 'چیمبر آف کامرس کے لیے مجموعی تصویر، کسی فیکٹری کا نام ظاہر کیے بغیر۔',
}
