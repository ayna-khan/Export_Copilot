import { profileHeaders } from './session'

export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000'

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = 'Something went wrong. Please try again.'
    try { const j = await res.json(); msg = j.detail ?? msg; if (j.errors) msg += ' ' + j.errors.join('; ') } catch { /* keep default */ }
    throw new ApiError(msg, res.status)
  }
  return res.json() as Promise<T>
}

export async function get<T>(path: string): Promise<T> {
  return handle<T>(await fetch(API_URL + path, { headers: profileHeaders() }))
}

export async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const token = localStorageSafe('ec_token')
  return handle<T>(await fetch(API_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...profileHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }))
}

export async function postBlob(path: string, body: unknown = {}): Promise<Blob> {
  const res = await fetch(API_URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...profileHeaders() }, body: JSON.stringify(body) })
  if (!res.ok) throw new ApiError('Could not generate the document.', res.status)
  return res.blob()
}

export async function upload<T>(path: string, field: string, files: (File | Blob)[], name = 'upload'): Promise<T> {
  const fd = new FormData()
  files.forEach((f) => fd.append(field, f, f instanceof File ? f.name : name))
  return handle<T>(await fetch(API_URL + path, { method: 'POST', body: fd }))
}

/** Server-Sent Events over fetch, so the run can carry the maker's own profile and inquiry. */
export async function streamEvents(path: string, body: unknown | null, onEvent: (data: any) => void): Promise<void> {
  const res = await fetch(API_URL + path, body === null
    ? { headers: profileHeaders() }
    : { method: 'POST', headers: { 'Content-Type': 'application/json', ...profileHeaders() }, body: JSON.stringify(body) })
  if (!res.ok || !res.body) await handle(res)
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split(/\r?\n\r?\n/)
    buffer = blocks.pop() ?? ''
    for (const block of blocks) {
      const data = block.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n')
      if (data) onEvent(JSON.parse(data))
    }
  }
}

export function localStorageSafe(key: string, value?: string | null): string | null {
  try {
    if (value === undefined) return localStorage.getItem(key)
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch { /* storage may be blocked */ }
  return null
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export const fmt = {
  money: (v: number | string, cur = 'USD', d = 2) => `${cur} ${Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`,
  pkr: (v: number) => `PKR ${Math.round(v).toLocaleString('en-US')}`,
  pct: (v: number | string, d = 1) => `${(Number(v) * 100).toFixed(d)}%`,
  int: (v: number) => Math.round(v).toLocaleString('en-US'),
}
