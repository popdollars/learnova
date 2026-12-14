// @ts-nocheck
import type { ApiResult, GeneratedTest, ProgressStats } from './types'

// ============================================================
// CONFIG
// ============================================================

export const API_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? `http://${window.location.hostname}:4000` : '')
).replace(/\/+$/, '')

// ============================================================
// HTTP REQUEST — with retry + timeout
// ============================================================

const REQUEST_TIMEOUT_MS = 30000
const MAX_RETRIES = 1

export async function request(
  path: string,
  options: RequestInit = {},
  token?: string,
  session?: string
): Promise<ApiResult> {
  if (!API_URL) {
    throw new Error('The production API URL is missing. Set VITE_API_URL in your frontend deployment settings.')
  }

  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (session) headers.set('x-learnova-session', session)

  let lastError: Error | null = null
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
      const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
        signal: controller.signal,
      })
      clearTimeout(timer)

      const result = (await response.json().catch(() => ({}))) as ApiResult
      if (!response.ok || result.success === false) {
        throw new Error(result.message || `Request failed (${response.status}).`)
      }
      return result
    } catch (err: any) {
      clearTimeout(timer)
      lastError = err

      const isNetworkError = err?.name === 'TypeError' || err?.name === 'AbortError'
      if (!isNetworkError || attempt === MAX_RETRIES) {
        if (err?.name === 'AbortError') {
          throw new Error('The server took too long to respond. Please try again.')
        }
        if (isNetworkError) {
          throw new Error('Could not connect to Learnova server. Check your internet connection or server status.')
        }
        throw err
      }
    }
  }
  throw lastError || new Error('Request failed.')
}

// ============================================================
// DEVICE / ENVIRONMENT HELPERS
// ============================================================

export const getDeviceLabel = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop'

export const isMobileDevice = () => {
  if (typeof window === 'undefined') return false
  return window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
}

// ============================================================
// FORMATTING HELPERS
// ============================================================

export const rel = (n: number) =>
  n < 0 ? 'Past due' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`

export const fmtSize = (b: number) =>
  b === 0
    ? '0 KB'
    : b > 1048576
      ? `${(b / 1048576).toFixed(1)} MB`
      : `${Math.max(1, Math.round(b / 1024))} KB`

export const fmtMinutes = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

export const pluralize = (count: number, singular: string, plural?: string) =>
  `${count} ${count === 1 ? singular : plural || singular + 's'}`

export const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'S'

export const greetingForTime = () => {
  const hour = new Date().getHours()
  if (hour < 12) return { greeting: 'Good morning', prompt: 'Ready to make today count?' }
  if (hour < 17) return { greeting: 'Good afternoon', prompt: 'What would you like to work on?' }
  if (hour < 21) return { greeting: 'Good evening', prompt: "Let's make some progress before the day ends." }
  return { greeting: 'Hello', prompt: "Taking a late study session? What's on your mind?" }
}

export const pct = (c: {
  progress_percentage?: number
  progress_percent?: number
  progress?: number
  total_lessons?: number
  completed_lessons?: number
}) => {
  const v = c.progress_percentage ?? c.progress_percent ?? c.progress
  if (typeof v === 'number') return Math.max(0, Math.min(100, Math.round(v)))
  return c.total_lessons ? Math.round(((c.completed_lessons || 0) / c.total_lessons) * 100) : 0
}

// ============================================================
// LOCALSTORAGE HELPERS
// ============================================================

const TEST_HISTORY_KEY = 'learnova_test_history'
const PENDING_TEST_KEY = 'learnova_pending_test'
const LANGUAGE_KEY = 'learnova_language'
const PROGRESS_KEY = 'learnova_progress'

export function loadTestHistory(): GeneratedTest[] {
  try {
    const raw = localStorage.getItem(TEST_HISTORY_KEY)
    if (!raw) return []
    return JSON.parse(raw) as GeneratedTest[]
  } catch {
    return []
  }
}

export function saveTestHistory(history: GeneratedTest[]): void {
  try {
    localStorage.setItem(TEST_HISTORY_KEY, JSON.stringify(history.slice(0, 10)))
  } catch { /* storage full or unavailable */ }
}

export function loadPendingTest(): GeneratedTest | null {
  try {
    const raw = localStorage.getItem(PENDING_TEST_KEY)
    if (!raw) return null
    return JSON.parse(raw) as GeneratedTest
  } catch {
    return null
  }
}

export function clearPendingTest(): void {
  try {
    localStorage.removeItem(PENDING_TEST_KEY)
  } catch { /* silent */ }
}

export function savePendingTest(test: GeneratedTest): void {
  try {
    localStorage.setItem(PENDING_TEST_KEY, JSON.stringify(test))
  } catch { /* silent */ }
}

export type LanguageCode = 'en' | 'rw' | 'fr'

export function loadLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    if (saved === 'en' || saved === 'rw' || saved === 'fr') return saved
  } catch { /* silent */ }
  return 'en'
}

export function saveLanguage(lang: LanguageCode): void {
  try {
    localStorage.setItem(LANGUAGE_KEY, lang)
  } catch { /* silent */ }
}

export function loadProgress(): ProgressStats {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        minutesLearned: Number(parsed.minutesLearned) || 0,
        lessonsCompleted: Number(parsed.lessonsCompleted) || 0,
        testsPassed: Number(parsed.testsPassed) || 0,
        streakDays: Number(parsed.streakDays) || 0,
      }
    }
  } catch { /* silent */ }
  return { minutesLearned: 0, lessonsCompleted: 0, testsPassed: 0, streakDays: 0 }
}

export function saveProgress(stats: ProgressStats): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(stats))
  } catch { /* silent */ }
}

// ============================================================
// MOCK DATA
// ============================================================

export const ASSIGNMENTS = [
  { title: 'Calculus problem set', course: 'Mathematics', off: 1, status: 'pending' },
  { title: 'Essay on Shakespeare', course: 'English', off: 3, status: 'pending' },
  { title: 'Cell structure diagram', course: 'Biology', off: 6, status: 'pending' },
  { title: 'Physics lab report', course: 'Physics', off: -7, status: 'graded', grade: '88%' }
]

export const UPCOMING = [
  { off: 1, title: 'Math quiz', type: 'Test' },
  { off: 3, title: 'Submit Shakespeare essay', type: 'Assignment' },
  { off: 5, title: 'Physics lab session', type: 'Class' },
  { off: 9, title: 'Biology midterm', type: 'Exam' }
]

export const NOTIFS0 = [
  { id: 1, title: 'New grade posted', desc: 'Your physics lab report has been graded.', time: '2 hours ago', unread: true },
  { id: 2, title: 'Class reminder', desc: 'Mathematics starts in 30 minutes.', time: '5 hours ago', unread: true },
  { id: 3, title: 'Welcome to Learnova', desc: 'Open a module to start your first lesson.', time: 'Yesterday', unread: false }
]