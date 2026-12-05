/**
 * Where the user's Gemini key lives: this tab only (sessionStorage) by default,
 * or this device (localStorage) if they ask to be remembered. It is never sent
 * anywhere except to Google with each request.
 */
const KEY = 'vaato.gemini.key'
const MODEL = 'vaato.gemini.model'

export function loadKey(): string | null {
  return sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY)
}

export function saveKey(key: string, remember: boolean) {
  clearKey()
  ;(remember ? localStorage : sessionStorage).setItem(KEY, key)
}

export function clearKey() {
  sessionStorage.removeItem(KEY)
  localStorage.removeItem(KEY)
  localStorage.removeItem(MODEL)
}

export function loadModelChoice(): string | null {
  return localStorage.getItem(MODEL)
}

export function saveModelChoice(id: string) {
  localStorage.setItem(MODEL, id)
}
