import { useApp, type Lang } from './store'

/* Interface strings in English, Urdu and Roman Urdu. Urdu text to be reviewed by a native speaker. */
type Triple = [en: string, ur: string, roman: string]

const S: Record<string, Triple> = {
  'nav.home': ['Home', 'ہوم', 'Home'],
  'nav.run': ['Full check', 'مکمل جانچ', 'Mukammal jaanch'],
  'nav.dna': ['My strengths', 'میری صلاحیت', 'Meri salahiyat'],
  'nav.markets': ['Markets', 'منڈیاں', 'Mandiyan'],
  'nav.buyers': ['Buyers', 'خریدار', 'Khareedar'],
  'nav.rfq': ['Buyer email', 'خریدار کی ای میل', 'Khareedar ki email'],
  'nav.quote': ['Price', 'قیمت', 'Qeemat'],
  'nav.compliance': ['Certificates', 'سرٹیفکیٹ', 'Certificate'],
  'nav.simulator': ['Risk', 'خطرہ', 'Khatra'],
  'nav.alliance': ['Partners', 'شراکت دار', 'Shirakat daar'],
  'nav.dojo': ['Bargain practice', 'مذاکرات کی مشق', 'Mol tol ki mashq'],
  'nav.passport': ['Passport', 'ایکسپورٹ پاسپورٹ', 'Export passport'],
  'nav.documents': ['Documents', 'دستاویزات', 'Kaghazat'],
  'nav.roi': ['Which certificate?', 'کون سا سرٹیفکیٹ؟', 'Kaunsa certificate?'],
  'nav.intake': ['My factory', 'میری فیکٹری', 'Meri factory'],
  'nav.cluster': ['Chamber view', 'چیمبر کا منظر', 'Chamber view'],
  'nav.settings': ['Settings', 'ترتیبات', 'Settings'],
  'nav.menu': ['Menu', 'مینو', 'Menu'],
  'nav.voice': ['Ask', 'پوچھیں', 'Poochein'],
  'group.start': ['Start here', 'یہاں سے شروع کریں', 'Yahan se shuru karein'],
  'group.deal': ['Check a deal', 'سودا پرکھیں', 'Sauda parkhein'],
  'group.grow': ['Grow exports', 'برآمدات بڑھائیں', 'Export barhayein'],
  'group.tools': ['Tools', 'اوزار', 'Tools'],
  'hero.title': ['Made in Pakistan. Sold to the world.', 'پاکستان میں بنا۔ دنیا میں بِکا۔', 'Pakistan mein bana. Duniya mein bika.'],
  'hero.tagline': ["Your factory is local. Your opportunities aren't.", 'آپ کی فیکٹری مقامی ہے، آپ کے مواقع نہیں۔', 'Aap ki factory local hai, aap ke mauqe nahi.'],
  'hero.cta': ['Try the Sialkot demo', 'سیالکوٹ ڈیمو چلائیں', 'Sialkot demo chalayein'],
  'hero.ask': ['Ask by voice', 'بول کر پوچھیں', 'Bol kar poochein'],
  'demo.banner': ['Demo data: simulated', 'ڈیمو ڈیٹا: فرضی', 'Demo data: farzi'],
  'demo.banner.own': ['Your factory · buyers and markets are simulated', 'آپ کی فیکٹری · خریدار اور منڈیاں فرضی ہیں', 'Aap ki factory · khareedar aur mandiyan farzi hain'],
  'info': ['What is this?', 'یہ کیا ہے؟', 'Yeh kya hai?'],
  'footer': ['Decision support, not legal or customs advice.', 'یہ صرف رہنمائی ہے، قانونی یا کسٹم مشورہ نہیں۔', 'Yeh sirf rehnumai hai, qanooni ya customs mashwara nahi.'],
  'agent.title': ['Voice assistant', 'آواز والا مددگار', 'Voice assistant'],
  'agent.hello': ['Ask me about price, certificates, risk or buyers. Speak or type.', 'قیمت، سرٹیفکیٹ، خطرے یا خریدار کے بارے میں پوچھیں۔ بولیں یا لکھیں۔', 'Qeemat, certificate, khatre ya khareedar ke baare mein poochein. Bolein ya likhein.'],
  'agent.placeholder': ['Type your question…', 'اپنا سوال لکھیں…', 'Apna sawal likhein…'],
  'agent.listening': ['Listening… tap to stop', 'سن رہا ہے… روکنے کے لیے دبائیں', 'Sun raha hai… rokne ke liye dabayein'],
  'agent.thinking': ['Thinking…', 'سوچ رہا ہے…', 'Soch raha hai…'],
  'agent.tap': ['Tap to speak', 'بولنے کے لیے دبائیں', 'Bolne ke liye dabayein'],
  'agent.open': ['Open', 'کھولیں', 'Kholein'],
  'agent.reply': ['Reply in', 'جواب کی زبان', 'Jawab ki zuban'],
  'agent.q1': ['What price should I quote?', 'مجھے کس قیمت پر بیچنا چاہیے؟', 'Mujhe kis qeemat par bechna chahiye?'],
  'agent.q2': ['Which certificates are missing?', 'کون سے سرٹیفکیٹ کم ہیں؟', 'Kaun se certificate kam hain?'],
  'agent.q3': ['Is this buyer safe?', 'کیا یہ خریدار قابلِ بھروسہ ہے؟', 'Kya yeh khareedar bharosay ke qabil hai?'],
  'agent.novoice.roman': ['This device has no Urdu voice, so the answer is read in Roman Urdu.', 'اس فون میں اردو آواز نہیں، اس لیے جواب رومن اردو میں پڑھا گیا ہے۔', 'Is device mein Urdu awaz nahi, is liye jawab Roman Urdu mein parha gaya hai.'],
  'agent.novoice': ['This device has no Urdu voice. Please read the answer.', 'اس فون میں اردو آواز نہیں۔ جواب پڑھ لیں۔', 'Is device mein Urdu awaz nahi. Jawab parh lein.'],
  'agent.privacy': ['Speech is turned into text by your browser or our AI provider. We do not store it.', 'آپ کی آواز براؤزر یا اے آئی سروس تحریر میں بدلتی ہے۔ ہم اسے محفوظ نہیں کرتے۔', 'Aap ki awaz browser ya AI service tehreer mein badalti hai. Hum ise save nahi karte.'],
}

/** One-line page title and summary, keyed by path. */
export const PAGE: Record<string, { title: Triple; summary: Triple }> = {
  '/run': { title: ['Reverse Engineering Run', 'ریورس انجینئرنگ رن', 'Reverse Engineering Run'], summary: ['One button: from a buyer’s email to a decision.', 'ایک بٹن: خریدار کی ای میل سے فیصلے تک۔', 'Ek button: khareedar ki email se faisle tak.'] },
  '/dna': { title: ['Export DNA', 'ایکسپورٹ ڈی این اے', 'Export DNA'], summary: ['What you can make today, and what is one step away.', 'آج آپ کیا بنا سکتے ہیں، اور ایک قدم آگے کیا ہے۔', 'Aaj aap kya bana sakte hain, aur ek qadam aage kya hai.'] },
  '/markets': { title: ['Opportunity Map', 'منڈیوں کا نقشہ', 'Mandiyon ka naqsha'], summary: ['The best markets for your goods, and why.', 'آپ کے مال کے لیے بہترین منڈیاں، وجہ کے ساتھ۔', 'Aap ke maal ke liye behtareen mandiyan, wajah ke saath.'] },
  '/buyers': { title: ['Buyer Radar', 'خریدار ریڈار', 'Khareedar radar'], summary: ['Buyers who need what you make.', 'وہ خریدار جنہیں آپ کی چیز چاہیے۔', 'Woh khareedar jinhein aap ki cheez chahiye.'] },
  '/rfq': { title: ['RFQ-to-Factory Translator', 'خریدار کے پیغام کا ترجمان', 'Khareedar ke paigham ka tarjuman'], summary: ['Paste the buyer’s message. We pull out every requirement.', 'خریدار کا پیغام ڈالیں، ہم ہر شرط نکال دیں گے۔', 'Khareedar ka paigham dalein, hum har shart nikaal denge.'] },
  '/quote': { title: ['ReverseQuote', 'قیمت کا حساب', 'Qeemat ka hisaab'], summary: ['Your cost, profit and lowest safe price.', 'آپ کی لاگت، منافع اور کم از کم قیمت۔', 'Aap ki laagat, munafa aur kam az kam qeemat.'] },
  '/compliance': { title: ['Compliance Radar', 'سرٹیفکیٹ اور کاغذات', 'Certificate aur kaghazat'], summary: ['What you need for this market. Verify with a broker.', 'اس منڈی کے لیے کیا چاہیے۔ بروکر سے تصدیق کریں۔', 'Is mandi ke liye kya chahiye. Broker se tasdeeq karein.'] },
  '/simulator': { title: ['Deal Simulator', 'خطرے کی مشق', 'Khatre ki mashq'], summary: ['See what can go wrong before you say yes.', 'ہاں کہنے سے پہلے دیکھیں کیا غلط ہو سکتا ہے۔', 'Haan kehne se pehle dekhein kya ghalat ho sakta hai.'] },
  '/alliance': { title: ['Factory Alliance Builder', 'فیکٹری اتحاد', 'Factory ittehad'], summary: ['Small workshops fill a big order together.', 'چھوٹی فیکٹریاں مل کر بڑا آرڈر پورا کریں۔', 'Chhoti factoriyan mil kar bara order poora karein.'] },
  '/dojo': { title: ['Negotiation Dojo', 'مذاکرات کی مشق', 'Mol tol ki mashq'], summary: ['Practise bargaining before the real call.', 'اصل بات چیت سے پہلے مشق کریں۔', 'Asal baat cheet se pehle mashq karein.'] },
  '/passport': { title: ['Export Passport', 'ایکسپورٹ پاسپورٹ', 'Export passport'], summary: ['Share your credentials with a link you control.', 'اپنی اسناد ایسے لنک سے بھیجیں جو آپ کے قابو میں ہو۔', 'Apni asnaad aise link se bhejein jo aap ke qaboo mein ho.'] },
  '/documents': { title: ['Documents Center', 'دستاویزات', 'Kaghazat'], summary: ['Quotation PDF and WhatsApp summary.', 'کوٹیشن پی ڈی ایف اور واٹس ایپ خلاصہ۔', 'Quotation PDF aur WhatsApp khulasa.'] },
  '/roi': { title: ['Certification ROI Planner', 'سرٹیفکیٹ کا منافع', 'Certificate ka munafa'], summary: ['Which certificate pays back best.', 'کون سا سرٹیفکیٹ سب سے زیادہ فائدہ دے گا۔', 'Kaunsa certificate sab se zyada faida dega.'] },
  '/intake': { title: ['Tell us about your factory', 'اپنی فیکٹری بتائیں', 'Apni factory batayein'], summary: ['Speak, add photos or fill the form.', 'بولیں، تصویر ڈالیں یا فارم بھریں۔', 'Bolein, tasveer dalein ya form bharein.'] },
  '/cluster': { title: ['Cluster Intelligence', 'چیمبر کا منظر', 'Chamber view'], summary: ['Combined gaps and demand, no factory named.', 'مجموعی کمی اور طلب، کسی فیکٹری کا نام نہیں۔', 'Majmooi kami aur talab, kisi factory ka naam nahi.'] },
  '/settings': { title: ['Settings & Privacy', 'ترتیبات اور رازداری', 'Settings aur privacy'], summary: ['Language, text size and your data.', 'زبان، حروف کا سائز اور آپ کا ڈیٹا۔', 'Zuban, text size aur aap ka data.'] },
}

const INDEX: Record<Lang, 0 | 1 | 2> = { en: 0, ur: 1, roman: 2 }
export const pick = (t: Triple, lang: Lang) => t[INDEX[lang]]
export const tr = (key: string, lang: Lang) => (S[key] ? pick(S[key], lang) : key)

export function useT() {
  const lang = useApp((s) => s.lang)
  return (key: string) => tr(key, lang)
}

export const URDU_TAGLINE = S['hero.tagline'][1]
