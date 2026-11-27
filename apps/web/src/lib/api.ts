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
  return handle<T>(await fetch(API_URL + path))
}

export async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const token = localStorageSafe('ec_token')
  return handle<T>(await fetch(API_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }))
}

export async function postBlob(path: string, body: unknown = {}): Promise<Blob> {
  const res = await fetch(API_URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new ApiError('Could not generate the document.', res.status)
  return res.blob()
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
