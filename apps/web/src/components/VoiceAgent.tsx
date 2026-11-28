import { ArrowUpRight, Mic, MicOff, Send, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { post, upload } from '../lib/api'
import { PAGE, pick, tr, useT } from '../lib/i18n'
import { getProfile, getRfq } from '../lib/session'
import { useApp, type Lang } from '../lib/store'
import { Badge } from './ui'

type ReplyLang = 'auto' | Lang
interface Answer { reply: string; lang: Lang; speech_roman: string | null; route: string | null; navigate: boolean; source: 'ai' | 'rules' }
interface Msg { who: 'you' | 'agent'; text: string; lang?: Lang; answer?: Answer }

const CHOICES: [ReplyLang, string][] = [['auto', 'Auto'], ['en', 'English'], ['ur', 'اردو'], ['roman', 'Roman Urdu']]
const URDU_SCRIPT = /[؀-ۿ]/
const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)

/** Pick a device voice. Many devices have no Urdu voice, so Urdu falls back to reading the Roman Urdu text. */
function speak(a: Answer): 'ok' | 'roman' | 'none' {
  const s = synth()
  if (!s) return 'none'
  s.cancel()
  const voices = s.getVoices()
  const find = (...prefixes: string[]) => prefixes.map((p) => voices.find((v) => v.lang.toLowerCase().startsWith(p))).find(Boolean)
  const urduVoice = find('ur')
  let text = a.reply
  let voice = a.lang === 'en' ? find('en-gb', 'en-us', 'en') : urduVoice
  let result: 'ok' | 'roman' = 'ok'
  if (a.lang !== 'en' && !(a.lang === 'ur' && urduVoice)) {
    const roman = a.lang === 'roman' && !URDU_SCRIPT.test(a.reply) ? a.reply : a.speech_roman
    if (!roman) return 'none'
    text = roman
    voice = find('en-in', 'en-gb', 'en')
    if (a.lang === 'ur') result = 'roman'
  }
  const u = new SpeechSynthesisUtterance(text)
  if (voice) { u.voice = voice; u.lang = voice.lang } else u.lang = a.lang === 'en' ? 'en-US' : 'en-IN'
  u.rate = 0.95
  s.speak(u)
  return result
}

export default function VoiceAgent() {
  const t = useT()
  const nav = useNavigate()
  const { lang, agentOpen, closeAgent, openAgent } = useApp()
  const [replyLang, setReplyLang] = useState<ReplyLang>('auto')
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [state, setState] = useState<'idle' | 'listening' | 'thinking'>('idle')
  const [sound, setSound] = useState(true)
  const [note, setNote] = useState<string | null>(null)
  const stop = useRef<() => void>(() => {})
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs, state])
  useEffect(() => { synth()?.getVoices() }, []) // some browsers load voices lazily
  useEffect(() => { if (!agentOpen) { synth()?.cancel(); stop.current() } }, [agentOpen])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeAgent()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeAgent])

  async function ask(text: string) {
    const message = text.trim().slice(0, 600)
    if (!message) return
    setInput(''); setNote(null); setState('thinking')
    const history = msgs.filter((m) => m.who === 'you').slice(-3).map((m) => m.text)
    setMsgs((m) => [...m, { who: 'you', text: message }])
    // Speech recognition returns Urdu script even for Roman Urdu users, so honour their choice.
    const wanted = replyLang !== 'auto' ? replyLang : lang === 'roman' && URDU_SCRIPT.test(message) ? 'roman' : null
    try {
      const a = await post<Answer>('/api/assistant', { message, lang: wanted, rfq_text: getRfq()?.text ?? null, history })
      setMsgs((m) => [...m, { who: 'agent', text: a.reply, lang: a.lang, answer: a }])
      if (sound) {
        const how = speak(a)
        if (a.lang === 'ur' && how !== 'ok') setNote(tr(how === 'roman' ? 'agent.novoice.roman' : 'agent.novoice', lang))
      }
      if (a.navigate && a.route) nav(a.route)
    } catch (e) {
      setMsgs((m) => [...m, { who: 'agent', text: e instanceof Error ? e.message : 'Something went wrong. Please try again.' }])
    }
    setState('idle')
  }

  const listenLang = replyLang === 'en' || (replyLang === 'auto' && lang === 'en') ? 'en' : 'ur'

  async function record() {
    // Fallback when the browser has no speech recognition: record, then transcribe on the server.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const rec = new MediaRecorder(stream)
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => chunks.push(e.data)
    rec.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop())
      stop.current = () => {}
      setState('thinking')
      try {
        const r = await upload<{ transcript: string }>(`/api/voice/transcribe?language=${listenLang}`, 'file', [new Blob(chunks, { type: rec.mimeType })], 'speech')
        await ask(r.transcript)
      } catch (e) { setNote(e instanceof Error ? e.message : 'Could not hear you.'); setState('idle') }
    }
    stop.current = () => rec.state !== 'inactive' && rec.stop()
    rec.start(); setState('listening')
  }

  function listen() {
    setNote(null)
    synth()?.cancel()
    const fallback = () => record().catch(() => { setState('idle'); setNote('Microphone is not available. Please type your question.') })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!SR) { fallback(); return }
    const r = new SR()
    r.lang = listenLang === 'en' ? 'en-US' : 'ur-PK'
    r.interimResults = true
    let heard = ''
    let failed = false
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onresult = (e: any) => { heard = Array.from(e.results as ArrayLike<any>).map((x) => x[0].transcript).join(' '); setInput(heard) }
    r.onerror = (e: { error: string }) => {
      failed = true
      if (e.error === 'network' || e.error === 'service-not-allowed' || e.error === 'language-not-supported') fallback()
      else { setState('idle'); setNote(e.error === 'not-allowed' ? 'Please allow the microphone, or type your question.' : 'I did not hear anything. Try again or type.') }
    }
    r.onend = () => { if (failed) return; setState('idle'); if (heard) void ask(heard) }
    stop.current = () => r.stop()
    r.start(); setState('listening')
  }

  const ui = lang === 'ur' ? 'urdu' : ''
  if (!agentOpen) {
    return (
      <button type="button" onClick={openAgent} aria-label={t('agent.title')}
        className="fixed bottom-6 right-6 z-30 hidden h-16 w-16 place-items-center rounded-full bg-gold text-green-900 shadow-xl ring-4 ring-white transition hover:scale-105 lg:grid">
        <Mic size={28} />
      </button>
    )
  }
  const asked: ReplyLang = replyLang === 'auto' ? lang : replyLang
  return (
    <>
      <div className="fixed inset-0 z-40 bg-green-900/30" onClick={closeAgent} />
      <aside role="dialog" aria-modal="true" aria-label={tr('agent.title', 'en')}
        className="fixed inset-x-0 bottom-0 z-50 flex h-[88dvh] flex-col rounded-t-3xl bg-white shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:h-[640px] sm:max-h-[90dvh] sm:w-[420px] sm:rounded-3xl">
        <header className="flex items-center gap-2 rounded-t-3xl bg-green-900 px-4 py-3 text-white">
          <Mic size={20} className="text-gold" />
          <h2 className={`flex-1 font-bold ${ui}`}>{t('agent.title')}</h2>
          <button type="button" className="rounded-lg p-2 hover:bg-white/10" onClick={() => { setSound((v) => !v); synth()?.cancel() }} aria-label={sound ? 'Mute spoken replies' : 'Unmute spoken replies'} aria-pressed={!sound}>
            {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
          <button type="button" className="rounded-lg p-2 hover:bg-white/10" onClick={closeAgent} aria-label="Close assistant"><X size={20} /></button>
        </header>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2" role="group" aria-label={t('agent.reply')}>
          {CHOICES.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={replyLang === k} onClick={() => setReplyLang(k)}
              className={`chip min-h-[34px] px-3 ${replyLang === k ? 'bg-green-900 text-white' : 'bg-green-100 text-green-900'}`}>{label}</button>))}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3" aria-live="polite">
          <p dir="auto" className={`rounded-2xl bg-green-50 p-3 text-sm ${ui}`}>{t('agent.hello')}</p>
          {msgs.length === 0 && ['agent.q1', 'agent.q2', 'agent.q3'].map((k) => (
            <button key={k} type="button" dir="auto" onClick={() => ask(tr(k, asked))}
              className={`block w-full rounded-2xl border border-line px-3 py-2.5 text-left text-sm font-semibold text-green-900 hover:bg-green-100 ${asked === 'ur' ? 'urdu text-right' : ''}`}>{tr(k, asked)}</button>))}
          {msgs.map((m, i) => (
            <div key={i} className={`flex ${m.who === 'you' ? 'justify-end' : 'justify-start'}`}>
              <div data-testid={m.who === 'agent' ? 'agent-reply' : undefined} className={`max-w-[86%] rounded-2xl px-3.5 py-2 text-sm ${m.who === 'you' ? 'bg-green-900 text-white' : 'bg-green-50'}`}>
                <p dir="auto" className={URDU_SCRIPT.test(m.text) ? 'urdu text-base' : ''}>{m.text}</p>
                {m.answer && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge kind={m.answer.source === 'ai' ? 'AI_SUGGESTED' : getProfile() ? 'USER_DECLARED' : 'SIMULATED'} title={m.answer.source === 'ai' ? 'Worded by AI from the app’s calculations.' : 'Built-in answer from the app’s calculations on the current data.'} />
                    <button type="button" className="chip bg-white text-green-900 border border-line min-h-[30px]" onClick={() => speak(m.answer!)} aria-label="Play this answer"><Volume2 size={14} /></button>
                    {m.answer.route && PAGE[m.answer.route] && (
                      <button type="button" className="chip bg-green-900 text-white min-h-[30px] px-3" onClick={() => { nav(m.answer!.route!); closeAgent() }}>
                        {t('agent.open')}: {pick(PAGE[m.answer.route].title, lang)} <ArrowUpRight size={14} /></button>)}
                  </div>)}
              </div>
            </div>))}
          {state === 'thinking' && <p className={`text-sm text-ink-soft ${ui}`} role="status">{t('agent.thinking')}</p>}
          {note && <p className="rounded-xl bg-gold-soft p-2 text-xs" role="status">{note}</p>}
          <div ref={end} />
        </div>

        <div className="border-t border-line px-3 pb-3 pt-2">
          <div className="flex flex-col items-center gap-1">
            <button type="button" onClick={state === 'listening' ? () => stop.current() : listen} disabled={state === 'thinking'}
              aria-label={state === 'listening' ? 'Stop listening' : 'Start speaking'}
              className={`grid h-16 w-16 place-items-center rounded-full text-white shadow-lg disabled:opacity-50 ${state === 'listening' ? 'animate-pulse bg-danger' : 'bg-green-900'}`}>
              {state === 'listening' ? <MicOff size={28} /> : <Mic size={28} />}
            </button>
            <span className={`text-xs text-ink-soft ${ui}`}>{t(state === 'listening' ? 'agent.listening' : 'agent.tap')}</span>
          </div>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (state === 'idle') void ask(input) }}>
            <input className="input min-w-0" dir="auto" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('agent.placeholder')} aria-label="Your question" maxLength={600} />
            <button type="submit" className="btn-primary px-4" disabled={state !== 'idle' || !input.trim()} aria-label="Send"><Send size={18} /></button>
          </form>
          <p className={`mt-1.5 text-center text-[11px] text-ink-soft ${ui}`}>{t('agent.privacy')}</p>
        </div>
      </aside>
    </>
  )
}
