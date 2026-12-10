// @ts-nocheckimport {
// @ts-nocheck  createContext, useCallback, useContext, useEffect, useRef, useState,
// @ts-nocheck  type Dispatch, type FormEvent, type ReactNode, type SetStateAction
// @ts-nocheck} from 'react'
// @ts-nocheckimport {
// @ts-nocheck  BrowserRouter, Routes, Route, NavLink, Navigate,
// @ts-nocheck  useNavigate, useLocation, useParams, useSearchParams
// @ts-nocheck} from 'react-router-dom'
// @ts-nocheckimport {
// @ts-nocheck  GraduationCap, BookOpen, CalendarDays, BrainCircuit, Search,
// @ts-nocheck  Menu, User, LoaderCircle, Target, FileText, Bell, Compass,
// @ts-nocheck  ClipboardList, Clock, Briefcase, FolderOpen, Home, Plus, Send,
// @ts-nocheck  ChevronRight, ArrowLeft, X, Moon, Sun, Eye, EyeOff, Trophy,
// @ts-nocheck  Settings, Lightbulb, MoreVertical, Mic, Timer, Award, AlertCircle,
// @ts-nocheck  Trash2, Share2, CheckCircle2
// @ts-nocheck} from 'lucide-react'
// @ts-nocheckimport './App.css'
// @ts-nocheckimport './Auth.css'
// @ts-nocheck
// @ts-nocheckconst API_URL = (
// @ts-nocheck  import.meta.env.VITE_API_URL ||
// @ts-nocheck  (import.meta.env.DEV ? `http://${window.location.hostname}:4000` : '')
// @ts-nocheck).replace(/\/+$/, '')
// @ts-nocheck
// @ts-nochecktype StudentMetadata = {
// @ts-nocheck  display_name?: string
// @ts-nocheck  phone_number?: string
// @ts-nocheck  phone?: string
// @ts-nocheck  address?: string
// @ts-nocheck  institution?: string
// @ts-nocheck  faculty?: string
// @ts-nocheck  academic_year?: string
// @ts-nocheck  english_level?: string
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype AuthUser = {
// @ts-nocheck  id: string
// @ts-nocheck  email: string
// @ts-nocheck  display_name?: string
// @ts-nocheck  role?: string
// @ts-nocheck  avatar_url?: string | null
// @ts-nocheck  phone_number?: string
// @ts-nocheck  address?: string
// @ts-nocheck  institution?: string
// @ts-nocheck  faculty?: string
// @ts-nocheck  academic_year?: string
// @ts-nocheck  english_level?: string
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype AuthResponse = {
// @ts-nocheck  success?: boolean
// @ts-nocheck  message?: string
// @ts-nocheck  session?: { access_token?: string; session_id?: string }
// @ts-nocheck  access_token?: string
// @ts-nocheck  session_id?: string
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype DashboardCourse = {
// @ts-nocheck  id: string
// @ts-nocheck  title: string
// @ts-nocheck  code?: string | null
// @ts-nocheck  description?: string | null
// @ts-nocheck  total_lessons?: number
// @ts-nocheck  completed_lessons?: number
// @ts-nocheck  progress?: number
// @ts-nocheck  progress_percentage?: number
// @ts-nocheck  progress_percent?: number
// @ts-nocheck  level?: string | null
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype CourseLesson = {
// @ts-nocheck  id: string
// @ts-nocheck  course_id: string
// @ts-nocheck  title: string
// @ts-nocheck  content?: string | null
// @ts-nocheck  position?: number
// @ts-nocheck  completed?: boolean
// @ts-nocheck  document?: DocumentRecord
// @ts-nocheck  documents?: DocumentRecord[]
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype AcademicRecord = {
// @ts-nocheck  id: string
// @ts-nocheck  course_id?: string
// @ts-nocheck  assessment_name?: string
// @ts-nocheck  score?: number
// @ts-nocheck  max_score?: number
// @ts-nocheck  feedback?: string | null
// @ts-nocheck  recorded_at?: string
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype ApiResult = {
// @ts-nocheck  success?: boolean
// @ts-nocheck  message?: string
// @ts-nocheck  reply?: string
// @ts-nocheck  user?: { id: string; email?: string; metadata?: StudentMetadata }
// @ts-nocheck  profile?: { display_name?: string; role?: string; avatar_url?: string | null }
// @ts-nocheck  summary?: any
// @ts-nocheck  courses?: DashboardCourse[]
// @ts-nocheck  academic_records?: AcademicRecord[]
// @ts-nocheck  course?: DashboardCourse
// @ts-nocheck  lessons?: CourseLesson[]
// @ts-nocheck  lesson?: CourseLesson
// @ts-nocheck  completed?: boolean
// @ts-nocheck  document?: DocumentRecord
// @ts-nocheck  documents?: DocumentRecord[]
// @ts-nocheck  test?: any
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype DocumentRecord = {
// @ts-nocheck  id: string
// @ts-nocheck  file_name: string
// @ts-nocheck  file_path?: string
// @ts-nocheck  file_size?: number
// @ts-nocheck  mime_type?: string
// @ts-nocheck  course_id?: string | null
// @ts-nocheck  category?: string
// @ts-nocheck  processing_status?: string
// @ts-nocheck  processing_error?: string
// @ts-nocheck  created_at?: string
// @ts-nocheck  url?: string
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype Msg = { role: 'user' | 'ai'; text: string; isJson?: boolean; jsonData?: any }
// @ts-nocheck
// @ts-nochecktype Ctx = {
// @ts-nocheck  user: AuthUser
// @ts-nocheck  dashboard: ApiResult | null
// @ts-nocheck  loading: boolean
// @ts-nocheck  api: (path: string, options?: RequestInit) => Promise<ApiResult>
// @ts-nocheck  refresh: () => Promise<void>
// @ts-nocheck  logout: () => void
// @ts-nocheck  theme: 'light' | 'dark'
// @ts-nocheck  toggleTheme: () => void
// @ts-nocheck  messages: Msg[]
// @ts-nocheck  setMessages: Dispatch<SetStateAction<Msg[]>>
// @ts-nocheck  activeCategory: string
// @ts-nocheck  setActiveCategory: Dispatch<SetStateAction<string>>
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckconst AppCtx = createContext<Ctx>(null as unknown as Ctx)
// @ts-nocheckconst useApp = () => useContext(AppCtx)
// @ts-nocheck
// @ts-nocheckconst rel = (n: number) =>
// @ts-nocheck  n < 0 ? 'Past due' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`
// @ts-nocheck
// @ts-nocheckconst fmtSize = (b: number) =>
// @ts-nocheck  b === 0 ? '0 KB' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`
// @ts-nocheck
// @ts-nocheckconst pct = (c: DashboardCourse) => {
// @ts-nocheck  const v = c.progress_percentage ?? c.progress_percent ?? c.progress
// @ts-nocheck  if (typeof v === 'number') return Math.max(0, Math.min(100, Math.round(v)))
// @ts-nocheck  return c.total_lessons ? Math.round(((c.completed_lessons || 0) / c.total_lessons) * 100) : 0
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckconst initialsOf = (name: string) =>
// @ts-nocheck  name.split(/\s+/).filter(Boolean).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'S'
// @ts-nocheck
// @ts-nocheckconst greetingForTime = () => {
// @ts-nocheck  const hour = new Date().getHours()
// @ts-nocheck  if (hour < 12) return { greeting: 'Good morning', prompt: 'Ready to make today count?' }
// @ts-nocheck  if (hour < 17) return { greeting: 'Good afternoon', prompt: 'What would you like to work on?' }
// @ts-nocheck  if (hour < 21) return { greeting: 'Good evening', prompt: 'Let\'s make some progress before the day ends.' }
// @ts-nocheck  return { greeting: 'Hello', prompt: 'Taking a late study session? What\'s on your mind?' }
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckconst TIMETABLE: Record<string, { t: string; n: string; r: string }[]> = {
// @ts-nocheck  Monday: [{ t: '09:00', n: 'Mathematics', r: 'Room 204' }, { t: '13:00', n: 'English', r: 'Room 101' }],
// @ts-nocheck  Tuesday: [{ t: '11:00', n: 'Physics Lab', r: 'Lab 3' }],
// @ts-nocheck  Wednesday: [{ t: '10:00', n: 'English', r: 'Room 101' }, { t: '14:00', n: 'Mathematics', r: 'Room 204' }],
// @ts-nocheck  Thursday: [{ t: '14:00', n: 'Biology', r: 'Room 305' }],
// @ts-nocheck  Friday: [{ t: '09:00', n: 'History', r: 'Room 102' }, { t: '11:30', n: 'Physics', r: 'Room 210' }]
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckconst ASSIGNMENTS = [
// @ts-nocheck  { title: 'Calculus problem set', course: 'Mathematics', off: 1, status: 'pending' },
// @ts-nocheck  { title: 'Essay on Shakespeare', course: 'English', off: 3, status: 'pending' },
// @ts-nocheck  { title: 'Cell structure diagram', course: 'Biology', off: 6, status: 'pending' },
// @ts-nocheck  { title: 'Physics lab report', course: 'Physics', off: -7, status: 'graded', grade: '88%' }
// @ts-nocheck]
// @ts-nocheck
// @ts-nocheckconst UPCOMING = [
// @ts-nocheck  { off: 1, title: 'Math quiz', type: 'Test' },
// @ts-nocheck  { off: 3, title: 'Submit Shakespeare essay', type: 'Assignment' },
// @ts-nocheck  { off: 5, title: 'Physics lab session', type: 'Class' },
// @ts-nocheck  { off: 9, title: 'Biology midterm', type: 'Exam' }
// @ts-nocheck]
// @ts-nocheck
// @ts-nocheckconst NOTIFS0 = [
// @ts-nocheck  { id: 1, title: 'New grade posted', desc: 'Your physics lab report has been graded.', time: '2 hours ago', unread: true },
// @ts-nocheck  { id: 2, title: 'Class reminder', desc: 'Mathematics starts in 30 minutes.', time: '5 hours ago', unread: true },
// @ts-nocheck  { id: 3, title: 'Welcome to Learnova', desc: 'Open a module to start your first lesson.', time: 'Yesterday', unread: false }
// @ts-nocheck]
// @ts-nocheck
// @ts-nocheckasync function request(
// @ts-nocheck  path: string,
// @ts-nocheck  options: RequestInit = {},
// @ts-nocheck  token?: string,
// @ts-nocheck  session?: string
// @ts-nocheck): Promise<ApiResult> {
// @ts-nocheck  if (!API_URL) {
// @ts-nocheck    throw new Error('The production API URL is missing. Set VITE_API_URL in your frontend deployment settings.')
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  const headers = new Headers(options.headers)
// @ts-nocheck  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
// @ts-nocheck  if (token) headers.set('Authorization', `Bearer ${token}`)
// @ts-nocheck  if (session) headers.set('x-learnova-session', session)
// @ts-nocheck
// @ts-nocheck  let response: Response
// @ts-nocheck  try {
// @ts-nocheck    response = await fetch(`${API_URL}${path}`, { ...options, headers })
// @ts-nocheck  } catch {
// @ts-nocheck    throw new Error('Could not connect to Learnova server. Check your internet connection or server status.')
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  const result = (await response.json().catch(() => ({}))) as ApiResult
// @ts-nocheck  if (!response.ok || result.success === false) {
// @ts-nocheck    throw new Error(result.message || `Request failed (${response.status}).`)
// @ts-nocheck  }
// @ts-nocheck  return result
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckconst getDeviceLabel = () =>
// @ts-nocheck  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop'
// @ts-nocheck
// @ts-nocheckconst isMobileDevice = () => {
// @ts-nocheck  if (typeof window === 'undefined') return false
// @ts-nocheck  return window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction createAuthUser(result: ApiResult): AuthUser {
// @ts-nocheck  const m = result.user?.metadata || {}
// @ts-nocheck  return {
// @ts-nocheck    id: result.user?.id || '',
// @ts-nocheck    email: result.user?.email || '',
// @ts-nocheck    display_name: result.profile?.display_name || m.display_name || '',
// @ts-nocheck    role: result.profile?.role || 'student',
// @ts-nocheck    avatar_url: result.profile?.avatar_url || null,
// @ts-nocheck    phone_number: m.phone_number || m.phone || '',
// @ts-nocheck    address: m.address || '',
// @ts-nocheck    institution: m.institution || '',
// @ts-nocheck    faculty: m.faculty || '',
// @ts-nocheck    academic_year: m.academic_year || '',
// @ts-nocheck    english_level: m.english_level || ''
// @ts-nocheck  }
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckconst Loading = ({ label = 'Loading…' }: { label?: string }) => (
// @ts-nocheck  <div style={{ minHeight: '50vh', display: 'grid', placeItems: 'center', color: 'var(--brand)' }}>
// @ts-nocheck    <LoaderCircle className="spin" size={32} aria-label={label} />
// @ts-nocheck  </div>
// @ts-nocheck)
// @ts-nocheck
// @ts-nocheckconst Empty = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
// @ts-nocheck  <div className="empty" style={{ padding: 40, textAlign: 'center', border: '2px dashed var(--line)', borderRadius: 24, background: 'var(--surface)' }}>
// @ts-nocheck    <strong>{title}</strong>
// @ts-nocheck    {hint && <span>{hint}</span>}
// @ts-nocheck    {action}
// @ts-nocheck  </div>
// @ts-nocheck)
// @ts-nocheck
// @ts-nocheckconst PageHead = ({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) => (
// @ts-nocheck  <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
// @ts-nocheck    <div>
// @ts-nocheck      <h1>{title}</h1>
// @ts-nocheck      {sub && <p>{sub}</p>}
// @ts-nocheck    </div>
// @ts-nocheck    {right}
// @ts-nocheck  </div>
// @ts-nocheck)
// @ts-nocheck
// @ts-nocheckfunction ChatPanel({ full, onClose }: { full?: boolean; onClose?: () => void }) {
// @ts-nocheck  const { messages, setMessages, api } = useApp()
// @ts-nocheck  const [input, setInput] = useState('')
// @ts-nocheck  const [typing, setTyping] = useState(false)
// @ts-nocheck  const [uploading, setUploading] = useState(false)
// @ts-nocheck  const [uploadError, setUploadError] = useState('')
// @ts-nocheck  const [selectedDocument, setSelectedDocument] = useState<DocumentRecord | null>(null)
// @ts-nocheck  const endRef = useRef<HTMLDivElement>(null)
// @ts-nocheck  const fileRef = useRef<HTMLInputElement>(null)
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    endRef.current?.scrollIntoView({ behavior: 'smooth' })
// @ts-nocheck  }, [messages, typing, selectedDocument])
// @ts-nocheck
// @ts-nocheck  async function uploadDocument(file: File) {
// @ts-nocheck    const extension = file.name.split('.').pop()?.toLowerCase()
// @ts-nocheck    if (!['pdf', 'docx', 'txt', 'pptx', 'xlsx'].includes(extension || '')) {
// @ts-nocheck      setUploadError('Please upload a PDF, DOCX, TXT, PPTX or XLSX file.')
// @ts-nocheck      return
// @ts-nocheck    }
// @ts-nocheck    if (file.size > 10 * 1024 * 1024) {
// @ts-nocheck      setUploadError('The maximum file size is 10 MB.')
// @ts-nocheck      return
// @ts-nocheck    }
// @ts-nocheck
// @ts-nocheck    setUploading(true)
// @ts-nocheck    setUploadError('')
// @ts-nocheck
// @ts-nocheck    try {
// @ts-nocheck      const formData = new FormData()
// @ts-nocheck      formData.append('file', file)
// @ts-nocheck      formData.append('category', 'Personal')
// @ts-nocheck
// @ts-nocheck      const result = await api('/api/documents/upload', { method: 'POST', body: formData })
// @ts-nocheck      if (!result.document?.id) throw new Error(result.message || 'The document could not be uploaded.')
// @ts-nocheck
// @ts-nocheck      let doc = result.document
// @ts-nocheck      for (let i = 0; i < 30 && doc.processing_status !== 'completed' && doc.processing_status !== 'failed'; i++) {
// @ts-nocheck        await new Promise(r => setTimeout(r, 2000))
// @ts-nocheck        try {
// @ts-nocheck          const status = await api(`/api/documents/${doc.id}/status`)
// @ts-nocheck          if (status.document) doc = { ...doc, ...status.document }
// @ts-nocheck        } catch { }
// @ts-nocheck      }
// @ts-nocheck
// @ts-nocheck      if (doc.processing_status === 'failed') throw new Error('Document processing failed.')
// @ts-nocheck
// @ts-nocheck      setSelectedDocument(doc)
// @ts-nocheck      setMessages(previous => [
// @ts-nocheck        ...previous,
// @ts-nocheck        { role: 'ai', text: `I've processed "${doc.file_name}". You can now ask me questions about its contents.` }
// @ts-nocheck      ])
// @ts-nocheck    } catch (error) {
// @ts-nocheck      setUploadError(error instanceof Error ? error.message : 'Document upload failed.')
// @ts-nocheck    } finally {
// @ts-nocheck      setUploading(false)
// @ts-nocheck      if (fileRef.current) fileRef.current.value = ''
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  async function send(text: string) {
// @ts-nocheck    const t = text.trim()
// @ts-nocheck    if (!t || typing || uploading) return
// @ts-nocheck
// @ts-nocheck    setMessages(previous => [...previous, { role: 'user', text: t }])
// @ts-nocheck    setInput('')
// @ts-nocheck    setTyping(true)
// @ts-nocheck
// @ts-nocheck    try {
// @ts-nocheck      const result = await api('/api/ai/chat', {
// @ts-nocheck        method: 'POST',
// @ts-nocheck        body: JSON.stringify({ message: t, documentId: selectedDocument?.id })
// @ts-nocheck      })
// @ts-nocheck
// @ts-nocheck      // Check if the AI returned a JSON test instead of plain text
// @ts-nocheck      let isJson = false
// @ts-nocheck      let jsonData = null
// @ts-nocheck      const replyText = result.reply || ''
// @ts-nocheck
// @ts-nocheck      if (replyText.trim().startsWith('{') && replyText.trim().endsWith('}')) {
// @ts-nocheck        try {
// @ts-nocheck          const parsed = JSON.parse(replyText)
// @ts-nocheck          if (parsed.mcqs || parsed.typed) {
// @ts-nocheck            isJson = true
// @ts-nocheck            jsonData = parsed
// @ts-nocheck          }
// @ts-nocheck        } catch { /* ignore parsing error */ }
// @ts-nocheck      }
// @ts-nocheck
// @ts-nocheck      setMessages(previous => [
// @ts-nocheck        ...previous,
// @ts-nocheck        {
// @ts-nocheck          role: 'ai',
// @ts-nocheck          text: isJson ? "Here is your generated test. You can take it below." : (result.reply || 'Sorry, I could not process that.'),
// @ts-nocheck          isJson,
// @ts-nocheck          jsonData
// @ts-nocheck        }
// @ts-nocheck      ])
// @ts-nocheck    } catch (error) {
// @ts-nocheck      setMessages(previous => [
// @ts-nocheck        ...previous,
// @ts-nocheck        { role: 'ai', text: error instanceof Error ? error.message : 'Jonathan is temporarily unavailable.' }
// @ts-nocheck      ])
// @ts-nocheck    } finally {
// @ts-nocheck      setTyping(false)
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className={`chat ${full ? 'full' : ''}`}>
// @ts-nocheck      <div className="chat-header">
// @ts-nocheck        <div className="chat-ai-avatar"><BrainCircuit size={22} /></div>
// @ts-nocheck        <div className="grow">
// @ts-nocheck          <strong>Jonathan AI</strong>
// @ts-nocheck          <small>Your study partner</small>
// @ts-nocheck        </div>
// @ts-nocheck        {onClose && <button className="icon-btn" onClick={onClose}><X size={20} /></button>}
// @ts-nocheck      </div>
// @ts-nocheck
// @ts-nocheck      <div className="chat-messages">
// @ts-nocheck        {messages.map((m, i) => (
// @ts-nocheck          <div key={i} className={`bubble ${m.role}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
// @ts-nocheck            <span>{m.text}</span>
// @ts-nocheck            {m.isJson && m.jsonData && (
// @ts-nocheck              <div style={{ marginTop: 10, background: 'var(--brand)', color: 'white', padding: '10px 16px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
// @ts-nocheck                <Target size={18} />
// @ts-nocheck                <span style={{ fontWeight: 700, fontSize: 13 }}>Test Generated Successfully</span>
// @ts-nocheck              </div>
// @ts-nocheck            )}
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck
// @ts-nocheck        {typing && (
// @ts-nocheck          <div className="bubble ai typing" style={{ display: 'flex', gap: 4 }}>
// @ts-nocheck            <span className="dot">.</span><span className="dot">.</span><span className="dot">.</span>
// @ts-nocheck          </div>
// @ts-nocheck        )}
// @ts-nocheck
// @ts-nocheck        <div ref={endRef} />
// @ts-nocheck      </div>
// @ts-nocheck
// @ts-nocheck      <div className="chat-input-area">
// @ts-nocheck        {selectedDocument && (
// @ts-nocheck          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', marginBottom: 8, background: 'var(--brand-soft)', borderRadius: 10, fontSize: 12 }}>
// @ts-nocheck            <FileText size={16} />
// @ts-nocheck            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
// @ts-nocheck              Using: {selectedDocument.file_name}
// @ts-nocheck            </span>
// @ts-nocheck            <button type="button" className="icon-btn" onClick={() => setSelectedDocument(null)} title="Remove document context">
// @ts-nocheck              <X size={15} />
// @ts-nocheck            </button>
// @ts-nocheck          </div>
// @ts-nocheck        )}
// @ts-nocheck
// @ts-nocheck        {uploadError && <p style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 8 }}>{uploadError}</p>}
// @ts-nocheck        {uploading && <p style={{ color: 'var(--brand)', fontSize: 12, marginBottom: 8 }}>Uploading and processing your document...</p>}
// @ts-nocheck
// @ts-nocheck        <form className="chat-input" onSubmit={e => { e.preventDefault(); void send(input) }}>
// @ts-nocheck          <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.pptx,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" hidden onChange={e => { const file = e.target.files?.[0]; if (file) void uploadDocument(file) }} />
// @ts-nocheck          <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} disabled={uploading} onClick={() => fileRef.current?.click()} title="Attach a document">
// @ts-nocheck            {uploading ? <LoaderCircle className="spin" size={18} /> : <Plus size={18} />}
// @ts-nocheck          </button>
// @ts-nocheck          <input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask Jonathan anything..." />
// @ts-nocheck          <button type="submit" className="icon-btn send" disabled={!input.trim() || typing || uploading}>
// @ts-nocheck            <Send size={16} />
// @ts-nocheck          </button>
// @ts-nocheck        </form>
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction AppLayout({ children }: { children: ReactNode }) {
// @ts-nocheck  const { user, theme, toggleTheme } = useApp()
// @ts-nocheck  const navigate = useNavigate()
// @ts-nocheck  const location = useLocation()
// @ts-nocheck  const [menu, setMenu] = useState(false)
// @ts-nocheck
// @ts-nocheck  const name = user.display_name || user.email.split('@')[0] || 'Student'
// @ts-nocheck  const isHome = location.pathname === '/'
// @ts-nocheck  const isAI = location.pathname === '/ai-tutor'
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    setMenu(false)
// @ts-nocheck    window.scrollTo(0, 0)
// @ts-nocheck  }, [location.pathname])
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    document.body.classList.toggle('ai-full-mode', isAI && window.innerWidth <= 768)
// @ts-nocheck    return () => document.body.classList.remove('ai-full-mode')
// @ts-nocheck  }, [isAI])
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="app-shell">
// @ts-nocheck      {menu && <div className="overlay" onClick={() => setMenu(false)} />}
// @ts-nocheck
// @ts-nocheck      <aside className={`sidebar ${menu ? 'open' : ''}`}>
// @ts-nocheck        <div className="brand">
// @ts-nocheck          <div className="brand-icon"><GraduationCap size={22} /></div>
// @ts-nocheck          <strong>Learnova</strong>
// @ts-nocheck        </div>
// @ts-nocheck
// @ts-nocheck        <nav className="nav-group">
// @ts-nocheck          <div className="nav-label">Learn</div>
// @ts-nocheck          {[
// @ts-nocheck            { label: 'Home', path: '/', icon: Home },
// @ts-nocheck            { label: 'Modules', path: '/modules', icon: BookOpen },
// @ts-nocheck            { label: 'Quick Test', path: '/quick-test', icon: Target },
// @ts-nocheck            { label: 'Explore', path: '/explore', icon: Compass },
// @ts-nocheck            { label: 'My Documents', path: '/documents', icon: FolderOpen }
// @ts-nocheck          ].map(i => (
// @ts-nocheck            <NavLink key={i.path} to={i.path} end={i.path === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
// @ts-nocheck              <i.icon size={20} /><span>{i.label}</span>
// @ts-nocheck            </NavLink>
// @ts-nocheck          ))}
// @ts-nocheck        </nav>
// @ts-nocheck
// @ts-nocheck        <nav className="nav-group">
// @ts-nocheck          <div className="nav-label">Plan</div>
// @ts-nocheck          {[
// @ts-nocheck            { label: 'Time Table', path: '/timetable', icon: CalendarDays },
// @ts-nocheck            { label: 'Assignments', path: '/assignments', icon: ClipboardList },
// @ts-nocheck            { label: 'Upcoming', path: '/upcoming', icon: Clock },
// @ts-nocheck            { label: 'Academic Records', path: '/records', icon: FileText }
// @ts-nocheck          ].map(i => (
// @ts-nocheck            <NavLink key={i.path} to={i.path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
// @ts-nocheck              <i.icon size={20} /><span>{i.label}</span>
// @ts-nocheck            </NavLink>
// @ts-nocheck          ))}
// @ts-nocheck        </nav>
// @ts-nocheck
// @ts-nocheck        <nav className="nav-group">
// @ts-nocheck          <div className="nav-label">Support</div>
// @ts-nocheck          {[
// @ts-nocheck            { label: 'Work With Me', path: '/work-with-me', icon: Briefcase },
// @ts-nocheck            { label: 'Notifications', path: '/notifications', icon: Bell }
// @ts-nocheck          ].map(i => (
// @ts-nocheck            <NavLink key={i.path} to={i.path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
// @ts-nocheck              <i.icon size={20} /><span>{i.label}</span>
// @ts-nocheck            </NavLink>
// @ts-nocheck          ))}
// @ts-nocheck        </nav>
// @ts-nocheck
// @ts-nocheck        <div className="sidebar-bottom">
// @ts-nocheck          <button className="profile-mini" onClick={() => navigate('/profile')}>
// @ts-nocheck            <span className="avatar">{initialsOf(name)}</span>
// @ts-nocheck            <span className="profile-info"><strong>{name}</strong><span>{user.role}</span></span>
// @ts-nocheck            <Settings size={20} color="var(--muted)" />
// @ts-nocheck          </button>
// @ts-nocheck        </div>
// @ts-nocheck      </aside>
// @ts-nocheck
// @ts-nocheck      <div className="main-wrapper">
// @ts-nocheck        <div className="center-panel">
// @ts-nocheck          <header className="topbar">
// @ts-nocheck            <button className="icon-btn menu-btn" onClick={() => setMenu(true)}><Menu size={24} /></button>
// @ts-nocheck            <div className="header-search">
// @ts-nocheck              <div className="search">
// @ts-nocheck                <Search size={20} />
// @ts-nocheck                <input
// @ts-nocheck                  placeholder="Search your learning..."
// @ts-nocheck                  onKeyDown={e => {
// @ts-nocheck                    if (e.key === 'Enter') navigate(`/modules?q=${encodeURIComponent(e.currentTarget.value)}`)
// @ts-nocheck                  }}
// @ts-nocheck                />
// @ts-nocheck                <Mic size={20} />
// @ts-nocheck              </div>
// @ts-nocheck            </div>
// @ts-nocheck            <div className="topbar-actions">
// @ts-nocheck              <button className="icon-btn" onClick={toggleTheme}>
// @ts-nocheck                {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
// @ts-nocheck              </button>
// @ts-nocheck              <button className="header-avatar" onClick={() => navigate('/profile')}>{initialsOf(name)}</button>
// @ts-nocheck            </div>
// @ts-nocheck          </header>
// @ts-nocheck
// @ts-nocheck          <main className="content">
// @ts-nocheck            {isAI ? <div className="ai-full-page" style={{ height: 'calc(100vh - 76px)', padding: 0 }}><ChatPanel full /></div> : children}
// @ts-nocheck          </main>
// @ts-nocheck        </div>
// @ts-nocheck
// @ts-nocheck        <aside className="ai-panel">
// @ts-nocheck          <ChatPanel />
// @ts-nocheck        </aside>
// @ts-nocheck      </div>
// @ts-nocheck
// @ts-nocheck      <nav className="bottom-nav">
// @ts-nocheck        <button className={`bn-item ${isHome ? 'active' : ''}`} onClick={() => navigate('/')}>
// @ts-nocheck          <Home size={24} /><span>Home</span>
// @ts-nocheck        </button>
// @ts-nocheck        <NavLink to="/ai-tutor" className={({ isActive }) => `bn-item ${isActive ? 'active' : ''}`}>
// @ts-nocheck          <BrainCircuit size={24} /><span>AI</span>
// @ts-nocheck        </NavLink>
// @ts-nocheck        <NavLink to="/documents" className={({ isActive }) => `bn-item ${isActive ? 'active' : ''}`}>
// @ts-nocheck          <FolderOpen size={24} /><span>Docs</span>
// @ts-nocheck        </NavLink>
// @ts-nocheck      </nav>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction HomePage() {
// @ts-nocheck  const { user, dashboard, loading } = useApp()
// @ts-nocheck  const navigate = useNavigate()
// @ts-nocheck  const name = (user.display_name || user.email.split('@')[0] || 'Student').trim().split(/\s+/)[0]
// @ts-nocheck  const timeGreeting = greetingForTime()
// @ts-nocheck  const courses = dashboard?.courses || []
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <div className="welcome-section">
// @ts-nocheck        <div>
// @ts-nocheck          <h1>{timeGreeting.greeting}, {name}</h1>
// @ts-nocheck          <p>{timeGreeting.prompt}</p>
// @ts-nocheck        </div>
// @ts-nocheck      </div>
// @ts-nocheck
// @ts-nocheck      <div className="home-tiles">
// @ts-nocheck        <button className="home-tile tile-modules" onClick={() => navigate('/modules')}>
// @ts-nocheck          <span className="tile-icon"><BookOpen size={24} color="#182238" /></span>
// @ts-nocheck          <strong>Courses</strong>
// @ts-nocheck        </button>
// @ts-nocheck        <button className="home-tile tile-test" onClick={() => navigate('/quick-test')}>
// @ts-nocheck          <span className="tile-icon"><Lightbulb size={24} color="#fff" /></span>
// @ts-nocheck          <strong>Teach me</strong>
// @ts-nocheck        </button>
// @ts-nocheck        <button className="home-tile tile-awake" onClick={() => navigate('/wake-up')}>
// @ts-nocheck          <span className="tile-icon"><Timer size={24} color="#182238" /></span>
// @ts-nocheck          <strong>Wake me</strong>
// @ts-nocheck        </button>
// @ts-nocheck        <button className="home-tile tile-timetable" onClick={() => navigate('/timetable')}>
// @ts-nocheck          <span className="tile-icon"><CalendarDays size={24} color="#182238" /></span>
// @ts-nocheck          <strong>Timetable</strong>
// @ts-nocheck        </button>
// @ts-nocheck      </div>
// @ts-nocheck
// @ts-nocheck      <div className="section-head">
// @ts-nocheck        <div><h2>Quick Links</h2><p>Jump right back in.</p></div>
// @ts-nocheck      </div>
// @ts-nocheck
// @ts-nocheck      <div className="quick-links-grid">
// @ts-nocheck        <div className="quick-link-card" onClick={() => navigate('/assignments')}>
// @ts-nocheck          <div className="quick-link-icon"><ClipboardList size={20} /></div>
// @ts-nocheck          <strong>Assignments</strong><span>2 pending</span>
// @ts-nocheck        </div>
// @ts-nocheck        <div className="quick-link-card" onClick={() => navigate('/upcoming')}>
// @ts-nocheck          <div className="quick-link-icon"><Clock size={20} /></div>
// @ts-nocheck          <strong>Upcoming</strong><span>Math quiz tomorrow</span>
// @ts-nocheck        </div>
// @ts-nocheck        <div className="quick-link-card" onClick={() => navigate('/work-with-me')}>
// @ts-nocheck          <div className="quick-link-icon"><Briefcase size={20} /></div>
// @ts-nocheck          <strong>Work With Me</strong><span>Book a tutor</span>
// @ts-nocheck        </div>
// @ts-nocheck        <div className="quick-link-card" onClick={() => navigate('/records')}>
// @ts-nocheck          <div className="quick-link-icon"><FileText size={20} /></div>
// @ts-nocheck          <strong>Records</strong><span>{loading ? 'Loading records…' : `${courses.length} courses`}</span>
// @ts-nocheck        </div>
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction DocumentsPage() {
// @ts-nocheck  const { api } = useApp()
// @ts-nocheck  const [docs, setDocs] = useState<DocumentRecord[]>([])
// @ts-nocheck  const [cat, setCat] = useState('All')
// @ts-nocheck  const [loading, setLoading] = useState(true)
// @ts-nocheck  const [uploading, setUploading] = useState(false)
// @ts-nocheck  const [dragging, setDragging] = useState(false)
// @ts-nocheck  const [error, setError] = useState('')
// @ts-nocheck  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
// @ts-nocheck  const [selectedIds, setSelectedIds] = useState<string[]>([])
// @ts-nocheck  const [selectionMode, setSelectionMode] = useState(false)
// @ts-nocheck  const fileInputRef = useRef<HTMLInputElement>(null)
// @ts-nocheck  const isMobile = isMobileDevice()
// @ts-nocheck
// @ts-nocheck  const loadDocuments = useCallback(async () => {
// @ts-nocheck    setLoading(true)
// @ts-nocheck    setError('')
// @ts-nocheck    try {
// @ts-nocheck      const result = await api('/api/documents')
// @ts-nocheck      setDocs(result.documents || [])
// @ts-nocheck    } catch (err) {
// @ts-nocheck      setError(err instanceof Error ? err.message : 'Could not load documents.')
// @ts-nocheck    } finally {
// @ts-nocheck      setLoading(false)
// @ts-nocheck    }
// @ts-nocheck  }, [api])
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    void loadDocuments()
// @ts-nocheck  }, [loadDocuments])
// @ts-nocheck
// @ts-nocheck  async function pollStatus(id: string) {
// @ts-nocheck    for (let i = 0; i < 30; i++) {
// @ts-nocheck      await new Promise(r => setTimeout(r, 2000))
// @ts-nocheck      try {
// @ts-nocheck        const res = await api(`/api/documents/${id}/status`)
// @ts-nocheck        const status = res.document?.processing_status
// @ts-nocheck        if (status === 'completed' || status === 'failed') {
// @ts-nocheck          await loadDocuments()
// @ts-nocheck          if (status === 'failed') setError('Document processing failed.')
// @ts-nocheck          return
// @ts-nocheck        }
// @ts-nocheck      } catch { }
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  async function handleUpload(file?: File) {
// @ts-nocheck    if (!file || uploading) return
// @ts-nocheck
// @ts-nocheck    const extension = file.name.split('.').pop()?.toLowerCase()
// @ts-nocheck    if (!['pdf', 'docx', 'txt', 'pptx', 'xlsx'].includes(extension || '')) {
// @ts-nocheck      setError('Only PDF, DOCX, TXT, PPTX and XLSX documents are supported.')
// @ts-nocheck      return
// @ts-nocheck    }
// @ts-nocheck    if (file.size > 10 * 1024 * 1024) {
// @ts-nocheck      setError('The maximum file size is 10 MB.')
// @ts-nocheck      return
// @ts-nocheck    }
// @ts-nocheck
// @ts-nocheck    setUploading(true)
// @ts-nocheck    setError('')
// @ts-nocheck
// @ts-nocheck    try {
// @ts-nocheck      const formData = new FormData()
// @ts-nocheck      formData.append('file', file)
// @ts-nocheck      formData.append('category', cat === 'Personal' ? 'Personal' : 'Course')
// @ts-nocheck
// @ts-nocheck      const result = await api('/api/documents/upload', { method: 'POST', body: formData })
// @ts-nocheck      if (!result.document?.id) throw new Error(result.message || 'The document could not be uploaded.')
// @ts-nocheck
// @ts-nocheck      await loadDocuments()
// @ts-nocheck      void pollStatus(result.document.id)
// @ts-nocheck    } catch (err) {
// @ts-nocheck      setError(err instanceof Error ? err.message : 'Document upload failed.')
// @ts-nocheck    } finally {
// @ts-nocheck      setUploading(false)
// @ts-nocheck      if (fileInputRef.current) fileInputRef.current.value = ''
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  async function handleDelete(id: string, name: string) {
// @ts-nocheck    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return
// @ts-nocheck    setOpenMenuId(null)
// @ts-nocheck    try {
// @ts-nocheck      await api(`/api/documents/${id}`, { method: 'DELETE' })
// @ts-nocheck      await loadDocuments()
// @ts-nocheck    } catch (err) {
// @ts-nocheck      alert(err instanceof Error ? err.message : 'Could not delete document.')
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  async function handleShare(doc: DocumentRecord) {
// @ts-nocheck    setOpenMenuId(null)
// @ts-nocheck    if (!doc.url) return
// @ts-nocheck
// @ts-nocheck    try {
// @ts-nocheck      const response = await fetch(doc.url)
// @ts-nocheck      const blob = await response.blob()
// @ts-nocheck      const file = new File([blob], doc.file_name, { type: doc.mime_type })
// @ts-nocheck
// @ts-nocheck      if (navigator.canShare && navigator.canShare({ files: [file] })) {
// @ts-nocheck        await navigator.share({
// @ts-nocheck          files: [file],
// @ts-nocheck          title: doc.file_name,
// @ts-nocheck          text: 'Here is the document from Learnova.',
// @ts-nocheck        })
// @ts-nocheck      } else {
// @ts-nocheck        await navigator.clipboard.writeText(doc.url)
// @ts-nocheck        alert('Sharing files is not supported on this browser. The link has been copied instead.')
// @ts-nocheck      }
// @ts-nocheck    } catch (err) {
// @ts-nocheck      console.error(err)
// @ts-nocheck      alert('Could not share the file. Make sure you are on a mobile device.')
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  function handleView(doc: DocumentRecord) {
// @ts-nocheck    setOpenMenuId(null)
// @ts-nocheck    if (!doc.url) return
// @ts-nocheck
// @ts-nocheck    let viewerUrl = doc.url
// @ts-nocheck    const isOfficeDoc = doc.mime_type?.includes("word") || doc.mime_type?.includes("excel") || doc.mime_type?.includes("spreadsheet")
// @ts-nocheck    
// @ts-nocheck    if (isOfficeDoc) {
// @ts-nocheck      viewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(doc.url)}`
// @ts-nocheck    }
// @ts-nocheck    
// @ts-nocheck    window.open(viewerUrl, "_blank")
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  function toggleSelection(id: string) {
// @ts-nocheck    setSelectedIds(prev => 
// @ts-nocheck      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
// @ts-nocheck    )
// @ts-nocheck    setSelectionMode(true)
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  async function deleteSelected() {
// @ts-nocheck    if (!window.confirm(`Are you sure you want to delete ${selectedIds.length} documents?`)) return
// @ts-nocheck    try {
// @ts-nocheck      await Promise.all(selectedIds.map(id => api(`/api/documents/${id}`, { method: 'DELETE' })))
// @ts-nocheck      setSelectedIds([])
// @ts-nocheck      setSelectionMode(false)
// @ts-nocheck      await loadDocuments()
// @ts-nocheck    } catch (err) {
// @ts-nocheck      alert(err instanceof Error ? err.message : 'Could not delete selected documents.')
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  async function shareSelected() {
// @ts-nocheck    const selectedDocs = docs.filter(d => selectedIds.includes(d.id))
// @ts-nocheck    if (!selectedDocs.length) return
// @ts-nocheck    
// @ts-nocheck    const doc = selectedDocs[0]
// @ts-nocheck    if (doc.url) {
// @ts-nocheck       await handleShare(doc)
// @ts-nocheck    } else {
// @ts-nocheck       alert("No links available to share.")
// @ts-nocheck    }
// @ts-nocheck    setSelectedIds([])
// @ts-nocheck    setSelectionMode(false)
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  const filtered = cat === 'All'
// @ts-nocheck    ? docs
// @ts-nocheck    : cat === 'Personal'
// @ts-nocheck      ? docs.filter(d => !d.course_id && d.category === 'Personal')
// @ts-nocheck      : docs.filter(d => !!d.course_id || d.category === 'Course')
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page" style={{ paddingBottom: selectionMode ? '100px' : '0', marginTop: '-20px' }}>
// @ts-nocheck      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
// @ts-nocheck        <h1 style={{ fontSize: 36, fontWeight: 800, margin: 0, letterSpacing: '-1px' }}>My Documents</h1>
// @ts-nocheck        {selectionMode && (
// @ts-nocheck          <button className="btn ghost" onClick={() => { setSelectedIds([]); setSelectionMode(false) }}>
// @ts-nocheck            Cancel Selection
// @ts-nocheck          </button>
// @ts-nocheck        )}
// @ts-nocheck      </div>
// @ts-nocheck
// @ts-nocheck      {!isMobile && !selectionMode && (
// @ts-nocheck        <div
// @ts-nocheck          onDragOver={e => { e.preventDefault(); setDragging(true) }}
// @ts-nocheck          onDragLeave={e => { e.preventDefault(); setDragging(false) }}
// @ts-nocheck          onDrop={e => { e.preventDefault(); setDragging(false); void handleUpload(e.dataTransfer.files?.[0]) }}
// @ts-nocheck          onClick={() => !uploading && fileInputRef.current?.click()}
// @ts-nocheck          style={{
// @ts-nocheck            border: `2px dashed ${dragging ? 'var(--brand)' : 'var(--line)'}`,
// @ts-nocheck            background: dragging ? 'var(--brand-soft)' : 'var(--surface)',
// @ts-nocheck            borderRadius: 18,
// @ts-nocheck            padding: 28,
// @ts-nocheck            textAlign: 'center',
// @ts-nocheck            cursor: uploading ? 'wait' : 'pointer',
// @ts-nocheck            marginBottom: 20
// @ts-nocheck          }}
// @ts-nocheck        >
// @ts-nocheck          <FolderOpen size={30} color="var(--brand)" />
// @ts-nocheck          <strong style={{ display: 'block', marginTop: 10 }}>
// @ts-nocheck            {uploading ? 'Uploading and processing...' : 'Drop a document here or click to upload'}
// @ts-nocheck          </strong>
// @ts-nocheck          <span style={{ display: 'block', color: 'var(--muted)', fontSize: 13, marginTop: 6 }}>
// @ts-nocheck            PDF, DOCX, TXT, PPTX or XLSX · Max 10 MB
// @ts-nocheck          </span>
// @ts-nocheck        </div>
// @ts-nocheck      )}
// @ts-nocheck
// @ts-nocheck      {error && (
// @ts-nocheck        <div style={{ padding: 12, borderRadius: 10, background: '#FFF0F0', color: 'var(--danger)', marginBottom: 18 }}>
// @ts-nocheck          {error}
// @ts-nocheck          <button className="icon-btn" style={{ float: 'right' }} onClick={() => setError('')}>
// @ts-nocheck            <X size={16} />
// @ts-nocheck          </button>
// @ts-nocheck        </div>
// @ts-nocheck      )}
// @ts-nocheck
// @ts-nocheck      {!selectionMode && (
// @ts-nocheck        <div className="chips" style={{ display: 'flex', gap: 10, marginBottom: 24, flexWrap: 'wrap' }}>
// @ts-nocheck          {['All', 'Course', 'Personal'].map(c => (
// @ts-nocheck            <button
// @ts-nocheck              key={c}
// @ts-nocheck              className={`chip ${cat === c ? 'active' : ''}`}
// @ts-nocheck              onClick={() => setCat(c)}
// @ts-nocheck              style={{
// @ts-nocheck                padding: '8px 16px',
// @ts-nocheck                borderRadius: 30,
// @ts-nocheck                border: '1px solid var(--line)',
// @ts-nocheck                background: cat === c ? 'var(--brand-soft)' : 'var(--surface)',
// @ts-nocheck                color: cat === c ? 'var(--brand)' : 'var(--muted)',
// @ts-nocheck                fontWeight: 700,
// @ts-nocheck                cursor: 'pointer'
// @ts-nocheck              }}
// @ts-nocheck            >
// @ts-nocheck              {c}
// @ts-nocheck            </button>
// @ts-nocheck          ))}
// @ts-nocheck        </div>
// @ts-nocheck      )}
// @ts-nocheck
// @ts-nocheck      {loading ? (
// @ts-nocheck        <Loading label="Loading documents..." />
// @ts-nocheck      ) : filtered.length ? (
// @ts-nocheck        <div className="doc-list">
// @ts-nocheck          {filtered.map(d => (
// @ts-nocheck            <div className="doc-card" key={d.id} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px' }}>
// @ts-nocheck              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
// @ts-nocheck                {selectionMode ? (
// @ts-nocheck                  <button onClick={() => toggleSelection(d.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0 }}>
// @ts-nocheck                    {selectedIds.includes(d.id) ? (
// @ts-nocheck                      <CheckCircle2 size={24} color="var(--brand)" />
// @ts-nocheck                    ) : (
// @ts-nocheck                      <div style={{ width: 24, height: 24, borderRadius: '50%', border: '2px solid var(--line)' }} />
// @ts-nocheck                    )}
// @ts-nocheck                  </button>
// @ts-nocheck                ) : (
// @ts-nocheck                  <div className="row-icon" style={{ background: '#fff0f0', color: '#DF535B', flexShrink: 0 }}>
// @ts-nocheck                    <FileText size={24} />
// @ts-nocheck                  </div>
// @ts-nocheck                )}
// @ts-nocheck                
// @ts-nocheck                <div className="row-main" onClick={() => selectionMode ? toggleSelection(d.id) : handleView(d)} style={{ cursor: 'pointer', minWidth: 0, flex: 1 }}>
// @ts-nocheck                  <strong style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.file_name}</strong>
// @ts-nocheck                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
// @ts-nocheck                    {typeof d.file_size === 'number' ? fmtSize(d.file_size) : 'Document'}
// @ts-nocheck                    {' • '}
// @ts-nocheck                    {d.category === 'Personal' ? 'Personal' : 'Course'}
// @ts-nocheck                    {' • '}
// @ts-nocheck                    {d.processing_status || 'Uploaded'}
// @ts-nocheck                  </span>
// @ts-nocheck                </div>
// @ts-nocheck              </div>
// @ts-nocheck
// @ts-nocheck              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
// @ts-nocheck                {d.processing_status === 'completed' ? (
// @ts-nocheck                  <span className="badge success">Ready</span>
// @ts-nocheck                ) : d.processing_status === 'failed' ? (
// @ts-nocheck                  <span className="badge danger">Failed</span>
// @ts-nocheck                ) : (
// @ts-nocheck                  <span className="badge warn">{d.processing_status || 'Pending'}</span>
// @ts-nocheck                )}
// @ts-nocheck
// @ts-nocheck                {!selectionMode && (
// @ts-nocheck                  <div style={{ position: 'relative' }}>
// @ts-nocheck                    <button 
// @ts-nocheck                      className="icon-btn" 
// @ts-nocheck                      onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === d.id ? null : d.id) }}
// @ts-nocheck                    >
// @ts-nocheck                      <MoreVertical size={20} />
// @ts-nocheck                    </button>
// @ts-nocheck
// @ts-nocheck                    {openMenuId === d.id && (
// @ts-nocheck                      <div style={{
// @ts-nocheck                        position: 'absolute',
// @ts-nocheck                        top: '100%',
// @ts-nocheck                        right: 0,
// @ts-nocheck                        marginTop: '4px',
// @ts-nocheck                        background: 'var(--surface)',
// @ts-nocheck                        border: '1px solid var(--line)',
// @ts-nocheck                        borderRadius: '12px',
// @ts-nocheck                        boxShadow: '0 10px 30px rgba(0,0,0,0.1)',
// @ts-nocheck                        zIndex: 100,
// @ts-nocheck                        minWidth: '160px',
// @ts-nocheck                        overflow: 'hidden'
// @ts-nocheck                      }}>
// @ts-nocheck                        {d.url && (
// @ts-nocheck                          <button 
// @ts-nocheck                            onClick={() => handleView(d)}
// @ts-nocheck                            style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: 'var(--ink)' }}
// @ts-nocheck                          >
// @ts-nocheck                            <Eye size={16} /> View
// @ts-nocheck                          </button>
// @ts-nocheck                        )}
// @ts-nocheck                        {d.url && (
// @ts-nocheck                          <button 
// @ts-nocheck                            onClick={() => handleShare(d)}
// @ts-nocheck                            style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: 'var(--ink)' }}
// @ts-nocheck                          >
// @ts-nocheck                            <Share2 size={16} /> Share
// @ts-nocheck                          </button>
// @ts-nocheck                        )}
// @ts-nocheck                        <button 
// @ts-nocheck                          onClick={() => handleDelete(d.id, d.file_name)}
// @ts-nocheck                          style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: 'var(--danger)' }}
// @ts-nocheck                        >
// @ts-nocheck                          <Trash2 size={16} /> Delete
// @ts-nocheck                        </button>
// @ts-nocheck                      </div>
// @ts-nocheck                    )}
// @ts-nocheck                  </div>
// @ts-nocheck                )}
// @ts-nocheck              </div>
// @ts-nocheck            </div>
// @ts-nocheck          ))}
// @ts-nocheck        </div>
// @ts-nocheck      ) : (
// @ts-nocheck        <Empty
// @ts-nocheck          title="No documents yet"
// @ts-nocheck          hint="Upload your first document. Jonathan can then answer questions using its contents."
// @ts-nocheck        />
// @ts-nocheck      )}
// @ts-nocheck
// @ts-nocheck      <input
// @ts-nocheck        type="file"
// @ts-nocheck        ref={fileInputRef}
// @ts-nocheck        accept=".pdf,.docx,.txt,.pptx,.xlsx"
// @ts-nocheck        onChange={e => void handleUpload(e.target.files?.[0])}
// @ts-nocheck        style={{ display: 'none' }}
// @ts-nocheck      />
// @ts-nocheck
// @ts-nocheck      {isMobile && !selectionMode && (
// @ts-nocheck        <button 
// @ts-nocheck          onClick={() => fileInputRef.current?.click()} 
// @ts-nocheck          title="Upload Document" 
// @ts-nocheck          disabled={uploading}
// @ts-nocheck          style={{
// @ts-nocheck            position: 'fixed',
// @ts-nocheck            bottom: 80,
// @ts-nocheck            right: 24,
// @ts-nocheck            width: 56,
// @ts-nocheck            height: 56,
// @ts-nocheck            borderRadius: 28,
// @ts-nocheck            background: 'var(--brand)',
// @ts-nocheck            color: 'white',
// @ts-nocheck            display: 'flex',
// @ts-nocheck            alignItems: 'center',
// @ts-nocheck            justifyContent: 'center',
// @ts-nocheck            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
// @ts-nocheck            border: 'none',
// @ts-nocheck            zIndex: 50
// @ts-nocheck          }}
// @ts-nocheck        >
// @ts-nocheck          {uploading ? <LoaderCircle className="spin" size={24} /> : <Plus size={24} />}
// @ts-nocheck        </button>
// @ts-nocheck      )}
// @ts-nocheck
// @ts-nocheck      {selectionMode && selectedIds.length > 0 && (
// @ts-nocheck        <div style={{
// @ts-nocheck          position: 'fixed',
// @ts-nocheck          bottom: 20,
// @ts-nocheck          left: '50%',
// @ts-nocheck          transform: 'translateX(-50%)',
// @ts-nocheck          background: 'var(--ink)',
// @ts-nocheck          padding: '12px 24px',
// @ts-nocheck          borderRadius: '30px',
// @ts-nocheck          display: 'flex',
// @ts-nocheck          gap: '16px',
// @ts-nocheck          boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
// @ts-nocheck          zIndex: 200
// @ts-nocheck        }}>
// @ts-nocheck          <span style={{ color: 'white', display: 'flex', alignItems: 'center' }}>
// @ts-nocheck            {selectedIds.length} selected
// @ts-nocheck          </span>
// @ts-nocheck          <button className="btn ghost" onClick={shareSelected} style={{ padding: '4px 12px', minHeight: 'auto', border: 'none', background: 'rgba(255,255,255,0.1)', color: 'white' }}>
// @ts-nocheck            <Share2 size={16} /> Share
// @ts-nocheck          </button>
// @ts-nocheck          <button className="btn danger" onClick={deleteSelected} style={{ padding: '4px 12px', minHeight: 'auto' }}>
// @ts-nocheck            <Trash2 size={16} /> Delete
// @ts-nocheck          </button>
// @ts-nocheck        </div>
// @ts-nocheck      )}
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction QuickTestPage() {
// @ts-nocheck  const { api } = useApp()
// @ts-nocheck  const [test, setTest] = useState<any>(null)
// @ts-nocheck  const [loading, setLoading] = useState(false)
// @ts-nocheck  const [answers, setAnswers] = useState<any>({})
// @ts-nocheck  const [submitted, setSubmitted] = useState(false)
// @ts-nocheck  const [score, setScore] = useState(0)
// @ts-nocheck
// @ts-nocheck  const generateTest = async () => {
// @ts-nocheck    setLoading(true)
// @ts-nocheck    setTest(null)
// @ts-nocheck    setSubmitted(false)
// @ts-nocheck    setScore(0)
// @ts-nocheck    setAnswers({})
// @ts-nocheck    try {
// @ts-nocheck      const res = await api("/api/ai/generate-test", { method: 'POST' })
// @ts-nocheck      if (res.test) setTest(res.test)
// @ts-nocheck      else alert(res.message || "Could not generate test. Upload a document first.")
// @ts-nocheck    } catch (err) {
// @ts-nocheck      console.error(err)
// @ts-nocheck      alert("Could not connect to the AI server.")
// @ts-nocheck    } finally {
// @ts-nocheck      setLoading(false)
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  const submitTest = () => {
// @ts-nocheck    let currentScore = 0
// @ts-nocheck    test.mcqs.forEach((mcq: any, i: number) => {
// @ts-nocheck      // Simple string check: if the user's selected answer starts with the correct letter
// @ts-nocheck      if (answers[i] && answers[i].trim().startsWith(mcq.answer)) {
// @ts-nocheck        currentScore += 1
// @ts-nocheck      }
// @ts-nocheck    })
// @ts-nocheck    setScore(currentScore)
// @ts-nocheck    setSubmitted(true)
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  if (loading) return <Loading label="Generating your test... ??" />
// @ts-nocheck
// @ts-nocheck  if (!test) {
// @ts-nocheck    return (
// @ts-nocheck      <div className="page">
// @ts-nocheck        <PageHead title="Quick Test" sub="Generate a custom test based on your latest uploaded document." />
// @ts-nocheck        <button className="btn" onClick={generateTest} style={{ marginTop: 20, alignSelf: 'flex-start' }}>
// @ts-nocheck          Generate Dynamic Test
// @ts-nocheck        </button>
// @ts-nocheck      </div>
// @ts-nocheck    )
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  if (submitted) {
// @ts-nocheck    return (
// @ts-nocheck      <div className="page">
// @ts-nocheck        <div className="exam-card" style={{ margin: '0 auto', textAlign: 'center' }}>
// @ts-nocheck          <Trophy size={48} color="var(--brand)" style={{ marginBottom: 16 }} />
// @ts-nocheck          <h2 style={{ fontSize: 32 }}>{score}/{test.mcqs.length}</h2>
// @ts-nocheck          <p style={{ color: 'var(--muted)', marginBottom: 24 }}>You scored {Math.round((score / test.mcqs.length) * 100)}%</p>
// @ts-nocheck          <button className="btn" onClick={generateTest}>Try Another Test</button>
// @ts-nocheck        </div>
// @ts-nocheck      </div>
// @ts-nocheck    )
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Your Dynamic Test" />
// @ts-nocheck      <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginTop: "20px" }}>
// @ts-nocheck        
// @ts-nocheck        {test.mcqs?.map((mcq: any, i: number) => (
// @ts-nocheck          <div key={i} className="card">
// @ts-nocheck            <h3>{i + 1}. {mcq.q}</h3>
// @ts-nocheck            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "16px" }}>
// @ts-nocheck              {mcq.options.map((opt: string, j: number) => (
// @ts-nocheck                <button
// @ts-nocheck                  key={j}
// @ts-nocheck                  className={`option ${answers[i] === opt ? "correct" : ""}`}
// @ts-nocheck                  onClick={() => setAnswers({ ...answers, [i]: opt })}
// @ts-nocheck                >
// @ts-nocheck                  {opt}
// @ts-nocheck                </button>
// @ts-nocheck              ))}
// @ts-nocheck            </div>
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck
// @ts-nocheck        {test.typed?.map((tq: any, i: number) => (
// @ts-nocheck          <div key={`typed-${i}`} className="card">
// @ts-nocheck            <h3>{test.mcqs.length + i + 1}. {tq.q}</h3>
// @ts-nocheck            <textarea
// @ts-nocheck              placeholder="Type your answer here..."
// @ts-nocheck              style={{ width: "100%", minHeight: "100px", marginTop: "16px", padding: "16px", borderRadius: "12px", border: "1px solid var(--line)", background: "var(--background)" }}
// @ts-nocheck            />
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck      </div>
// @ts-nocheck
// @ts-nocheck      <button className="btn" onClick={submitTest} style={{ marginTop: "20px", alignSelf: 'flex-start' }}>Submit Test</button>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction WakeUpPage() {
// @ts-nocheck  const { api, user } = useApp()
// @ts-nocheck  const [state, setState] = useState<'intro' | 'loading' | 'test' | 'result'>('intro')
// @ts-nocheck  const [questions, setQuestions] = useState<{ q: string; o: string[]; a: string; subject: string }[]>([])
// @ts-nocheck  const [currentQ, setCurrentQ] = useState(0)
// @ts-nocheck  const [score, setScore] = useState(0)
// @ts-nocheck  const [timeLeft, setTimeLeft] = useState(75)
// @ts-nocheck  const [answered, setAnswered] = useState(false)
// @ts-nocheck  const [timedOut, setTimedOut] = useState(false)
// @ts-nocheck  const [startedAt, setStartedAt] = useState(0)
// @ts-nocheck  const [elapsed, setElapsed] = useState(0)
// @ts-nocheck  const timerRef = useRef<number | null>(null)
// @ts-nocheck  const startRef = useRef(0)
// @ts-nocheck
// @ts-nocheck  const stopTimer = () => {
// @ts-nocheck    if (timerRef.current !== null) {
// @ts-nocheck      window.clearInterval(timerRef.current)
// @ts-nocheck      timerRef.current = null
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  const finishTest = (finalScore: number, ranOut = false) => {
// @ts-nocheck    stopTimer()
// @ts-nocheck    setScore(finalScore)
// @ts-nocheck    setTimedOut(ranOut)
// @ts-nocheck    setElapsed(Math.max(0, Math.round((Date.now() - startRef.current) / 1000)))
// @ts-nocheck    setState('result')
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  const startExam = async () => {
// @ts-nocheck    stopTimer()
// @ts-nocheck    setState('loading')
// @ts-nocheck    
// @ts-nocheck    try {
// @ts-nocheck      // Generate dynamic test based on the user's faculty and latest documents
// @ts-nocheck      const res = await api("/api/ai/generate-test", { method: 'POST' })
// @ts-nocheck      if (res.test && res.test.mcqs) {
// @ts-nocheck         const formattedQs = res.test.mcqs.map((m: any) => ({
// @ts-nocheck            q: m.q,
// @ts-nocheck            o: m.options,
// @ts-nocheck            a: m.answer,
// @ts-nocheck            subject: user.faculty || "General"
// @ts-nocheck         }))
// @ts-nocheck         setQuestions(formattedQs)
// @ts-nocheck      } else {
// @ts-nocheck         // Fallback if no doc uploaded
// @ts-nocheck         setQuestions([{q: "What is 2+2?", o: ["A. 3", "B. 4", "C. 5", "D. 6"], a: "B", subject: "Math"}])
// @ts-nocheck      }
// @ts-nocheck    } catch {
// @ts-nocheck      setQuestions([{q: "What is 2+2?", o: ["A. 3", "B. 4", "C. 5", "D. 6"], a: "B", subject: "Math"}])
// @ts-nocheck    }
// @ts-nocheck
// @ts-nocheck    setCurrentQ(0)
// @ts-nocheck    setScore(0)
// @ts-nocheck    setTimeLeft(75)
// @ts-nocheck    setAnswered(false)
// @ts-nocheck    setTimedOut(false)
// @ts-nocheck    setElapsed(0)
// @ts-nocheck    startRef.current = Date.now()
// @ts-nocheck    setState('test')
// @ts-nocheck
// @ts-nocheck    timerRef.current = window.setInterval(() => {
// @ts-nocheck      setTimeLeft(previous => {
// @ts-nocheck        if (previous <= 1) {
// @ts-nocheck          window.clearInterval(timerRef.current!)
// @ts-nocheck          timerRef.current = null
// @ts-nocheck          setTimedOut(true)
// @ts-nocheck          setState('result')
// @ts-nocheck          setElapsed(Math.max(0, Math.round((Date.now() - startRef.current) / 1000)))
// @ts-nocheck          return 0
// @ts-nocheck        }
// @ts-nocheck        return previous - 1
// @ts-nocheck      })
// @ts-nocheck    }, 1000)
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  const handleAnswer = (idx: number) => {
// @ts-nocheck    if (answered || state !== 'test') return
// @ts-nocheck    setAnswered(true)
// @ts-nocheck    
// @ts-nocheck    const correctOption = questions[currentQ].a.trim().charAt(0) // Get 'A', 'B', 'C', 'D'
// @ts-nocheck    const selectedOption = questions[currentQ].o[idx].trim().charAt(0)
// @ts-nocheck    
// @ts-nocheck    const isCorrect = correctOption === selectedOption
// @ts-nocheck    const nextScore = score + (isCorrect ? 1 : 0)
// @ts-nocheck    setScore(nextScore)
// @ts-nocheck    
// @ts-nocheck    window.setTimeout(() => {
// @ts-nocheck      if (currentQ + 1 >= questions.length) {
// @ts-nocheck        finishTest(nextScore)
// @ts-nocheck      } else {
// @ts-nocheck        setCurrentQ(c => c + 1)
// @ts-nocheck        setAnswered(false)
// @ts-nocheck      }
// @ts-nocheck    }, 350)
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  useEffect(() => () => stopTimer(), [])
// @ts-nocheck
// @ts-nocheck  if (state === 'loading') return <Loading label="Preparing your wake-up test..." />
// @ts-nocheck
// @ts-nocheck  if (state === 'intro') {
// @ts-nocheck    return (
// @ts-nocheck      <div className="page">
// @ts-nocheck        <PageHead title="Wake Me Up" sub="A short challenge to check your alertness." />
// @ts-nocheck        <div className="exam-container">
// @ts-nocheck          <div className="exam-card">
// @ts-nocheck            <AlertCircle size={48} color="var(--brand)" style={{ marginBottom: 24 }} />
// @ts-nocheck            <h2 className="exam-title">Are you alert and ready?</h2>
// @ts-nocheck            <p className="exam-desc">
// @ts-nocheck              This is an active challenge, not a reminder. Answer mixed questions
// @ts-nocheck              under a time limit. You must stay focused and respond to each question.
// @ts-nocheck            </p>
// @ts-nocheck            <div className="exam-stats">
// @ts-nocheck              <div className="exam-stat-item"><strong>10</strong><span>Questions</span></div>
// @ts-nocheck              <div className="exam-stat-item"><strong>75s</strong><span>Time limit</span></div>
// @ts-nocheck              <div className="exam-stat-item"><strong>8/10</strong><span>Pass mark</span></div>
// @ts-nocheck            </div>
// @ts-nocheck            <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 20 }}>
// @ts-nocheck              This is a study focus check, not a medical test or a guarantee that you are safe to drive or perform risky tasks.
// @ts-nocheck            </p>
// @ts-nocheck            <button className="btn" style={{ width: '100%', minHeight: 56, fontSize: 18 }} onClick={startExam}>
// @ts-nocheck              Start alertness test
// @ts-nocheck            </button>
// @ts-nocheck          </div>
// @ts-nocheck        </div>
// @ts-nocheck      </div>
// @ts-nocheck    )
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  if (state === 'test') {
// @ts-nocheck    const q = questions[currentQ]
// @ts-nocheck    return (
// @ts-nocheck      <div className="page">
// @ts-nocheck        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
// @ts-nocheck          <div style={{ fontWeight: 700, color: 'var(--brand)' }}>Question {currentQ + 1} of {questions.length}</div>
// @ts-nocheck          <div className="exam-timer" style={{ color: timeLeft <= 15 ? 'var(--danger)' : undefined }}>
// @ts-nocheck            {timeLeft}s
// @ts-nocheck          </div>
// @ts-nocheck        </div>
// @ts-nocheck        <div className="exam-card" style={{ padding: 32, maxWidth: '100%' }}>
// @ts-nocheck          <p style={{ fontSize: 12, fontWeight: 800, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 8 }}>
// @ts-nocheck            {q.subject}
// @ts-nocheck          </p>
// @ts-nocheck          <h2 style={{ fontSize: 24, marginBottom: 32 }}>{q.q}</h2>
// @ts-nocheck          <div className="stack">
// @ts-nocheck            {q.o.map((o, n) => (
// @ts-nocheck              <button
// @ts-nocheck                key={o}
// @ts-nocheck                disabled={answered}
// @ts-nocheck                onClick={() => handleAnswer(n)}
// @ts-nocheck                className={`option ${answered && o.trim().charAt(0) === q.a.trim().charAt(0) ? 'correct' : ''}`}
// @ts-nocheck                style={{ minHeight: 56 }}
// @ts-nocheck              >
// @ts-nocheck                {o}
// @ts-nocheck              </button>
// @ts-nocheck            ))}
// @ts-nocheck          </div>
// @ts-nocheck          <p style={{ marginTop: 20, color: 'var(--muted)', fontSize: 13 }}>
// @ts-nocheck            Stay focused. Your time is running.
// @ts-nocheck          </p>
// @ts-nocheck        </div>
// @ts-nocheck      </div>
// @ts-nocheck    )
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  const passed = score >= 8 && !timedOut
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <div className="exam-container">
// @ts-nocheck        <div className="exam-card">
// @ts-nocheck          {passed ? <Award size={64} color="var(--success)" style={{ marginBottom: 16 }} /> : <AlertCircle size={64} color="var(--danger)" style={{ marginBottom: 16 }} />}
// @ts-nocheck          <h2 className="exam-title">{passed ? 'Alertness check passed' : 'Stay focused and try again'}</h2>
// @ts-nocheck          <p className="exam-desc">
// @ts-nocheck            {timedOut ? 'The time limit ended before you completed the challenge.' : `You completed the challenge in ${elapsed} seconds.`}
// @ts-nocheck          </p>
// @ts-nocheck          <div style={{ fontSize: 72, fontWeight: 800, color: passed ? 'var(--success)' : 'var(--danger)', marginBottom: 12 }}>
// @ts-nocheck            {score}/10
// @ts-nocheck          </div>
// @ts-nocheck          <p style={{ color: 'var(--muted)', marginBottom: 28 }}>
// @ts-nocheck            {passed ? 'Good work. You answered at least 8 questions correctly within the time limit.' : 'You need at least 8 correct answers before time runs out.'}
// @ts-nocheck          </p>
// @ts-nocheck          <div style={{ display: 'flex', gap: 12 }}>
// @ts-nocheck            <button className="btn ghost" style={{ flex: 1 }} onClick={() => { stopTimer(); setState('intro') }}>Back</button>
// @ts-nocheck            <button className="btn" style={{ flex: 2 }} onClick={startExam}>Try again</button>
// @ts-nocheck          </div>
// @ts-nocheck        </div>
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction ModulesPage() {
// @ts-nocheck  const { dashboard, loading } = useApp()
// @ts-nocheck  const navigate = useNavigate()
// @ts-nocheck  const [params] = useSearchParams()
// @ts-nocheck  const q = (params.get('q') || '').toLowerCase()
// @ts-nocheck  const list = (dashboard?.courses ?? []).filter(c => !q || `${c.title} ${c.code || ''}`.toLowerCase().includes(q))
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="My modules" sub="Everything you are enrolled in" />
// @ts-nocheck      {loading ? <Loading /> : list.length ? (
// @ts-nocheck        <div className="grid c2">
// @ts-nocheck          {list.map(c => (
// @ts-nocheck            <button className="card" key={c.id} onClick={() => navigate(`/modules/${c.id}`)} style={{ cursor: 'pointer', textAlign: 'left' }}>
// @ts-nocheck              <div className="row-icon"><BookOpen size={20} /></div>
// @ts-nocheck              <h3>{c.title}</h3>
// @ts-nocheck              <p>{c.description || c.code || 'Module'}</p>
// @ts-nocheck              <div style={{ marginTop: 16 }}>
// @ts-nocheck                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
// @ts-nocheck                  <span>Progress</span><strong>{pct(c)}%</strong>
// @ts-nocheck                </div>
// @ts-nocheck                <div style={{ height: 7, background: 'var(--line)', borderRadius: 10, overflow: 'hidden' }}>
// @ts-nocheck                  <div style={{ width: `${pct(c)}%`, height: '100%', background: 'var(--brand)', borderRadius: 10 }} />
// @ts-nocheck                </div>
// @ts-nocheck              </div>
// @ts-nocheck            </button>
// @ts-nocheck          ))}
// @ts-nocheck        </div>
// @ts-nocheck      ) : <Empty title="No modules yet" hint="Enrolled modules will appear here." />}
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction CourseDetailsPage() {
// @ts-nocheck  const { courseId = '' } = useParams()
// @ts-nocheck  const { api } = useApp()
// @ts-nocheck  const navigate = useNavigate()
// @ts-nocheck  const [data, setData] = useState<ApiResult | null>(null)
// @ts-nocheck  const [error, setError] = useState('')
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    let cancelled = false
// @ts-nocheck    api(`/api/student/courses/${encodeURIComponent(courseId)}`)
// @ts-nocheck      .then(result => { if (!cancelled) setData(result) })
// @ts-nocheck      .catch(e => { if (!cancelled) setError(e.message) })
// @ts-nocheck    return () => { cancelled = true }
// @ts-nocheck  }, [courseId, api])
// @ts-nocheck
// @ts-nocheck  if (error) return <Empty title="Could not load module" hint={error} action={<button className="btn" onClick={() => navigate('/modules')}>Back</button>} />
// @ts-nocheck  if (!data?.course) return <Loading />
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <button className="back" onClick={() => navigate('/modules')}><ArrowLeft size={16} />Modules</button>
// @ts-nocheck      <PageHead title={data.course.title} sub={data.course.description || undefined} />
// @ts-nocheck      {data.lessons?.length ? (
// @ts-nocheck        <div className="doc-list">
// @ts-nocheck          {data.lessons.map(lesson => (
// @ts-nocheck            <button className="doc-card" key={lesson.id} onClick={() => navigate(`/lessons/${lesson.id}`)}>
// @ts-nocheck              <div className="row-icon"><BookOpen size={20} /></div>
// @ts-nocheck              <div className="row-main"><strong>{lesson.title}</strong><span>{lesson.completed ? 'Completed' : 'Not completed'}</span></div>
// @ts-nocheck              <ChevronRight size={18} />
// @ts-nocheck            </button>
// @ts-nocheck          ))}
// @ts-nocheck        </div>
// @ts-nocheck      ) : <Empty title="No lessons yet" hint="Lessons for this module will appear here." />}
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction LessonPage() {
// @ts-nocheck  const { lessonId = '' } = useParams()
// @ts-nocheck  const { api } = useApp()
// @ts-nocheck  const navigate = useNavigate()
// @ts-nocheck  const [data, setData] = useState<ApiResult | null>(null)
// @ts-nocheck  const [error, setError] = useState('')
// @ts-nocheck  const [completing, setCompleting] = useState(false)
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    let cancelled = false
// @ts-nocheck    api(`/api/student/lessons/${encodeURIComponent(lessonId)}`)
// @ts-nocheck      .then(result => { if (!cancelled) setData(result) })
// @ts-nocheck      .catch(e => { if (!cancelled) setError(e.message) })
// @ts-nocheck    return () => { cancelled = true }
// @ts-nocheck  }, [lessonId, api])
// @ts-nocheck
// @ts-nocheck  const markComplete = async () => {
// @ts-nocheck    setCompleting(true)
// @ts-nocheck    try {
// @ts-nocheck      await api(`/api/student/lessons/${encodeURIComponent(lessonId)}/complete`, { method: 'POST' })
// @ts-nocheck      setData(prev => prev ? { ...prev, completed: true } : null)
// @ts-nocheck    } catch (e) {
// @ts-nocheck      alert(e instanceof Error ? e.message : 'Could not mark lesson complete.')
// @ts-nocheck    } finally {
// @ts-nocheck      setCompleting(false)
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  if (error) return <Empty title="Could not load lesson" hint={error} />
// @ts-nocheck  if (!data?.lesson) return <Loading />
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <button className="back" onClick={() => navigate(`/modules/${data.lesson?.course_id}`)}>
// @ts-nocheck        <ArrowLeft size={16} />Back to module
// @ts-nocheck      </button>
// @ts-nocheck      <PageHead
// @ts-nocheck        title={data.lesson.title}
// @ts-nocheck        right={
// @ts-nocheck          data.completed ? (
// @ts-nocheck            <span className="badge success" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px' }}>
// @ts-nocheck              <Award size={16} /> Completed
// @ts-nocheck            </span>
// @ts-nocheck          ) : (
// @ts-nocheck            <button className="btn" onClick={markComplete} disabled={completing}>
// @ts-nocheck              {completing ? 'Saving...' : 'Mark as Complete'}
// @ts-nocheck            </button>
// @ts-nocheck          )
// @ts-nocheck        }
// @ts-nocheck      />
// @ts-nocheck      <div className="card" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>
// @ts-nocheck        {data.lesson.content || 'No lesson content is available yet.'}
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction TimeTablePage() {
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Timetable" />
// @ts-nocheck      <div className="grid c2">
// @ts-nocheck        {Object.entries(TIMETABLE).map(([day, classes]) => (
// @ts-nocheck          <div className="card" key={day}>
// @ts-nocheck            <h3>{day}</h3>
// @ts-nocheck            {classes.map(item => (
// @ts-nocheck              <p key={item.t} style={{ color: 'var(--muted)', fontSize: 14 }}>
// @ts-nocheck                {item.t} - {item.n} • {item.r}
// @ts-nocheck              </p>
// @ts-nocheck            ))}
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction AssignmentsPage() {
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Assignments" sub="Manage your pending work" />
// @ts-nocheck      <div className="doc-list">
// @ts-nocheck        {ASSIGNMENTS.map(a => (
// @ts-nocheck          <div className="doc-card" key={a.title}>
// @ts-nocheck            <div className="row-icon" style={{ background: a.status === 'graded' ? '#E8F8F1' : '#FFF4E5', color: a.status === 'graded' ? '#159B70' : '#D98A28' }}>
// @ts-nocheck              <ClipboardList size={20} />
// @ts-nocheck            </div>
// @ts-nocheck            <div className="row-main"><strong>{a.title}</strong><span>{a.course} • Due {rel(a.off)}</span></div>
// @ts-nocheck            <span className={`badge ${a.status === 'graded' ? 'success' : 'warn'}`}>
// @ts-nocheck              {a.status === 'graded' ? a.grade : 'Pending'}
// @ts-nocheck            </span>
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction UpcomingPage() {
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Upcoming" sub="Your schedule for the next few days" />
// @ts-nocheck      <div className="doc-list">
// @ts-nocheck        {UPCOMING.map(u => (
// @ts-nocheck          <div className="doc-card" key={u.title}>
// @ts-nocheck            <div className="row-icon"><Clock size={20} /></div>
// @ts-nocheck            <div className="row-main"><strong>{u.title}</strong><span>{u.type} • {rel(u.off)}</span></div>
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction NotificationsPage() {
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Notifications" sub="Stay updated" />
// @ts-nocheck      <div className="doc-list">
// @ts-nocheck        {NOTIFS0.map(n => (
// @ts-nocheck          <div className="doc-card" key={n.id} style={{ background: n.unread ? 'var(--brand-soft)' : 'var(--surface)' }}>
// @ts-nocheck            <div className="row-icon"><Bell size={20} /></div>
// @ts-nocheck            <div className="row-main"><strong>{n.title}</strong><span>{n.desc}</span></div>
// @ts-nocheck            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{n.time}</span>
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction WorkWithMePage() {
// @ts-nocheck  const tutors = [
// @ts-nocheck    { name: 'Dr. Sarah Jenkins', subject: 'Mathematics', rate: '$30/hr' },
// @ts-nocheck    { name: 'Prof. David Chen', subject: 'Physics', rate: '$25/hr' }
// @ts-nocheck  ]
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Work With Me" sub="Book 1-on-1 sessions with top tutors." />
// @ts-nocheck      <div className="grid c2">
// @ts-nocheck        {tutors.map(t => (
// @ts-nocheck          <div className="card" key={t.name}>
// @ts-nocheck            <div className="row-icon" style={{ marginBottom: 16 }}><User size={24} /></div>
// @ts-nocheck            <h3>{t.name}</h3>
// @ts-nocheck            <p style={{ color: 'var(--muted)', marginBottom: 16 }}>{t.subject} • {t.rate}</p>
// @ts-nocheck            <button className="btn soft" style={{ width: '100%', background: 'var(--brand-soft)', border: 'none' }}>
// @ts-nocheck              Request Session
// @ts-nocheck            </button>
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction ExplorePage() {
// @ts-nocheck  const resources = [
// @ts-nocheck    { title: 'Calculus Masterclass', type: 'Video', time: '45 min' },
// @ts-nocheck    { title: 'Shakespeare Study Guide', type: 'PDF', time: '12 pages' },
// @ts-nocheck    { title: 'Physics Formulas', type: 'Article', time: '5 min read' }
// @ts-nocheck  ]
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Explore" sub="Discover new resources" />
// @ts-nocheck      <div className="grid c2">
// @ts-nocheck        {resources.map(r => (
// @ts-nocheck          <div className="card" key={r.title}>
// @ts-nocheck            <div className="row-icon" style={{ marginBottom: 16 }}><Compass size={24} /></div>
// @ts-nocheck            <h3>{r.title}</h3>
// @ts-nocheck            <p style={{ color: 'var(--muted)' }}>{r.type} • {r.time}</p>
// @ts-nocheck          </div>
// @ts-nocheck        ))}
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction RecordsPage() {
// @ts-nocheck  const { dashboard, loading } = useApp()
// @ts-nocheck  const records = dashboard?.academic_records || []
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Academic Records" sub="Your recorded results" />
// @ts-nocheck      {loading ? <Loading /> : records.length ? (
// @ts-nocheck        <div className="doc-list">
// @ts-nocheck          {records.map(record => (
// @ts-nocheck            <div className="doc-card" key={record.id}>
// @ts-nocheck              <div className="row-icon"><FileText size={20} /></div>
// @ts-nocheck              <div className="row-main">
// @ts-nocheck                <strong>{record.assessment_name || 'Assessment'}</strong>
// @ts-nocheck                <span>{record.recorded_at ? new Date(record.recorded_at).toLocaleDateString() : 'Recorded result'}</span>
// @ts-nocheck              </div>
// @ts-nocheck              <strong>{record.score ?? 0}/{record.max_score ?? 100}</strong>
// @ts-nocheck            </div>
// @ts-nocheck          ))}
// @ts-nocheck        </div>
// @ts-nocheck      ) : <Empty title="No academic records yet" hint="Your recorded results will appear here." />}
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction AITutorPage() {
// @ts-nocheck  return null
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction ProfilePage() {
// @ts-nocheck  const { user, logout } = useApp()
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div className="page">
// @ts-nocheck      <PageHead title="Profile" />
// @ts-nocheck      <div className="card" style={{ padding: 40, textAlign: 'center' }}>
// @ts-nocheck        <div className="avatar" style={{ width: 80, height: 80, fontSize: 24, margin: '0 auto 20px' }}>
// @ts-nocheck          {initialsOf(user.display_name || user.email)}
// @ts-nocheck        </div>
// @ts-nocheck        <h2>{user.display_name || 'Student'}</h2>
// @ts-nocheck        <p style={{ color: 'var(--muted)', marginBottom: 24 }}>{user.email}</p>
// @ts-nocheck        <button className="btn danger" onClick={logout}>Sign Out</button>
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nochecktype AuthFields = {
// @ts-nocheck  email: string
// @ts-nocheck  password: string
// @ts-nocheck  name: string
// @ts-nocheck  phone: string
// @ts-nocheck  address: string
// @ts-nocheck  institution: string
// @ts-nocheck  faculty: string
// @ts-nocheck  year: string
// @ts-nocheck  level: string
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction AuthScreen({
// @ts-nocheck  onSubmit,
// @ts-nocheck  notice
// @ts-nocheck}: {
// @ts-nocheck  onSubmit: (mode: 'login' | 'register', f: AuthFields) => Promise<string>
// @ts-nocheck  notice: string
// @ts-nocheck}) {
// @ts-nocheck  const [mode, setMode] = useState<'login' | 'register'>('login')
// @ts-nocheck  const [f, setF] = useState<AuthFields>({
// @ts-nocheck    email: '', password: '', name: '', phone: '', address: '',
// @ts-nocheck    institution: '', faculty: '', year: '', level: 'Intermediate'
// @ts-nocheck  })
// @ts-nocheck  const [error, setError] = useState('')
// @ts-nocheck  const [busy, setBusy] = useState(false)
// @ts-nocheck  const [show, setShow] = useState(false)
// @ts-nocheck
// @ts-nocheck  const set = (k: keyof AuthFields) => (e: React.ChangeEvent<HTMLInputElement>) =>
// @ts-nocheck    setF(p => ({ ...p, [k]: e.target.value }))
// @ts-nocheck
// @ts-nocheck  async function submit(e: FormEvent) {
// @ts-nocheck    e.preventDefault()
// @ts-nocheck    setError('')
// @ts-nocheck
// @ts-nocheck    if (!f.email.trim() || !f.password) {
// @ts-nocheck      setError('Enter email and password.')
// @ts-nocheck      return
// @ts-nocheck    }
// @ts-nocheck
// @ts-nocheck    if (mode === 'register' && !f.name.trim()) {
// @ts-nocheck      setError('Enter your full name.')
// @ts-nocheck      return
// @ts-nocheck    }
// @ts-nocheck
// @ts-nocheck    setBusy(true)
// @ts-nocheck    try {
// @ts-nocheck      const msg = await onSubmit(mode, f)
// @ts-nocheck      if (msg) setError(msg)
// @ts-nocheck    } finally {
// @ts-nocheck      setBusy(false)
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', background: 'var(--background)', padding: 20 }}>
// @ts-nocheck      <div className="card" style={{ width: '100%', maxWidth: 440, padding: 40 }}>
// @ts-nocheck        <div className="brand" style={{ justifyContent: 'center', marginBottom: 24 }}>
// @ts-nocheck          <div className="brand-icon"><GraduationCap size={22} /></div>
// @ts-nocheck          <strong>Learnova</strong>
// @ts-nocheck        </div>
// @ts-nocheck        <h2 style={{ textAlign: 'center', marginBottom: 24 }}>
// @ts-nocheck          {mode === 'login' ? 'Welcome back' : 'Create account'}
// @ts-nocheck        </h2>
// @ts-nocheck
// @ts-nocheck        {notice && <div style={{ color: 'var(--muted)', marginBottom: 16, textAlign: 'center', fontSize: 14 }}>{notice}</div>}
// @ts-nocheck        {error && <div style={{ color: 'var(--danger)', marginBottom: 16, textAlign: 'center', fontSize: 14, background: '#FFF0F0', padding: 10, borderRadius: 8 }}>{error}</div>}
// @ts-nocheck
// @ts-nocheck        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
// @ts-nocheck          {mode === 'register' && (
// @ts-nocheck            <>
// @ts-nocheck              <input required placeholder="Full Name" value={f.name} onChange={set('name')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
// @ts-nocheck              <input placeholder="Phone Number (+1234567890)" value={f.phone} onChange={set('phone')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
// @ts-nocheck              <input placeholder="Address" value={f.address} onChange={set('address')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
// @ts-nocheck              <input placeholder="Institution" value={f.institution} onChange={set('institution')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
// @ts-nocheck              <input placeholder="Faculty" value={f.faculty} onChange={set('faculty')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
// @ts-nocheck              <input placeholder="Academic year" value={f.year} onChange={set('year')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
// @ts-nocheck            </>
// @ts-nocheck          )}
// @ts-nocheck
// @ts-nocheck          <input type="email" required placeholder="Email" value={f.email} onChange={set('email')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
// @ts-nocheck
// @ts-nocheck          <div style={{ position: 'relative' }}>
// @ts-nocheck            <input
// @ts-nocheck              required
// @ts-nocheck              type={show ? 'text' : 'password'}
// @ts-nocheck              placeholder="Password"
// @ts-nocheck              value={f.password}
// @ts-nocheck              onChange={set('password')}
// @ts-nocheck              style={{ width: '100%', padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }}
// @ts-nocheck            />
// @ts-nocheck            <button type="button" onClick={() => setShow(!show)} style={{ position: 'absolute', right: 14, top: 14, background: 'none', border: 'none', color: 'var(--muted)' }}>
// @ts-nocheck              {show ? <EyeOff size={18} /> : <Eye size={18} />}
// @ts-nocheck            </button>
// @ts-nocheck          </div>
// @ts-nocheck
// @ts-nocheck          <button type="submit" className="btn" style={{ marginTop: 8 }} disabled={busy}>
// @ts-nocheck            {busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Register'}
// @ts-nocheck          </button>
// @ts-nocheck        </form>
// @ts-nocheck
// @ts-nocheck        <p style={{ textAlign: 'center', marginTop: 24, fontSize: 14, color: 'var(--muted)' }}>
// @ts-nocheck          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
// @ts-nocheck          <button
// @ts-nocheck            type="button"
// @ts-nocheck            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}
// @ts-nocheck            style={{ background: 'none', border: 'none', color: 'var(--brand)', fontWeight: 700, cursor: 'pointer' }}
// @ts-nocheck          >
// @ts-nocheck            {mode === 'login' ? 'Sign up' : 'Log in'}
// @ts-nocheck          </button>
// @ts-nocheck        </p>
// @ts-nocheck      </div>
// @ts-nocheck    </div>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckfunction MainApp() {
// @ts-nocheck  const [accessToken, setAccessToken] = useState('')
// @ts-nocheck  const [sessionId, setSessionId] = useState('')
// @ts-nocheck  const [user, setUser] = useState<AuthUser | null>(null)
// @ts-nocheck  const [authLoading, setAuthLoading] = useState(true)
// @ts-nocheck  const [notice, setNotice] = useState('')
// @ts-nocheck  const [dashboard, setDashboard] = useState<ApiResult | null>(null)
// @ts-nocheck  const [dashLoading, setDashLoading] = useState(false)
// @ts-nocheck  const [activeCategory, setActiveCategory] = useState('Explore')
// @ts-nocheck  const [messages, setMessages] = useState<Msg[]>([
// @ts-nocheck    { role: 'ai', text: 'Hi, I am Jonathan. What would you like to learn today?' }
// @ts-nocheck  ])
// @ts-nocheck
// @ts-nocheck  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
// @ts-nocheck    try {
// @ts-nocheck      const t = localStorage.getItem('learnova_theme')
// @ts-nocheck      if (t === 'dark' || t === 'light') return t
// @ts-nocheck    } catch { }
// @ts-nocheck    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
// @ts-nocheck  })
// @ts-nocheck
// @ts-nocheck  const navigate = useNavigate()
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    document.documentElement.dataset.theme = theme
// @ts-nocheck    try { localStorage.setItem('learnova_theme', theme) } catch { }
// @ts-nocheck  }, [theme])
// @ts-nocheck
// @ts-nocheck  const api = useCallback(
// @ts-nocheck    (path: string, options: RequestInit = {}) => request(path, options, accessToken, sessionId),
// @ts-nocheck    [accessToken, sessionId]
// @ts-nocheck  )
// @ts-nocheck
// @ts-nocheck  function saveSession(token: string, id: string) {
// @ts-nocheck    sessionStorage.setItem('learnova_access_token', token)
// @ts-nocheck    sessionStorage.setItem('learnova_session_id', id)
// @ts-nocheck    setAccessToken(token)
// @ts-nocheck    setSessionId(id)
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  function clearSession() {
// @ts-nocheck    sessionStorage.removeItem('learnova_access_token')
// @ts-nocheck    sessionStorage.removeItem('learnova_session_id')
// @ts-nocheck    setAccessToken('')
// @ts-nocheck    setSessionId('')
// @ts-nocheck    setUser(null)
// @ts-nocheck    setDashboard(null)
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    let cancelled = false
// @ts-nocheck
// @ts-nocheck    ;(async () => {
// @ts-nocheck      const token = sessionStorage.getItem('learnova_access_token')
// @ts-nocheck      const id = sessionStorage.getItem('learnova_session_id')
// @ts-nocheck
// @ts-nocheck      if (!token || !id) {
// @ts-nocheck        if (!cancelled) setAuthLoading(false)
// @ts-nocheck        return
// @ts-nocheck      }
// @ts-nocheck
// @ts-nocheck      try {
// @ts-nocheck        const result = await request('/api/auth/me', {}, token, id)
// @ts-nocheck        if (cancelled) return
// @ts-nocheck        if (!result.user?.id) throw new Error('Invalid session')
// @ts-nocheck
// @ts-nocheck        setAccessToken(token)
// @ts-nocheck        setSessionId(id)
// @ts-nocheck        setUser(createAuthUser(result))
// @ts-nocheck      } catch {
// @ts-nocheck        if (!cancelled) {
// @ts-nocheck          clearSession()
// @ts-nocheck          setNotice('Your session expired. Please sign in again.')
// @ts-nocheck        }
// @ts-nocheck      } finally {
// @ts-nocheck        if (!cancelled) setAuthLoading(false)
// @ts-nocheck      }
// @ts-nocheck    })()
// @ts-nocheck
// @ts-nocheck    return () => { cancelled = true }
// @ts-nocheck  }, [])
// @ts-nocheck
// @ts-nocheck  const refresh = useCallback(async () => {
// @ts-nocheck    if (!accessToken || !sessionId) return
// @ts-nocheck    try {
// @ts-nocheck      setDashboard(await request('/api/student/dashboard', {}, accessToken, sessionId))
// @ts-nocheck    } catch (e) {
// @ts-nocheck      console.error(e)
// @ts-nocheck    }
// @ts-nocheck  }, [accessToken, sessionId])
// @ts-nocheck
// @ts-nocheck  useEffect(() => {
// @ts-nocheck    if (!user || !accessToken || !sessionId) return
// @ts-nocheck
// @ts-nocheck    let cancelled = false
// @ts-nocheck    setDashLoading(true)
// @ts-nocheck
// @ts-nocheck    request('/api/student/dashboard', {}, accessToken, sessionId)
// @ts-nocheck      .then(result => { if (!cancelled) setDashboard(result) })
// @ts-nocheck      .catch(error => { if (!cancelled) console.error(error) })
// @ts-nocheck      .finally(() => { if (!cancelled) setDashLoading(false) })
// @ts-nocheck
// @ts-nocheck    return () => { cancelled = true }
// @ts-nocheck  }, [user, accessToken, sessionId])
// @ts-nocheck
// @ts-nocheck  async function handleAuth(mode: 'login' | 'register', f: AuthFields): Promise<string> {
// @ts-nocheck    try {
// @ts-nocheck      const body = mode === 'login'
// @ts-nocheck        ? { email: f.email.trim(), password: f.password, deviceLabel: getDeviceLabel() }
// @ts-nocheck        : {
// @ts-nocheck            email: f.email.trim(), password: f.password, displayName: f.name.trim(),
// @ts-nocheck            phoneNumber: f.phone.trim(), address: f.address.trim(), institution: f.institution.trim(),
// @ts-nocheck            faculty: f.faculty.trim(), academicYear: f.year, englishLevel: f.level, deviceLabel: getDeviceLabel()
// @ts-nocheck          }
// @ts-nocheck
// @ts-nocheck      const result = await request(
// @ts-nocheck        mode === 'login' ? '/api/auth/login' : '/api/auth/register',
// @ts-nocheck        { method: 'POST', body: JSON.stringify(body) }
// @ts-nocheck      ) as AuthResponse
// @ts-nocheck
// @ts-nocheck      const token = result.session?.access_token || result.access_token
// @ts-nocheck      const id = result.session?.session_id || result.session_id
// @ts-nocheck
// @ts-nocheck      if (!token || !id) throw new Error(result.message || 'No session returned.')
// @ts-nocheck
// @ts-nocheck      saveSession(token, id)
// @ts-nocheck      setUser(createAuthUser(await request('/api/auth/me', {}, token, id)))
// @ts-nocheck      setNotice('')
// @ts-nocheck      navigate('/')
// @ts-nocheck      return ''
// @ts-nocheck    } catch (e) {
// @ts-nocheck      return e instanceof Error ? e.message : 'Authentication failed.'
// @ts-nocheck    }
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  async function logout() {
// @ts-nocheck    try {
// @ts-nocheck      if (accessToken && sessionId) {
// @ts-nocheck        await request('/api/auth/logout', { method: 'POST' }, accessToken, sessionId)
// @ts-nocheck      }
// @ts-nocheck    } catch (e) {
// @ts-nocheck      console.error(e)
// @ts-nocheck    }
// @ts-nocheck
// @ts-nocheck    clearSession()
// @ts-nocheck    navigate('/')
// @ts-nocheck    setNotice('Signed out.')
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  if (authLoading) {
// @ts-nocheck    return (
// @ts-nocheck      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
// @ts-nocheck        <LoaderCircle className="spin" size={32} />
// @ts-nocheck      </div>
// @ts-nocheck    )
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  if (!user) return <AuthScreen onSubmit={handleAuth} notice={notice} />
// @ts-nocheck
// @ts-nocheck  const ctx: Ctx = {
// @ts-nocheck    user, dashboard, loading: dashLoading, api, refresh,
// @ts-nocheck    logout: () => { void logout() }, theme,
// @ts-nocheck    toggleTheme: () => setTheme(t => t === 'dark' ? 'light' : 'dark'),
// @ts-nocheck    messages, setMessages, activeCategory, setActiveCategory
// @ts-nocheck  }
// @ts-nocheck
// @ts-nocheck  return (
// @ts-nocheck    <AppCtx.Provider value={ctx}>
// @ts-nocheck      <AppLayout>
// @ts-nocheck        <Routes>
// @ts-nocheck          <Route path="/" element={<HomePage />} />
// @ts-nocheck          <Route path="/modules" element={<ModulesPage />} />
// @ts-nocheck          <Route path="/modules/:courseId" element={<CourseDetailsPage />} />
// @ts-nocheck          <Route path="/lessons/:lessonId" element={<LessonPage />} />
// @ts-nocheck          <Route path="/ai-tutor" element={<AITutorPage />} />
// @ts-nocheck          <Route path="/documents" element={<DocumentsPage />} />
// @ts-nocheck          <Route path="/profile" element={<ProfilePage />} />
// @ts-nocheck          <Route path="/quick-test" element={<QuickTestPage />} />
// @ts-nocheck          <Route path="/wake-up" element={<WakeUpPage />} />
// @ts-nocheck          <Route path="/work-with-me" element={<WorkWithMePage />} />
// @ts-nocheck          <Route path="/timetable" element={<TimeTablePage />} />
// @ts-nocheck          <Route path="/assignments" element={<AssignmentsPage />} />
// @ts-nocheck          <Route path="/upcoming" element={<UpcomingPage />} />
// @ts-nocheck          <Route path="/notifications" element={<NotificationsPage />} />
// @ts-nocheck          <Route path="/explore" element={<ExplorePage />} />
// @ts-nocheck          <Route path="/records" element={<RecordsPage />} />
// @ts-nocheck          <Route path="*" element={<Navigate to="/" replace />} />
// @ts-nocheck        </Routes>
// @ts-nocheck      </AppLayout>
// @ts-nocheck    </AppCtx.Provider>
// @ts-nocheck  )
// @ts-nocheck}
// @ts-nocheck
// @ts-nocheckexport default function App() {
// @ts-nocheck  return (
// @ts-nocheck    <BrowserRouter>
// @ts-nocheck      <MainApp />
// @ts-nocheck    </BrowserRouter>
// @ts-nocheck  )
// @ts-nocheck}
