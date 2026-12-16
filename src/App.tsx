// @ts-nocheck
import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type Dispatch, type FormEvent, type ReactNode, type SetStateAction
} from 'react'
import {
  BrowserRouter, Routes, Route, NavLink, Navigate,
  useNavigate, useLocation, useParams
} from 'react-router-dom'
import {
  GraduationCap, BookOpen, CalendarDays, BrainCircuit, Search,
  Menu, User, LoaderCircle, Target, FileText, Bell, Compass,
  ClipboardList, Clock, Briefcase, FolderOpen, Home, Plus, Send,
  ChevronRight, ArrowLeft, X, Moon, Sun, Eye, EyeOff, Trophy,
  Settings, Lightbulb, MoreVertical, Mic, Timer, Award, AlertCircle,
  Trash2, Share2, CheckCircle2, Sparkles, Shield
} from 'lucide-react'
import './App.css'
import './Auth.css'

import VibeClassroom from './pages/VibeClassroom'
import AdminDashboard from './pages/AdminDashboard'
import MyClass from './pages/MyClass'

const API_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? `http://${window.location.hostname}:4000` : '')
).replace(/\/+$/, '')

type StudentMetadata = {
  display_name?: string
  phone_number?: string
  phone?: string
  address?: string
  institution?: string
  faculty?: string
  academic_year?: string
  english_level?: string
}

type AuthUser = {
  id: string
  email: string
  display_name?: string
  role?: string
  avatar_url?: string | null
  phone_number?: string
  address?: string
  institution?: string
  faculty?: string
  academic_year?: string
  english_level?: string
}

type AuthResponse = {
  success?: boolean
  message?: string
  session?: { access_token?: string; session_id?: string }
  access_token?: string
  session_id?: string
}

type DashboardCourse = {
  id: string
  title: string
  code?: string | null
  description?: string | null
  total_lessons?: number
  completed_lessons?: number
  progress?: number
  progress_percentage?: number
  progress_percent?: number
  level?: string | null
}

type DocumentRecord = {
  id: string
  file_name: string
  file_path?: string
  file_size?: number
  mime_type?: string
  course_id?: string | null
  category?: string
  processing_status?: string
  processing_error?: string
  created_at?: string
  url?: string
  ai_course_title?: string
  ai_subject?: string
  ai_summary?: string
  course_code?: string | null
  program?: string | null
  faculty?: string | null
  year_level?: string | null
  institution?: string | null
  tags?: string[]
  confirmed?: boolean
}

type CourseLesson = {
  id: string
  course_id: string
  title: string
  content?: string | null
  position?: number
  completed?: boolean
  document?: DocumentRecord
  documents?: DocumentRecord[]
}

type AcademicRecord = {
  id: string
  course_id?: string
  assessment_name?: string
  score?: number
  max_score?: number
  feedback?: string | null
  recorded_at?: string
}

type ApiResult = {
  success?: boolean
  message?: string
  reply?: string
  lesson?: any
  user?: { id: string; email?: string; metadata?: StudentMetadata }
  profile?: { display_name?: string; role?: string; avatar_url?: string | null }
  summary?: any
  courses?: DashboardCourse[]
  academic_records?: AcademicRecord[]
  course?: DashboardCourse
  lessons?: CourseLesson[]
  completed?: boolean
  document?: DocumentRecord
  documents?: DocumentRecord[]
  test?: any
  cached?: boolean
}

type Msg = { role: 'user' | 'ai'; text: string; isJson?: boolean; jsonData?: any }

type Ctx = {
  user: AuthUser
  dashboard: ApiResult | null
  loading: boolean
  api: (path: string, options?: RequestInit) => Promise<ApiResult>
  refresh: () => Promise<void>
  logout: () => void
  theme: 'light' | 'dark'
  toggleTheme: () => void
  messages: Msg[]
  setMessages: Dispatch<SetStateAction<Msg[]>>
  activeCategory: string
  setActiveCategory: Dispatch<SetStateAction<string>>
}

const AppCtx = createContext<Ctx>(null as unknown as Ctx)
const useApp = () => useContext(AppCtx)

const rel = (n: number) =>
  n < 0 ? 'Past due' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`

const fmtSize = (b: number) =>
  b === 0 ? '0 KB' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

const pct = (c: DashboardCourse) => {
  const v = c.progress_percentage ?? c.progress_percent ?? c.progress
  if (typeof v === 'number') return Math.max(0, Math.min(100, Math.round(v)))
  return c.total_lessons ? Math.round(((c.completed_lessons || 0) / c.total_lessons) * 100) : 0
}

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'S'

const greetingForTime = () => {
  const hour = new Date().getHours()
  if (hour < 12) return { greeting: 'Good morning', prompt: 'Ready to make today count?' }
  if (hour < 17) return { greeting: 'Good afternoon', prompt: 'What would you like to work on?' }
  if (hour < 21) return { greeting: 'Good evening', prompt: "Let's make some progress before the day ends." }
  return { greeting: 'Hello', prompt: "Taking a late study session? What's on your mind?" }
}

const ASSIGNMENTS = [
  { title: 'Calculus problem set', course: 'Mathematics', off: 1, status: 'pending' },
  { title: 'Essay on Shakespeare', course: 'English', off: 3, status: 'pending' },
  { title: 'Cell structure diagram', course: 'Biology', off: 6, status: 'pending' },
  { title: 'Physics lab report', course: 'Physics', off: -7, status: 'graded', grade: '88%' }
]

const UPCOMING = [
  { off: 1, title: 'Math quiz', type: 'Test' },
  { off: 3, title: 'Submit Shakespeare essay', type: 'Assignment' },
  { off: 5, title: 'Physics lab session', type: 'Class' },
  { off: 9, title: 'Biology midterm', type: 'Exam' }
]

const NOTIFS0 = [
  { id: 1, title: 'New grade posted', desc: 'Your physics lab report has been graded.', time: '2 hours ago', unread: true },
  { id: 2, title: 'Class reminder', desc: 'Mathematics starts in 30 minutes.', time: '5 hours ago', unread: true },
  { id: 3, title: 'Welcome to Learnova', desc: 'Open a module to start your first lesson.', time: 'Yesterday', unread: false }
]

async function request(
  path: string,
  options: RequestInit = {},
  token?: string,
  session?: string
): Promise<ApiResult> {
  if (!API_URL) throw new Error('The production API URL is missing.')
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (session) headers.set('x-learnova-session', session)

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers })
  } catch {
    throw new Error('Could not connect to Learnova server.')
  }

  const result = (await response.json().catch(() => ({}))) as ApiResult
  if (!response.ok || result.success === false) {
    throw new Error(result.message || `Request failed (${response.status}).`)
  }
  return result
}

const getDeviceLabel = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop'

const isMobileDevice = () => {
  if (typeof window === 'undefined') return false
  return window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
}

function createAuthUser(result: ApiResult): AuthUser {
  const m = result.user?.metadata || {}
  return {
    id: result.user?.id || '',
    email: result.user?.email || '',
    display_name: result.profile?.display_name || m.display_name || '',
    role: result.profile?.role || 'student',
    avatar_url: result.profile?.avatar_url || null,
    phone_number: m.phone_number || m.phone || '',
    address: m.address || '',
    institution: m.institution || '',
    faculty: m.faculty || '',
    academic_year: m.academic_year || '',
    english_level: m.english_level || ''
  }
}

const Loading = ({ label = 'Loading…' }: { label?: string }) => (
  <div style={{ minHeight: '50vh', display: 'grid', placeItems: 'center', color: 'var(--brand)' }}>
    <LoaderCircle className="spin" size={32} aria-label={label} />
  </div>
)

const Empty = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
  <div
    className="empty"
    style={{
      padding: 48,
      textAlign: 'center',
      border: '2px dashed var(--line)',
      borderRadius: 24,
      background: 'var(--surface)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 8,
    }}
  >
    <strong style={{ display: 'block', fontSize: 18 }}>{title}</strong>
    {hint && <span style={{ display: 'block', color: 'var(--muted)', fontSize: 14 }}>{hint}</span>}
    {action}
  </div>
)

const PageHead = ({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) => (
  <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
    <div>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </div>
    {right}
  </div>
)

function ChatPanel({ full, onClose }: { full?: boolean; onClose?: () => void }) {
  const { messages, setMessages, api } = useApp()
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [selectedDocument, setSelectedDocument] = useState<DocumentRecord | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing, selectedDocument])

  async function uploadDocument(file: File) {
    const extension = file.name.split('.').pop()?.toLowerCase()
    if (!['pdf', 'docx', 'txt', 'pptx', 'xlsx'].includes(extension || '')) {
      setUploadError('Please upload a PDF, DOCX, TXT, PPTX or XLSX file.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('The maximum file size is 10 MB.')
      return
    }

    setUploading(true)
    setUploadError('')

    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', 'Personal')

      const result = await api('/api/documents/upload', { method: 'POST', body: formData })
      if (!result.document?.id) throw new Error(result.message || 'The document could not be uploaded.')

      let doc = result.document
      for (let i = 0; i < 30 && doc.processing_status !== 'completed' && doc.processing_status !== 'failed'; i++) {
        await new Promise(r => setTimeout(r, 2000))
        try {
          const status = await api(`/api/documents/${doc.id}/status`)
          if (status.document) doc = { ...doc, ...status.document }
        } catch { }
      }

      if (doc.processing_status === 'failed') throw new Error('Document processing failed.')

      setSelectedDocument(doc)
      setMessages(previous => [
        ...previous,
        {
          role: 'ai',
          text: result.cached
            ? `"${doc.file_name}" was already in the library — loaded the saved version.`
            : `I've processed "${doc.file_name}". You can now ask me questions about its contents.`
        }
      ])
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Document upload failed.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function send(text: string) {
    const t = text.trim()
    if (!t || typing || uploading) return

    setMessages(previous => [...previous, { role: 'user', text: t }])
    setInput('')
    setTyping(true)

    try {
      const result = await api('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: t, documentId: selectedDocument?.id })
      })

      let isJson = false
      let jsonData = null
      const replyText = result.reply || ''

      if (replyText.trim().startsWith('{') && replyText.trim().endsWith('}')) {
        try {
          const parsed = JSON.parse(replyText)
          if (parsed.mcqs || parsed.typed) {
            isJson = true
            jsonData = parsed
          }
        } catch { }
      }

      setMessages(previous => [
        ...previous,
        {
          role: 'ai',
          text: isJson ? 'Here is your generated test. You can take it below.' : (result.reply || 'Sorry, I could not process that.'),
          isJson,
          jsonData
        }
      ])
    } catch (error) {
      setMessages(previous => [
        ...previous,
        { role: 'ai', text: error instanceof Error ? error.message : 'Jonathan is temporarily unavailable.' }
      ])
    } finally {
      setTyping(false)
    }
  }

  const handleTakeTest = (jsonData: any) => {
    localStorage.setItem('learnova_pending_test', JSON.stringify(jsonData))
    navigate('/quick-test')
  }

  return (
    <div className={`chat ${full ? 'full' : ''}`}>
      <div className="chat-header">
        <div className="chat-ai-avatar"><BrainCircuit size={22} /></div>
        <div className="grow">
          <strong>Jonathan AI</strong>
          <small>Your study partner</small>
        </div>
        {onClose && <button className="icon-btn" onClick={onClose}><X size={20} /></button>}
      </div>

      <div className="chat-messages">
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ whiteSpace: 'pre-wrap', wordWrap: 'break-word' }}>{m.text}</span>
            {m.isJson && m.jsonData && (
              <button
                onClick={() => handleTakeTest(m.jsonData)}
                className="btn"
                style={{ marginTop: 10, background: 'var(--brand)', color: 'white', padding: '10px 16px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 10, border: 'none', width: 'fit-content', cursor: 'pointer' }}
              >
                <Target size={18} />
                <span style={{ fontWeight: 700, fontSize: 13 }}>Take Test Now</span>
              </button>
            )}
          </div>
        ))}

        {typing && (
          <div className="bubble ai typing" style={{ display: 'flex', gap: 4 }}>
            <span className="dot">.</span><span className="dot">.</span><span className="dot">.</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      <div className="chat-input-area">
        {selectedDocument && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', marginBottom: 8, background: 'var(--brand-soft)', borderRadius: 10, fontSize: 12 }}>
            <FileText size={16} />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Using: {selectedDocument.file_name}
            </span>
            <button type="button" className="icon-btn" onClick={() => setSelectedDocument(null)} title="Remove document context">
              <X size={15} />
            </button>
          </div>
        )}

        {uploadError && <p style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 8 }}>{uploadError}</p>}
        {uploading && <p style={{ color: 'var(--brand)', fontSize: 12, marginBottom: 8 }}>Uploading and processing your document...</p>}

        <form className="chat-input" onSubmit={e => { e.preventDefault(); void send(input) }}>
          <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.pptx,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" hidden onChange={e => { const file = e.target.files?.[0]; if (file) void uploadDocument(file) }} />
          <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} disabled={uploading} onClick={() => fileRef.current?.click()} title="Attach a document">
            {uploading ? <LoaderCircle className="spin" size={18} /> : <Plus size={18} />}
          </button>
          <input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask Jonathan anything..." />
          <button type="submit" className="icon-btn send" disabled={!input.trim() || typing || uploading}>
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  )
}

function AppLayout({ children }: { children: ReactNode }) {
  const { user, theme, toggleTheme } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const [menu, setMenu] = useState(false)

  const name = user.display_name || user.email.split('@')[0] || 'Student'
  const isHome = location.pathname === '/'
  const isAI = location.pathname === '/ai-tutor'
  const isAdmin = location.pathname.startsWith('/admin')
  const isClassroom = location.pathname.startsWith('/modules')

  useEffect(() => {
    setMenu(false)
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    document.body.classList.toggle('ai-full-mode', isAI && window.innerWidth <= 768)
    return () => document.body.classList.remove('ai-full-mode')
  }, [isAI])

  useEffect(() => {
    document.body.classList.toggle('classroom-full-mode', isClassroom)
    return () => document.body.classList.remove('classroom-full-mode')
  }, [isClassroom])

  if (isAdmin) return <>{children}</>

  return (
    <div className={`app-shell ${isClassroom ? 'in-classroom' : ''}`}>
      {menu && <div className="overlay" onClick={() => setMenu(false)} />}

      {!isClassroom && (
        <aside className={`sidebar ${menu ? 'open' : ''}`}>
          <div className="brand">
            <div className="brand-icon"><GraduationCap size={22} /></div>
            <strong>Learnova</strong>
          </div>

          <nav className="nav-group">
            <div className="nav-label">Learn</div>
            {[
              { label: 'Home', path: '/', icon: Home },
              { label: 'My Class', path: '/modules', icon: BookOpen },
              { label: 'Quick Test', path: '/quick-test', icon: Target },
              { label: 'Explore', path: '/explore', icon: Compass },
              { label: 'My Documents', path: '/documents', icon: FolderOpen }
            ].map(i => (
              <NavLink key={i.path} to={i.path} end={i.path === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <i.icon size={20} /><span>{i.label}</span>
              </NavLink>
            ))}
          </nav>

          <nav className="nav-group">
            <div className="nav-label">Plan</div>
            {[
              { label: 'Time Table', path: '/timetable', icon: CalendarDays },
              { label: 'Assignments', path: '/assignments', icon: ClipboardList },
              { label: 'Upcoming', path: '/upcoming', icon: Clock },
              { label: 'Academic Records', path: '/records', icon: FileText }
            ].map(i => (
              <NavLink key={i.path} to={i.path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <i.icon size={20} /><span>{i.label}</span>
              </NavLink>
            ))}
          </nav>

          <nav className="nav-group">
            <div className="nav-label">Support</div>
            {[
              { label: 'Work With Me', path: '/work-with-me', icon: Briefcase },
              { label: 'Notifications', path: '/notifications', icon: Bell },
              { label: 'Admin', path: '/admin', icon: Shield }
            ].map(i => (
              <NavLink key={i.path} to={i.path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <i.icon size={20} /><span>{i.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="sidebar-bottom">
            <button className="profile-mini" onClick={() => navigate('/profile')}>
              <span className="avatar">{initialsOf(name)}</span>
              <span className="profile-info"><strong>{name}</strong><span>{user.role}</span></span>
              <Settings size={20} color="var(--muted)" />
            </button>
          </div>
        </aside>
      )}

      <div className="main-wrapper">
        <div className="center-panel">
          {!isClassroom && (
            <header className="topbar">
              <button className="icon-btn menu-btn" onClick={() => setMenu(true)}><Menu size={24} /></button>
              <div className="header-search">
                <div className="search">
                  <Search size={20} />
                  <input
                    placeholder="Search your learning..."
                    onKeyDown={e => {
                      if (e.key === 'Enter') navigate(`/modules?q=${encodeURIComponent(e.currentTarget.value)}`)
                    }}
                  />
                  <Mic size={20} />
                </div>
              </div>
              <div className="topbar-actions">
                <button className="icon-btn" onClick={toggleTheme}>
                  {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
                </button>
                <button className="header-avatar" onClick={() => navigate('/profile')}>{initialsOf(name)}</button>
              </div>
            </header>
          )}

          <main className="content">
            {isAI ? <div className="ai-full-page" style={{ height: 'calc(100vh - 76px)', padding: 0 }}><ChatPanel full /></div> : children}
          </main>
        </div>

        {!isClassroom && !isAI && (
          <aside className="ai-panel">
            <ChatPanel />
          </aside>
        )}
      </div>

      {!isClassroom && (
        <nav className="bottom-nav">
          <button className={`bn-item ${isHome ? 'active' : ''}`} onClick={() => navigate('/')}>
            <Home size={24} /><span>Home</span>
          </button>
          <NavLink to="/ai-tutor" className={({ isActive }) => `bn-item ${isActive ? 'active' : ''}`}>
            <BrainCircuit size={24} /><span>AI</span>
          </NavLink>
          <NavLink to="/documents" className={({ isActive }) => `bn-item ${isActive ? 'active' : ''}`}>
            <FolderOpen size={24} /><span>Docs</span>
          </NavLink>
        </nav>
      )}
    </div>
  )
}

function HomePage() {
  const { user, dashboard, loading } = useApp()
  const navigate = useNavigate()
  const name = (user.display_name || user.email.split('@')[0] || 'Student').trim().split(/\s+/)[0]
  const timeGreeting = greetingForTime()
  const courses = dashboard?.courses || []

  return (
    <div className="page">
      <div className="welcome-section">
        <div>
          <h1>{timeGreeting.greeting}, {name}</h1>
          <p>{timeGreeting.prompt}</p>
        </div>
      </div>

      <div className="home-tiles">
        <button className="home-tile tile-modules" onClick={() => navigate('/modules')}>
          <span className="tile-icon"><BookOpen size={24} color="#182238" /></span>
          <strong>My Class</strong>
        </button>
        <button className="home-tile tile-test" onClick={() => navigate('/quick-test')}>
          <span className="tile-icon"><Lightbulb size={24} color="#fff" /></span>
          <strong>Teach me</strong>
        </button>
        <button className="home-tile tile-awake" onClick={() => navigate('/wake-up')}>
          <span className="tile-icon"><Timer size={24} color="#182238" /></span>
          <strong>Wake me</strong>
        </button>
        <button className="home-tile tile-timetable" onClick={() => navigate('/timetable')}>
          <span className="tile-icon"><CalendarDays size={24} color="#182238" /></span>
          <strong>Timetable</strong>
        </button>
      </div>

      <div className="section-head">
        <div><h2>Quick Links</h2><p>Jump right back in.</p></div>
      </div>

      <div className="quick-links-grid">
        <div className="quick-link-card" onClick={() => navigate('/assignments')}>
          <div className="quick-link-icon"><ClipboardList size={20} /></div>
          <strong>Assignments</strong><span>2 pending</span>
        </div>
        <div className="quick-link-card" onClick={() => navigate('/upcoming')}>
          <div className="quick-link-icon"><Clock size={20} /></div>
          <strong>Upcoming</strong><span>Math quiz tomorrow</span>
        </div>
        <div className="quick-link-card" onClick={() => navigate('/work-with-me')}>
          <div className="quick-link-icon"><Briefcase size={20} /></div>
          <strong>Work With Me</strong><span>Book a tutor</span>
        </div>
        <div className="quick-link-card" onClick={() => navigate('/records')}>
          <div className="quick-link-icon"><FileText size={20} /></div>
          <strong>Records</strong><span>{loading ? 'Loading records…' : `${courses.length} courses`}</span>
        </div>
      </div>
    </div>
  )
}

function DocumentsPage() {
  const { api } = useApp()
  const [docs, setDocs] = useState<DocumentRecord[]>([])
  const [cat, setCat] = useState('All')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [selectionMode, setSelectionMode] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isMobile = isMobileDevice()

  const loadDocuments = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await api('/api/documents')
      setDocs(result.documents || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load documents.')
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    void loadDocuments()
  }, [loadDocuments])

  async function pollStatus(id: string) {
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 2000))
      try {
        const res = await api(`/api/documents/${id}/status`)
        const status = res.document?.processing_status
        if (status === 'completed' || status === 'failed') {
          await loadDocuments()
          if (status === 'failed') setError('Document processing failed.')
          return
        }
      } catch { }
    }
  }

  async function handleUpload(file?: File) {
    if (!file || uploading) return

    const extension = file.name.split('.').pop()?.toLowerCase()
    if (!['pdf', 'docx', 'txt', 'pptx', 'xlsx'].includes(extension || '')) {
      setError('Only PDF, DOCX, TXT, PPTX and XLSX documents are supported.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('The maximum file size is 10 MB.')
      return
    }

    setUploading(true)
    setError('')
    setNotice('')

    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', cat === 'Personal' ? 'Personal' : 'Course')

      const result = await api('/api/documents/upload', { method: 'POST', body: formData })
      if (!result.document?.id) throw new Error(result.message || 'The document could not be uploaded.')

      if (result.cached) {
        setNotice(`"${result.document.file_name}" was already saved — reused the existing processed version.`)
      }

      await loadDocuments()
      if (result.document.processing_status !== 'completed') void pollStatus(result.document.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return
    setOpenMenuId(null)
    try {
      await api(`/api/documents/${id}`, { method: 'DELETE' })
      await loadDocuments()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not delete document.')
    }
  }

  async function handleShare(doc: DocumentRecord) {
    setOpenMenuId(null)
    if (!doc.url) return

    try {
      const response = await fetch(doc.url)
      const blob = await response.blob()
      const file = new File([blob], doc.file_name, { type: doc.mime_type })

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: doc.file_name,
          text: 'Here is the document from Learnova.',
        })
      } else {
        await navigator.clipboard.writeText(doc.url)
        alert('Sharing files is not supported on this browser. The link has been copied instead.')
      }
    } catch (err) {
      console.error(err)
      alert('Could not share the file. Make sure you are on a mobile device.')
    }
  }

  function handleView(doc: DocumentRecord) {
    setOpenMenuId(null)
    if (!doc.url) return

    let viewerUrl = doc.url
    const isOfficeDoc = doc.mime_type?.includes('word') || doc.mime_type?.includes('excel') || doc.mime_type?.includes('spreadsheet')

    if (isOfficeDoc) {
      viewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(doc.url)}`
    }

    window.open(viewerUrl, '_blank')
  }

  function toggleSelection(id: string) {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    )
    setSelectionMode(true)
  }

  async function deleteSelected() {
    if (!window.confirm(`Are you sure you want to delete ${selectedIds.length} documents?`)) return
    try {
      await Promise.all(selectedIds.map(id => api(`/api/documents/${id}`, { method: 'DELETE' })))
      setSelectedIds([])
      setSelectionMode(false)
      await loadDocuments()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not delete selected documents.')
    }
  }

  async function shareSelected() {
    const selectedDocs = docs.filter(d => selectedIds.includes(d.id))
    if (!selectedDocs.length) return

    const doc = selectedDocs[0]
    if (doc.url) {
      await handleShare(doc)
    } else {
      alert('No links available to share.')
    }
    setSelectedIds([])
    setSelectionMode(false)
  }

  const filtered = cat === 'All'
    ? docs
    : cat === 'Personal'
      ? docs.filter(d => !d.course_id && d.category === 'Personal')
      : docs.filter(d => !!d.course_id || d.category === 'Course')

  return (
    <div className="page" style={{ paddingBottom: selectionMode ? '100px' : '0', marginTop: '-20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 36, fontWeight: 800, margin: 0, letterSpacing: '-1px' }}>My Documents</h1>
        {selectionMode && (
          <button className="btn ghost" onClick={() => { setSelectedIds([]); setSelectionMode(false) }}>
            Cancel Selection
          </button>
        )}
      </div>

      {notice && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, background: 'var(--brand-soft)', color: 'var(--brand)', marginBottom: 16, fontSize: 13 }}>
          <CheckCircle2 size={16} /><span style={{ flex: 1 }}>{notice}</span>
          <button className="icon-btn" onClick={() => setNotice('')}><X size={14} /></button>
        </div>
      )}

      {!isMobile && !selectionMode && (
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={e => { e.preventDefault(); setDragging(false) }}
          onDrop={e => { e.preventDefault(); setDragging(false); void handleUpload(e.dataTransfer.files?.[0]) }}
          onClick={() => !uploading && fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${dragging ? 'var(--brand)' : 'var(--line)'}`,
            background: dragging ? 'var(--brand-soft)' : 'var(--surface)',
            borderRadius: 18,
            padding: 28,
            textAlign: 'center',
            cursor: uploading ? 'wait' : 'pointer',
            marginBottom: 20
          }}
        >
          <FolderOpen size={30} color="var(--brand)" />
          <strong style={{ display: 'block', marginTop: 10 }}>
            {uploading ? 'Uploading and processing...' : 'Drop a document here or click to upload'}
          </strong>
          <span style={{ display: 'block', color: 'var(--muted)', fontSize: 13, marginTop: 6 }}>
            PDF, DOCX, TXT, PPTX or XLSX · Max 10 MB · Duplicates are reused from the library
          </span>
        </div>
      )}

      {error && (
        <div style={{ padding: 12, borderRadius: 10, background: '#FFF0F0', color: 'var(--danger)', marginBottom: 18 }}>
          {error}
          <button className="icon-btn" style={{ float: 'right' }} onClick={() => setError('')}>
            <X size={16} />
          </button>
        </div>
      )}

      {!selectionMode && (
        <div className="chips" style={{ display: 'flex', gap: 10, marginBottom: 24, flexWrap: 'wrap' }}>
          {['All', 'Course', 'Personal'].map(c => (
            <button
              key={c}
              className={`chip ${cat === c ? 'active' : ''}`}
              onClick={() => setCat(c)}
              style={{
                padding: '8px 16px',
                borderRadius: 30,
                border: '1px solid var(--line)',
                background: cat === c ? 'var(--brand-soft)' : 'var(--surface)',
                color: cat === c ? 'var(--brand)' : 'var(--muted)',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <Loading label="Loading documents..." />
      ) : filtered.length ? (
        <div className="doc-list">
          {filtered.map(d => (
            <div className="doc-card" key={d.id} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                {selectionMode ? (
                  <button onClick={() => toggleSelection(d.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0 }}>
                    {selectedIds.includes(d.id) ? (
                      <CheckCircle2 size={24} color="var(--brand)" />
                    ) : (
                      <div style={{ width: 24, height: 24, borderRadius: '50%', border: '2px solid var(--line)' }} />
                    )}
                  </button>
                ) : (
                  <div className="row-icon" style={{ background: '#fff0f0', color: '#DF535B', flexShrink: 0 }}>
                    <FileText size={24} />
                  </div>
                )}

                <div className="row-main" onClick={() => selectionMode ? toggleSelection(d.id) : handleView(d)} style={{ cursor: 'pointer', minWidth: 0, flex: 1 }}>
                  <strong style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.file_name}</strong>
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                    {typeof d.file_size === 'number' ? fmtSize(d.file_size) : 'Document'}
                    {' · '}
                    {d.category === 'Personal' ? 'Personal' : 'Course'}
                    {' · '}
                    {d.processing_status || 'Uploaded'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                {d.processing_status === 'completed' ? (
                  <span className="badge success">Ready</span>
                ) : d.processing_status === 'failed' ? (
                  <span className="badge danger">Failed</span>
                ) : (
                  <span className="badge warn">{d.processing_status || 'Pending'}</span>
                )}

                {!selectionMode && (
                  <div style={{ position: 'relative' }}>
                    <button
                      className="icon-btn"
                      onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === d.id ? null : d.id) }}
                    >
                      <MoreVertical size={20} />
                    </button>

                    {openMenuId === d.id && (
                      <div style={{
                        position: 'absolute',
                        top: '100%',
                        right: 0,
                        marginTop: '4px',
                        background: 'var(--surface)',
                        border: '1px solid var(--line)',
                        borderRadius: '12px',
                        boxShadow: '0 10px 30px rgba(0,0,0,0.1)',
                        zIndex: 100,
                        minWidth: '160px',
                        overflow: 'hidden'
                      }}>
                        {d.url && (
                          <button
                            onClick={() => handleView(d)}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: 'var(--ink)' }}
                          >
                            <Eye size={16} /> View
                          </button>
                        )}
                        {d.url && (
                          <button
                            onClick={() => handleShare(d)}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: 'var(--ink)' }}
                          >
                            <Share2 size={16} /> Share
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(d.id, d.file_name)}
                          style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', color: 'var(--danger)' }}
                        >
                          <Trash2 size={16} /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="No documents yet"
          hint="Upload your first document. Jonathan can then answer questions using its contents."
        />
      )}

      <input
        type="file"
        ref={fileInputRef}
        accept=".pdf,.docx,.txt,.pptx,.xlsx"
        onChange={e => void handleUpload(e.target.files?.[0])}
        style={{ display: 'none' }}
      />

      {isMobile && !selectionMode && (
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Upload Document"
          disabled={uploading}
          style={{
            position: 'fixed',
            bottom: 80,
            right: 24,
            width: 56,
            height: 56,
            borderRadius: 28,
            background: 'var(--brand)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
            border: 'none',
            zIndex: 50
          }}
        >
          {uploading ? <LoaderCircle className="spin" size={24} /> : <Plus size={24} />}
        </button>
      )}

      {selectionMode && selectedIds.length > 0 && (
        <div style={{
          position: 'fixed',
          bottom: 20,
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'var(--ink)',
          padding: '12px 24px',
          borderRadius: '30px',
          display: 'flex',
          gap: '16px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
          zIndex: 200
        }}>
          <span style={{ color: 'white', display: 'flex', alignItems: 'center' }}>
            {selectedIds.length} selected
          </span>
          <button className="btn ghost" onClick={shareSelected} style={{ padding: '4px 12px', minHeight: 'auto', border: 'none', background: 'rgba(255,255,255,0.1)', color: 'white' }}>
            <Share2 size={16} /> Share
          </button>
          <button className="btn danger" onClick={deleteSelected} style={{ padding: '4px 12px', minHeight: 'auto' }}>
            <Trash2 size={16} /> Delete
          </button>
        </div>
      )}
    </div>
  )
}

function QuickTestPage() {
  const { api } = useApp()
  const navigate = useNavigate()
  const [test, setTest] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [answers, setAnswers] = useState<any>({})
  const [submitted, setSubmitted] = useState(false)
  const [score, setScore] = useState(0)
  const [history, setHistory] = useState<any[]>([])
  const [contextCourseId, setContextCourseId] = useState<string | null>(null)

  useEffect(() => {
    const pending = localStorage.getItem('learnova_pending_test')
    if (pending) {
      try {
        setTest(JSON.parse(pending))
        localStorage.removeItem('learnova_pending_test')
      } catch { }
    }
    const storedHistory = localStorage.getItem('learnova_test_history')
    if (storedHistory) {
      try {
        setHistory(JSON.parse(storedHistory))
      } catch { }
    }
    try {
      const ctx = JSON.parse(localStorage.getItem('learnova_pending_test_context') || 'null')
      if (ctx?.courseId) setContextCourseId(ctx.courseId)
    } catch { }
  }, [])

  const generateTest = async () => {
    setLoading(true)
    setTest(null)
    setSubmitted(false)
    setScore(0)
    setAnswers({})
    try {
      const res = await api('/api/ai/generate-test', {
        method: 'POST',
        body: JSON.stringify({ courseId: contextCourseId || undefined }),
      })
      if (res.test) {
        setTest(res.test)
        const newHistory = [res.test, ...history].slice(0, 10)
        setHistory(newHistory)
        localStorage.setItem('learnova_test_history', JSON.stringify(newHistory))
      } else {
        alert(res.message || 'Could not generate test. Upload a document first.')
      }
    } catch (err) {
      console.error(err)
      alert('Could not connect to the AI server.')
    } finally {
      setLoading(false)
    }
  }

  const submitTest = () => {
    let currentScore = 0
    test.mcqs.forEach((mcq: any, i: number) => {
      if (answers[i] && answers[i].trim().startsWith(mcq.answer)) {
        currentScore += 1
      }
    })
    setScore(currentScore)
    setSubmitted(true)

    try {
      const ctx = JSON.parse(localStorage.getItem('learnova_pending_test_context') || 'null')
      const courseId = ctx?.courseId
      const passed = currentScore >= Math.ceil(test.mcqs.length * 0.6)
      if (courseId) {
        localStorage.setItem(`learnova_last_test_${courseId}`, JSON.stringify({
          score: currentScore,
          total: test.mcqs.length,
          at: Date.now(),
        }))
      }
      if (ctx?.fromStudyNote) {
        localStorage.setItem('learnova_last_test_result', JSON.stringify({
          stepIndex: ctx.stepIndex,
          passed,
          score: currentScore,
          total: test.mcqs.length,
        }))
      }
    } catch { }
  }

  const backToClass = () => {
    try {
      const ctx = JSON.parse(localStorage.getItem('learnova_pending_test_context') || 'null')
      if (ctx?.fromStudyNote) {
        navigate('/modules')
        return
      }
      if (ctx?.courseId) {
        navigate(`/modules/${encodeURIComponent(ctx.courseId)}`)
        return
      }
    } catch { }
    setTest(null)
  }

  if (loading) return <Loading label="Generating your test... 🧠" />

  if (!test) {
    return (
      <div className="page">
        <PageHead title="Quick Test" sub="Generate a custom test based on your latest uploaded document." />
        <button className="btn" onClick={generateTest} style={{ marginTop: 20, alignSelf: 'flex-start' }}>
          Generate Dynamic Test
        </button>

        {history.length > 0 && (
          <div style={{ marginTop: 40 }}>
            <h3>Test History</h3>
            <div className="grid c2" style={{ marginTop: 16 }}>
              {history.map((h, i) => (
                <button
                  key={i}
                  className="card"
                  onClick={() => { setTest(h); setAnswers({}); setSubmitted(false); setScore(0) }}
                  style={{ textAlign: 'left', cursor: 'pointer' }}
                >
                  <div className="row-icon"><FileText size={20} /></div>
                  <strong>Generated Test {i + 1}</strong>
                  <p style={{ color: 'var(--muted)' }}>{h.mcqs?.length || 0} Questions</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  if (submitted) {
    return (
      <div className="page">
        <div className="exam-card" style={{ margin: '0 auto', textAlign: 'center' }}>
          <Trophy size={48} color="var(--brand)" style={{ marginBottom: 16 }} />
          <h2 style={{ fontSize: 32 }}>{score}/{test.mcqs.length}</h2>
          <p style={{ color: 'var(--muted)', marginBottom: 24 }}>You scored {Math.round((score / test.mcqs.length) * 100)}%</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn" onClick={backToClass}>Back to study note</button>
            <button className="btn ghost" onClick={() => setTest(null)}>Try Another Test</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <PageHead title="Your Dynamic Test" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '20px' }}>
        {test.mcqs?.map((mcq: any, i: number) => (
          <div key={i} className="card">
            <h3>{i + 1}. {mcq.q}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '16px' }}>
              {mcq.options.map((opt: string, j: number) => (
                <button
                  key={j}
                  className={`option ${answers[i] === opt ? 'correct' : ''}`}
                  onClick={() => setAnswers({ ...answers, [i]: opt })}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        ))}

        {test.typed?.map((tq: any, i: number) => (
          <div key={`typed-${i}`} className="card">
            <h3>{test.mcqs.length + i + 1}. {tq.q}</h3>
            <textarea
              placeholder="Type your answer here..."
              style={{ width: '100%', minHeight: '100px', marginTop: '16px', padding: '16px', borderRadius: '12px', border: '1px solid var(--line)', background: 'var(--background)' }}
            />
          </div>
        ))}
      </div>
      <button className="btn" onClick={submitTest} style={{ marginTop: '20px', alignSelf: 'flex-start' }}>Submit Test</button>
    </div>
  )
}

function WakeUpPage() {
  const { api, user } = useApp()
  const [state, setState] = useState<'intro' | 'loading' | 'test' | 'result'>('intro')
  const [questions, setQuestions] = useState<{ q: string; o: string[]; a: string; subject: string }[]>([])
  const [currentQ, setCurrentQ] = useState(0)
  const [score, setScore] = useState(0)
  const [timeLeft, setTimeLeft] = useState(75)
  const [answered, setAnswered] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const timerRef = useRef<number | null>(null)
  const startRef = useRef(0)

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  const finishTest = (finalScore: number, ranOut = false) => {
    stopTimer()
    setScore(finalScore)
    setTimedOut(ranOut)
    setElapsed(Math.max(0, Math.round((Date.now() - startRef.current) / 1000)))
    setState('result')
  }

  const startExam = async () => {
    stopTimer()
    setState('loading')

    const pending = localStorage.getItem('learnova_pending_test')
    if (pending) {
      try {
        const parsed = JSON.parse(pending)
        if (parsed.mcqs) {
          setQuestions(parsed.mcqs.map((m: any) => ({ q: m.q, o: m.options, a: m.answer, subject: user.faculty || 'General' })))
          localStorage.removeItem('learnova_pending_test')
          beginTimer()
          return
        }
      } catch { }
    }

    try {
      const res = await api('/api/ai/generate-test', { method: 'POST' })
      if (res.test && res.test.mcqs) {
        setQuestions(res.test.mcqs.map((m: any) => ({ q: m.q, o: m.options, a: m.answer, subject: user.faculty || 'General' })))
      } else {
        setQuestions([{ q: 'What is 2+2?', o: ['A. 3', 'B. 4', 'C. 5', 'D. 6'], a: 'B', subject: 'Math' }])
      }
    } catch {
      setQuestions([{ q: 'What is 2+2?', o: ['A. 3', 'B. 4', 'C. 5', 'D. 6'], a: 'B', subject: 'Math' }])
    }
    beginTimer()
  }

  const beginTimer = () => {
    setCurrentQ(0)
    setScore(0)
    setTimeLeft(75)
    setAnswered(false)
    setTimedOut(false)
    setElapsed(0)
    startRef.current = Date.now()
    setState('test')

    timerRef.current = window.setInterval(() => {
      setTimeLeft(previous => {
        if (previous <= 1) {
          window.clearInterval(timerRef.current!)
          timerRef.current = null
          setTimedOut(true)
          setState('result')
          setElapsed(Math.max(0, Math.round((Date.now() - startRef.current) / 1000)))
          return 0
        }
        return previous - 1
      })
    }, 1000)
  }

  const handleAnswer = (idx: number) => {
    if (answered || state !== 'test') return
    setAnswered(true)
    const correctOption = questions[currentQ].a.trim().charAt(0)
    const selectedOption = questions[currentQ].o[idx].trim().charAt(0)
    const isCorrect = correctOption === selectedOption
    const nextScore = score + (isCorrect ? 1 : 0)
    setScore(nextScore)
    window.setTimeout(() => {
      if (currentQ + 1 >= questions.length) finishTest(nextScore)
      else { setCurrentQ(c => c + 1); setAnswered(false) }
    }, 350)
  }

  useEffect(() => () => stopTimer(), [])

  if (state === 'loading') return <Loading label="Preparing your wake-up test..." />

  if (state === 'intro') {
    return (
      <div className="page">
        <PageHead title="Wake Me Up" sub="A short challenge to check your alertness." />
        <div className="exam-container">
          <div className="exam-card">
            <AlertCircle size={48} color="var(--brand)" style={{ marginBottom: 24 }} />
            <h2 className="exam-title">Are you alert and ready?</h2>
            <p className="exam-desc">
              This is an active challenge, not a reminder. Answer mixed questions
              under a time limit. You must stay focused and respond to each question.
            </p>
            <div className="exam-stats">
              <div className="exam-stat-item"><strong>10</strong><span>Questions</span></div>
              <div className="exam-stat-item"><strong>75s</strong><span>Time limit</span></div>
              <div className="exam-stat-item"><strong>8/10</strong><span>Pass mark</span></div>
            </div>
            <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 20 }}>
              This is a study focus check, not a medical test or a guarantee that you are safe to drive or perform risky tasks.
            </p>
            <button className="btn" style={{ width: '100%', minHeight: 56, fontSize: 18 }} onClick={startExam}>
              Start alertness test
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (state === 'test') {
    const q = questions[currentQ]
    return (
      <div className="page">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: 'var(--brand)' }}>Question {currentQ + 1} of {questions.length}</div>
          <div className="exam-timer" style={{ color: timeLeft <= 15 ? 'var(--danger)' : undefined }}>
            {timeLeft}s
          </div>
        </div>
        <div className="exam-card" style={{ padding: 32, maxWidth: '100%' }}>
          <p style={{ fontSize: 12, fontWeight: 800, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 8 }}>
            {q.subject}
          </p>
          <h2 style={{ fontSize: 24, marginBottom: 32 }}>{q.q}</h2>
          <div className="stack">
            {q.o.map((o, n) => (
              <button
                key={o}
                disabled={answered}
                onClick={() => handleAnswer(n)}
                className={`option ${answered && o.trim().charAt(0) === q.a.trim().charAt(0) ? 'correct' : ''}`}
                style={{ minHeight: 56 }}
              >
                {o}
              </button>
            ))}
          </div>
          <p style={{ marginTop: 20, color: 'var(--muted)', fontSize: 13 }}>
            Stay focused. Your time is running.
          </p>
        </div>
      </div>
    )
  }

  const passed = score >= 8 && !timedOut
  return (
    <div className="page">
      <div className="exam-container">
        <div className="exam-card">
          {passed ? <Award size={64} color="var(--success)" style={{ marginBottom: 16 }} /> : <AlertCircle size={64} color="var(--danger)" style={{ marginBottom: 16 }} />}
          <h2 className="exam-title">{passed ? 'Alertness check passed' : 'Stay focused and try again'}</h2>
          <p className="exam-desc">
            {timedOut ? 'The time limit ended before you completed the challenge.' : `You completed the challenge in ${elapsed} seconds.`}
          </p>
          <div style={{ fontSize: 72, fontWeight: 800, color: passed ? 'var(--success)' : 'var(--danger)', marginBottom: 12 }}>
            {score}/10
          </div>
          <p style={{ color: 'var(--muted)', marginBottom: 28 }}>
            {passed ? 'Good work. You answered at least 8 questions correctly within the time limit.' : 'You need at least 8 correct answers before time runs out.'}
          </p>
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="btn ghost" style={{ flex: 1 }} onClick={() => { stopTimer(); setState('intro') }}>Back</button>
            <button className="btn" style={{ flex: 2 }} onClick={startExam}>Try again</button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ModulesPage() {
  const { api } = useApp()
  return <MyClass api={api} />
}

function LessonPage() {
  const { lessonId = '' } = useParams()
  const { api } = useApp()
  const navigate = useNavigate()
  const [data, setData] = useState<ApiResult | null>(null)
  const [error, setError] = useState('')
  const [completing, setCompleting] = useState(false)

  useEffect(() => {
    let cancelled = false
    api(`/api/student/lessons/${encodeURIComponent(lessonId)}`)
      .then(result => { if (!cancelled) setData(result) })
      .catch(e => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [lessonId, api])

  const markComplete = async () => {
    setCompleting(true)
    try {
      await api(`/api/student/lessons/${encodeURIComponent(lessonId)}/complete`, { method: 'POST' })
      setData(prev => prev ? { ...prev, completed: true } : null)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Could not mark lesson complete.')
    } finally {
      setCompleting(false)
    }
  }

  if (error) return <Empty title="Could not load lesson" hint={error} />
  if (!data?.lesson) return <Loading />

  return (
    <div className="page">
      <button className="back" onClick={() => navigate(`/modules/${(data.lesson as any)?.course_id}`)}>
        <ArrowLeft size={16} />Back to module
      </button>
      <PageHead
        title={(data.lesson as any).title}
        right={
          data.completed ? (
            <span className="badge success" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px' }}>
              <Award size={16} /> Completed
            </span>
          ) : (
            <button className="btn" onClick={markComplete} disabled={completing}>
              {completing ? 'Saving...' : 'Mark as Complete'}
            </button>
          )
        }
      />
      <div className="card" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>
        {(data.lesson as any).content || 'No lesson content is available yet.'}
      </div>
    </div>
  )
}

function TimeTablePage() {
  const [editing, setEditing] = useState(false)
  const [timetable, setTimetable] = useState<any>({
    Monday: [{ t: '09:00', n: 'Mathematics', r: 'Room 204' }, { t: '13:00', n: 'English', r: 'Room 101' }],
    Tuesday: [{ t: '11:00', n: 'Physics Lab', r: 'Lab 3' }],
    Wednesday: [{ t: '10:00', n: 'English', r: 'Room 101' }, { t: '14:00', n: 'Mathematics', r: 'Room 204' }],
    Thursday: [{ t: '14:00', n: 'Biology', r: 'Room 305' }],
    Friday: [{ t: '09:00', n: 'History', r: 'Room 102' }, { t: '11:30', n: 'Physics', r: 'Room 210' }]
  })

  const handleEdit = (day: string, index: number, field: string, value: string) => {
    const newTable = { ...timetable }
    newTable[day][index][field] = value
    setTimetable(newTable)
  }

  return (
    <div className="page">
      <PageHead
        title="Timetable"
        right={<button className="btn ghost" onClick={() => setEditing(!editing)}>{editing ? 'Save' : 'Edit'}</button>}
      />
      <div className="grid c2">
        {Object.entries(timetable).map(([day, classes]: any) => (
          <div className="card" key={day}>
            <h3>{day}</h3>
            {classes.map((item: any, i: number) => (
              <div key={i} style={{ marginBottom: 10 }}>
                {editing ? (
                  <div style={{ display: 'flex', gap: 10 }}>
                    <input value={item.t} onChange={e => handleEdit(day, i, 't', e.target.value)} style={{ width: 80, padding: 4 }} />
                    <input value={item.n} onChange={e => handleEdit(day, i, 'n', e.target.value)} style={{ flex: 1, padding: 4 }} />
                    <input value={item.r} onChange={e => handleEdit(day, i, 'r', e.target.value)} style={{ width: 100, padding: 4 }} />
                  </div>
                ) : (
                  <p style={{ color: 'var(--muted)', fontSize: 14 }}>{item.t} - {item.n} · {item.r}</p>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function AssignmentsPage() {
  return (
    <div className="page">
      <PageHead title="Assignments" sub="Manage your pending work" />
      <div className="doc-list">
        {ASSIGNMENTS.map(a => (
          <div className="doc-card" key={a.title}>
            <div className="row-icon" style={{ background: a.status === 'graded' ? '#E8F8F1' : '#FFF4E5', color: a.status === 'graded' ? '#159B70' : '#D98A28' }}>
              <ClipboardList size={20} />
            </div>
            <div className="row-main"><strong>{a.title}</strong><span>{a.course} · Due {rel(a.off)}</span></div>
            <span className={`badge ${a.status === 'graded' ? 'success' : 'warn'}`}>
              {a.status === 'graded' ? a.grade : 'Pending'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function UpcomingPage() {
  return (
    <div className="page">
      <PageHead title="Upcoming" sub="Your schedule for the next few days" />
      <div className="doc-list">
        {UPCOMING.map(u => (
          <div className="doc-card" key={u.title}>
            <div className="row-icon"><Clock size={20} /></div>
            <div className="row-main"><strong>{u.title}</strong><span>{u.type} · {rel(u.off)}</span></div>
          </div>
        ))}
      </div>
    </div>
  )
}

function NotificationsPage() {
  return (
    <div className="page">
      <PageHead title="Notifications" sub="Stay updated" />
      <div className="doc-list">
        {NOTIFS0.map(n => (
          <div className="doc-card" key={n.id} style={{ background: n.unread ? 'var(--brand-soft)' : 'var(--surface)' }}>
            <div className="row-icon"><Bell size={20} /></div>
            <div className="row-main"><strong>{n.title}</strong><span>{n.desc}</span></div>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{n.time}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function WorkWithMePage() {
  const tutors = [
    { name: 'Dr. Sarah Jenkins', subject: 'Mathematics', rate: '$30/hr' },
    { name: 'Prof. David Chen', subject: 'Physics', rate: '$25/hr' }
  ]

  return (
    <div className="page">
      <PageHead title="Work With Me" sub="Book 1-on-1 sessions with top tutors." />
      <div className="grid c2">
        {tutors.map(t => (
          <div className="card" key={t.name}>
            <div className="row-icon" style={{ marginBottom: 16 }}><User size={24} /></div>
            <h3>{t.name}</h3>
            <p style={{ color: 'var(--muted)', marginBottom: 16 }}>{t.subject} · {t.rate}</p>
            <button className="btn soft" style={{ width: '100%', background: 'var(--brand-soft)', border: 'none' }}>
              Request Session
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

function ExplorePage() {
  const resources = [
    { title: 'Calculus Masterclass', type: 'Video', time: '45 min' },
    { title: 'Shakespeare Study Guide', type: 'PDF', time: '12 pages' },
    { title: 'Physics Formulas', type: 'Article', time: '5 min read' }
  ]

  return (
    <div className="page">
      <PageHead title="Explore" sub="Discover new resources" />
      <div className="grid c2">
        {resources.map(r => (
          <div className="card" key={r.title}>
            <div className="row-icon" style={{ marginBottom: 16 }}><Compass size={24} /></div>
            <h3>{r.title}</h3>
            <p style={{ color: 'var(--muted)' }}>{r.type} · {r.time}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function RecordsPage() {
  const { dashboard, loading } = useApp()
  const records = dashboard?.academic_records || []

  return (
    <div className="page">
      <PageHead title="Academic Records" sub="Your recorded results" />
      {loading ? <Loading /> : records.length ? (
        <div className="doc-list">
          {records.map(record => (
            <div className="doc-card" key={record.id}>
              <div className="row-icon"><FileText size={20} /></div>
              <div className="row-main">
                <strong>{record.assessment_name || 'Assessment'}</strong>
                <span>{record.recorded_at ? new Date(record.recorded_at).toLocaleDateString() : 'Recorded result'}</span>
              </div>
              <strong>{record.score ?? 0}/{record.max_score ?? 100}</strong>
            </div>
          ))}
        </div>
      ) : <Empty title="No academic records yet" hint="Your recorded results will appear here." />}
    </div>
  )
}

function AITutorPage() {
  return null
}

function ProfilePage() {
  const { user, logout } = useApp()

  return (
    <div className="page">
      <PageHead title="Profile" />
      <div className="card" style={{ padding: 40, textAlign: 'center' }}>
        <div className="avatar" style={{ width: 80, height: 80, fontSize: 24, margin: '0 auto 20px' }}>
          {initialsOf(user.display_name || user.email)}
        </div>
        <h2>{user.display_name || 'Student'}</h2>
        <p style={{ color: 'var(--muted)', marginBottom: 24 }}>{user.email}</p>
        <button className="btn danger" onClick={logout}>Sign Out</button>
      </div>
    </div>
  )
}

type AuthFields = {
  email: string
  password: string
  name: string
  phone: string
  address: string
  institution: string
  faculty: string
  year: string
  level: string
}

function AuthScreen({
  onSubmit,
  notice
}: {
  onSubmit: (mode: 'login' | 'register', f: AuthFields) => Promise<string>
  notice: string
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [f, setF] = useState<AuthFields>({
    email: '', password: '', name: '', phone: '', address: '',
    institution: '', faculty: '', year: '', level: 'Intermediate'
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)

  const set = (k: keyof AuthFields) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF(p => ({ ...p, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')

    if (!f.email.trim() || !f.password) {
      setError('Enter email and password.')
      return
    }

    if (mode === 'register' && !f.name.trim()) {
      setError('Enter your full name.')
      return
    }

    setBusy(true)
    try {
      const msg = await onSubmit(mode, f)
      if (msg) setError(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', background: 'var(--background)', padding: 20 }}>
      <div className="card" style={{ width: '100%', maxWidth: 440, padding: 40 }}>
        <div className="brand" style={{ justifyContent: 'center', marginBottom: 24 }}>
          <div className="brand-icon"><GraduationCap size={22} /></div>
          <strong>Learnova</strong>
        </div>
        <h2 style={{ textAlign: 'center', marginBottom: 24 }}>
          {mode === 'login' ? 'Welcome back' : 'Create account'}
        </h2>

        {notice && <div style={{ color: 'var(--muted)', marginBottom: 16, textAlign: 'center', fontSize: 14 }}>{notice}</div>}
        {error && <div style={{ color: 'var(--danger)', marginBottom: 16, textAlign: 'center', fontSize: 14, background: '#FFF0F0', padding: 10, borderRadius: 8 }}>{error}</div>}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {mode === 'register' && (
            <>
              <input required placeholder="Full Name" value={f.name} onChange={set('name')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
              <input placeholder="Phone Number (+1234567890)" value={f.phone} onChange={set('phone')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
              <input placeholder="Address" value={f.address} onChange={set('address')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
              <input placeholder="Institution" value={f.institution} onChange={set('institution')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
              <input placeholder="Faculty" value={f.faculty} onChange={set('faculty')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
              <input placeholder="Academic year" value={f.year} onChange={set('year')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />
            </>
          )}

          <input type="email" required placeholder="Email" value={f.email} onChange={set('email')} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }} />

          <div style={{ position: 'relative' }}>
            <input
              required
              type={show ? 'text' : 'password'}
              placeholder="Password"
              value={f.password}
              onChange={set('password')}
              style={{ width: '100%', padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--background)' }}
            />
            <button type="button" onClick={() => setShow(!show)} style={{ position: 'absolute', right: 14, top: 14, background: 'none', border: 'none', color: 'var(--muted)' }}>
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <button type="submit" className="btn" style={{ marginTop: 8 }} disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Register'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 24, fontSize: 14, color: 'var(--muted)' }}>
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}
            style={{ background: 'none', border: 'none', color: 'var(--brand)', fontWeight: 700, cursor: 'pointer' }}
          >
            {mode === 'login' ? 'Sign up' : 'Log in'}
          </button>
        </p>
      </div>
    </div>
  )
}

function MainApp() {
  const [accessToken, setAccessToken] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [dashboard, setDashboard] = useState<ApiResult | null>(null)
  const [dashLoading, setDashLoading] = useState(false)
  const [activeCategory, setActiveCategory] = useState('Explore')
  const [messages, setMessages] = useState<Msg[]>([
    { role: 'ai', text: 'Hi, I am Jonathan. What would you like to learn today?' }
  ])

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const t = localStorage.getItem('learnova_theme')
      if (t === 'dark' || t === 'light') return t
    } catch { }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  const navigate = useNavigate()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('learnova_theme', theme) } catch { }
  }, [theme])

  const api = useCallback(
    (path: string, options: RequestInit = {}) => request(path, options, accessToken, sessionId),
    [accessToken, sessionId]
  )

  function saveSession(token: string, id: string) {
    sessionStorage.setItem('learnova_access_token', token)
    sessionStorage.setItem('learnova_session_id', id)
    setAccessToken(token)
    setSessionId(id)
  }

  function clearSession() {
    sessionStorage.removeItem('learnova_access_token')
    sessionStorage.removeItem('learnova_session_id')
    setAccessToken('')
    setSessionId('')
    setUser(null)
    setDashboard(null)
  }

  useEffect(() => {
    let cancelled = false

    ;(async () => {
      const token = sessionStorage.getItem('learnova_access_token')
      const id = sessionStorage.getItem('learnova_session_id')

      if (!token || !id) {
        if (!cancelled) setAuthLoading(false)
        return
      }

      try {
        const result = await request('/api/auth/me', {}, token, id)
        if (cancelled) return
        if (!result.user?.id) throw new Error('Invalid session')

        setAccessToken(token)
        setSessionId(id)
        setUser(createAuthUser(result))
      } catch {
        if (!cancelled) {
          clearSession()
          setNotice('Your session expired. Please sign in again.')
        }
      } finally {
        if (!cancelled) setAuthLoading(false)
      }
    })()

    return () => { cancelled = true }
  }, [])

  const refresh = useCallback(async () => {
    if (!accessToken || !sessionId) return
    try {
      setDashboard(await request('/api/student/dashboard', {}, accessToken, sessionId))
    } catch (e) {
      console.error(e)
    }
  }, [accessToken, sessionId])

  useEffect(() => {
    if (!user || !accessToken || !sessionId) return

    let cancelled = false
    setDashLoading(true)

    request('/api/student/dashboard', {}, accessToken, sessionId)
      .then(result => { if (!cancelled) setDashboard(result) })
      .catch(error => { if (!cancelled) console.error(error) })
      .finally(() => { if (!cancelled) setDashLoading(false) })

    return () => { cancelled = true }
  }, [user, accessToken, sessionId])

  async function handleAuth(mode: 'login' | 'register', f: AuthFields): Promise<string> {
    try {
      const body = mode === 'login'
        ? { email: f.email.trim(), password: f.password, deviceLabel: getDeviceLabel() }
        : {
            email: f.email.trim(), password: f.password, displayName: f.name.trim(),
            phoneNumber: f.phone.trim(), address: f.address.trim(), institution: f.institution.trim(),
            faculty: f.faculty.trim(), academicYear: f.year, englishLevel: f.level, deviceLabel: getDeviceLabel()
          }

      const result = await request(
        mode === 'login' ? '/api/auth/login' : '/api/auth/register',
        { method: 'POST', body: JSON.stringify(body) }
      ) as AuthResponse

      const token = result.session?.access_token || result.access_token
      const id = result.session?.session_id || result.session_id

      if (!token || !id) throw new Error(result.message || 'No session returned.')

      saveSession(token, id)
      setUser(createAuthUser(await request('/api/auth/me', {}, token, id)))
      setNotice('')
      navigate('/')
      return ''
    } catch (e) {
      return e instanceof Error ? e.message : 'Authentication failed.'
    }
  }

  async function logout() {
    try {
      if (accessToken && sessionId) {
        await request('/api/auth/logout', { method: 'POST' }, accessToken, sessionId)
      }
    } catch (e) {
      console.error(e)
    }

    clearSession()
    navigate('/')
    setNotice('Signed out.')
  }

  if (authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <LoaderCircle className="spin" size={32} />
      </div>
    )
  }

  if (!user) return <AuthScreen onSubmit={handleAuth} notice={notice} />

  const ctx: Ctx = {
    user, dashboard, loading: dashLoading, api, refresh,
    logout: () => { void logout() }, theme,
    toggleTheme: () => setTheme(t => t === 'dark' ? 'light' : 'dark'),
    messages, setMessages, activeCategory, setActiveCategory
  }

  return (
    <AppCtx.Provider value={ctx}>
      <AppLayout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/modules" element={<ModulesPage />} />
          <Route path="/modules/:courseId" element={<VibeClassroom api={api} />} />
          <Route path="/lessons/:lessonId" element={<LessonPage />} />
          <Route path="/ai-tutor" element={<AITutorPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/quick-test" element={<QuickTestPage />} />
          <Route path="/wake-up" element={<WakeUpPage />} />
          <Route path="/work-with-me" element={<WorkWithMePage />} />
          <Route path="/timetable" element={<TimeTablePage />} />
          <Route path="/assignments" element={<AssignmentsPage />} />
          <Route path="/upcoming" element={<UpcomingPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/records" element={<RecordsPage />} />
          <Route path="/admin/*" element={<AdminDashboard api={api} user={user} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLayout>
    </AppCtx.Provider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <MainApp />
    </BrowserRouter>
  )
}