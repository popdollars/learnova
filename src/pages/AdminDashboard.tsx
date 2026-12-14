// @ts-nocheck
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Shield, Users, FileText, BookOpen, LoaderCircle, AlertCircle, RefreshCw,
  ArrowLeft, CheckCircle2, Trash2, Activity, Search, Eye, EyeOff, UserCheck,
  UserX, Play, Send, Server, Sparkles, Clock, X, ChevronRight,
  BarChart3, Settings, Terminal, CreditCard, Download, ToggleLeft, Megaphone,
} from 'lucide-react'
import type { ApiResult, AuthUser } from '../types'

/* ---------------- TYPES ---------------- */

type AdminUser = {
  id: string
  email?: string
  display_name?: string
  role?: string
  status?: string
  plan?: string
  subscription_status?: string
  created_at?: string
  last_seen?: string
  metadata?: Record<string, any>
}

type AdminDoc = {
  id: string
  file_name?: string
  ai_course_title?: string
  ai_subject?: string
  processing_status?: string
  processing_error?: string
  category?: string
  file_size?: number
  created_at?: string
  user_id?: string
}

type AdminCourse = {
  id: string
  title?: string
  subject?: string
  document_id?: string
  created_at?: string
  status?: string
}

type AuditEntry = { id: string; action: string; target?: string; actor?: string; at: string; detail?: string }
type AiHealth = { provider?: string; ok?: boolean; latency_ms?: number; model?: string; message?: string }
type FeatureFlag = { key: string; label: string; enabled: boolean; description?: string }
type Tab = 'overview' | 'users' | 'documents' | 'courses' | 'billing' | 'ai' | 'activity' | 'system'

/* ---------------- HELPERS ---------------- */

const TAB_META: { id: Tab; label: string; icon: any }[] = [
  { id: 'overview',  label: 'Overview',  icon: Activity },
  { id: 'users',     label: 'Users',     icon: Users },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'courses',   label: 'Courses',   icon: BookOpen },
  { id: 'billing',   label: 'Billing',   icon: CreditCard },
  { id: 'ai',        label: 'AI System', icon: Sparkles },
  { id: 'activity',  label: 'Activity',  icon: Clock },
  { id: 'system',    label: 'System',    icon: Server },
]

const ROLE_RANK: Record<string, number> = { student: 1, tutor: 2, admin: 3, superadmin: 4 }
const OK_STATES = ['completed', 'active', 'ready', 'ok', 'paid', 'trialing']
const BAD_STATES = ['failed', 'error', 'suspended', 'past_due', 'canceled']

const fmtDate = (v?: string) => { if (!v) return '—'; try { return new Date(v).toLocaleString() } catch { return v } }
const fmtSize = (b?: number) => !b ? '—' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`
const badgeFor = (status?: string) => {
  const s = (status || '').toLowerCase()
  if (!s) return { label: 'unknown', cls: 'warn' }
  if (OK_STATES.includes(s)) return { label: status!, cls: 'success' }
  if (BAD_STATES.includes(s)) return { label: status!, cls: 'danger' }
  return { label: status!, cls: 'warn' }
}
const matches = (fields: (string | undefined)[], q: string) => {
  const lower = q.trim().toLowerCase()
  return !lower || fields.some(f => (f || '').toLowerCase().includes(lower))
}
const confirmAction = (m: string) => window.confirm(m)

/* ---------------- MAIN ---------------- */

export default function AdminDashboard({
  api,
  user,
}: {
  api: (path: string, options?: RequestInit) => Promise<ApiResult>
  user: AuthUser
}) {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('overview')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [users, setUsers] = useState<AdminUser[]>([])
  const [docs, setDocs] = useState<AdminDoc[]>([])
  const [courses, setCourses] = useState<AdminCourse[]>([])
  const [activity, setActivity] = useState<AuditEntry[]>([])
  const [aiHealth, setAiHealth] = useState<AiHealth | null>(null)
  const [flags, setFlags] = useState<FeatureFlag[]>([
    { key: 'payments', label: 'Payments', enabled: false, description: 'Enable Stripe / Paystack / MoMo checkout' },
    { key: 'ai_tutor', label: 'Jonathan AI', enabled: true, description: 'Inline AI tutor + chat' },
    { key: 'wake_up', label: 'Wake Me Up', enabled: true, description: '75-second alertness challenge' },
    { key: 'public_classes', label: 'Public Classes', enabled: false, description: 'Share courses via link' },
  ])

  const [search, setSearch] = useState('')
  const [docFilter, setDocFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [testPrompt, setTestPrompt] = useState('')
  const [testReply, setTestReply] = useState('')
  const [testingAi, setTestingAi] = useState(false)
  const [systemInfo, setSystemInfo] = useState<any>(null)
  const [broadcast, setBroadcast] = useState('')
  const [autoRefresh, setAutoRefresh] = useState(false)

  const isAdmin = (ROLE_RANK[user?.role || 'student'] || 0) >= ROLE_RANK.admin

  const log = useCallback((action: string, target?: string, detail?: string) => {
    setActivity(prev => [{
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      action, target, detail, actor: user?.email || 'admin',
      at: new Date().toISOString(),
    }, ...prev].slice(0, 100))
  }, [user?.email])

  const safeGet = useCallback(async (...paths: string[]) => {
    for (const p of paths) {
      try { return await api(p) } catch { /* try next */ }
    }
    return null
  }, [api])

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setRefreshing(true)
    const [u, d, c, a, h, s] = await Promise.all([
      safeGet('/api/admin/users', '/api/users'),
      safeGet('/api/admin/documents', '/api/documents'),
      safeGet('/api/admin/courses', '/api/student/courses'),
      safeGet('/api/admin/activity'),
      safeGet('/api/admin/ai/health', '/api/ai/health'),
      safeGet('/api/admin/system', '/api/system'),
    ])
    if (u) setUsers((u as any).users || (u as any).data || [])
    if (d) setDocs((d as any).documents || (d as any).data || [])
    if (c) setCourses((c as any).courses || (c as any).data || [])
    if (a) setActivity((a as any).activity || (a as any).entries || [])
    setAiHealth(h ? ((h as any).health || (h as any).data || h) : { ok: true, provider: 'Groq', message: 'Fallback mode' })
    if (s) setSystemInfo((s as any).system || (s as any).data || s)
    if (!u && !d) setError('Admin endpoints not responding. Showing what the server allows.')
    setLoading(false)
    setRefreshing(false)
  }, [safeGet])

  useEffect(() => { void loadAll() }, [loadAll])

  useEffect(() => {
    if (!autoRefresh) return
    const t = window.setInterval(() => void loadAll(true), 15000)
    return () => window.clearInterval(t)
  }, [autoRefresh, loadAll])

  /* ---------------- ACTIONS ---------------- */

  const run = async (fn: () => Promise<any>, success: string, action: string, target?: string) => {
    if (!isAdmin) return setNotice('Admin role required.')
    try {
      await fn()
      log(action, target)
      setNotice(success)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Action failed.')
    }
  }

  const changeRole = (u: AdminUser, role: string) => {
    if (!confirmAction(`Change ${u.email || u.id} → ${role}?`)) return
    void run(async () => {
      await api(`/api/admin/users/${u.id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) })
      setUsers(p => p.map(x => x.id === u.id ? { ...x, role } : x))
    }, `Role updated → ${role}`, 'role.change', u.email || u.id)
  }

  const toggleUserStatus = (u: AdminUser) => {
    const next = u.status === 'suspended' ? 'active' : 'suspended'
    if (!confirmAction(`${next === 'suspended' ? 'Suspend' : 'Reactivate'} ${u.email || u.id}?`)) return
    void run(async () => {
      await api(`/api/admin/users/${u.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: next }) })
      setUsers(p => p.map(x => x.id === u.id ? { ...x, status: next } : x))
    }, `${u.email || u.id} → ${next}`, next === 'suspended' ? 'user.suspend' : 'user.activate', u.email || u.id)
  }

  const deleteUser = (u: AdminUser) => {
    if (u.id === user.id) return setNotice('You cannot delete yourself.')
    if (!confirmAction(`Permanently delete ${u.email || u.id}?`)) return
    void run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: 'DELETE' })
      setUsers(p => p.filter(x => x.id !== u.id))
    }, `Deleted ${u.email || u.id}`, 'user.delete', u.email || u.id)
  }

  const deleteDoc = (d: AdminDoc) => {
    if (!confirmAction(`Delete "${d.file_name || d.id}"?`)) return
    void run(async () => {
      await api(`/api/documents/${d.id}`, { method: 'DELETE' })
      setDocs(p => p.filter(x => x.id !== d.id))
    }, 'Document deleted', 'document.delete', d.file_name || d.id)
  }

  const reprocessDoc = (d: AdminDoc) => {
    void run(async () => {
      await api(`/api/admin/documents/${d.id}/reprocess`, { method: 'POST' })
      setDocs(p => p.map(x => x.id === d.id ? { ...x, processing_status: 'processing' } : x))
    }, `Reprocessing ${d.file_name || d.id}…`, 'document.reprocess', d.file_name || d.id)
  }

  const toggleFlag = (key: string) => {
    setFlags(prev => prev.map(f => f.key === key ? { ...f, enabled: !f.enabled } : f))
    log('feature.toggle', key)
  }

  const sendBroadcast = () => {
    const text = broadcast.trim()
    if (!text) return
    void run(async () => {
      await api('/api/admin/broadcast', { method: 'POST', body: JSON.stringify({ message: text }) })
      setBroadcast('')
    }, 'Announcement sent', 'broadcast.send', text.slice(0, 40))
  }

  const exportUsersCsv = () => {
    const rows = [['id', 'email', 'name', 'role', 'status', 'plan', 'created_at']]
    users.forEach(u => rows.push([u.id, u.email || '', u.display_name || '', u.role || 'student', u.status || 'active', u.plan || 'free', u.created_at || '']))
    const csv = rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `learnova-users-${Date.now()}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
    log('users.export')
  }

  const runAiTest = async () => {
    if (!testPrompt.trim()) return
    setTestingAi(true); setTestReply('')
    try {
      const res: any = await api('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message: testPrompt.trim() }) })
      setTestReply(res.reply || '(empty reply)')
      log('ai.test', undefined, testPrompt.slice(0, 60))
    } catch (err) {
      setTestReply(err instanceof Error ? `ERROR: ${err.message}` : 'ERROR')
    } finally { setTestingAi(false) }
  }

  /* ---------------- DERIVED ---------------- */

  const stats = useMemo(() => {
    const completed = docs.filter(d => d.processing_status === 'completed').length
    const failed = docs.filter(d => d.processing_status === 'failed').length
    const processing = docs.length - completed - failed
    const admins = users.filter(u => ROLE_RANK[u.role || 'student'] >= ROLE_RANK.admin).length
    const paid = users.filter(u => u.subscription_status === 'active' || u.plan === 'pro').length
    return { users: users.length, admins, docs: docs.length, completed, failed, processing, courses: courses.length || completed, paid }
  }, [users, docs, courses])

  const filteredUsers = useMemo(
    () => users.filter(u => matches([u.email, u.display_name, u.role, u.id], search)),
    [users, search]
  )

  const filteredDocs = useMemo(() => {
    let list = docs
    if (docFilter !== 'all') {
      list = list.filter(d => {
        const s = (d.processing_status || '').toLowerCase()
        if (docFilter === 'completed') return s === 'completed'
        if (docFilter === 'failed') return s === 'failed'
        return s !== 'completed' && s !== 'failed'
      })
    }
    return list.filter(d => matches([d.file_name, d.ai_course_title, d.ai_subject, d.id], search))
  }, [docs, docFilter, search])

  /* ---------------- RENDER ---------------- */

  return (
    <div style={{ minHeight: '100vh', background: 'var(--background)', color: 'var(--ink)', display: 'flex' }}>
      <aside style={{ width: 240, borderRight: '1px solid var(--line)', padding: 20, display: 'flex', flexDirection: 'column', gap: 16, background: 'var(--surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--brand)', display: 'grid', placeItems: 'center', color: 'white' }}><Shield size={20} /></div>
          <div>
            <strong style={{ display: 'block', fontSize: 15 }}>Command Center</strong>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>{user?.role || 'student'}</span>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
          {TAB_META.map(t => {
            const Icon = t.icon; const active = tab === t.id
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 12px', borderRadius: 10, fontSize: 13, fontWeight: active ? 700 : 500,
                  background: active ? 'var(--brand-soft)' : 'transparent',
                  color: active ? 'var(--brand)' : 'var(--ink)',
                  border: 'none', cursor: 'pointer', textAlign: 'left',
                }}
              >
                <Icon size={16} /> {t.label}
              </button>
            )
          })}
        </nav>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn ghost" onClick={() => navigate('/')} style={{ justifyContent: 'flex-start' }}><ArrowLeft size={14} /> Back to app</button>
          <button className="btn ghost" onClick={() => void loadAll(true)} disabled={refreshing} style={{ justifyContent: 'flex-start' }}>
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Refresh data
          </button>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)', paddingLeft: 6 }}>
            <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} />
            Auto-refresh 15s
          </label>
        </div>
      </aside>

      <main style={{ flex: 1, padding: '24px 32px', overflowY: 'auto', maxHeight: '100vh' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <h1 style={{ fontSize: 28, fontWeight: 800, margin: 0 }}>{TAB_META.find(t => t.id === tab)?.label}</h1>
            <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
              Signed in as {user?.email} · <strong>{user?.role}</strong>{!isAdmin && ' (read-only)'}
            </p>
          </div>
          {refreshing && <LoaderCircle className="spin" size={20} color="var(--brand)" />}
        </div>

        {notice && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, background: 'var(--brand-soft)', color: 'var(--brand)', marginBottom: 16, fontSize: 13 }}>
            <CheckCircle2 size={16} /><span style={{ flex: 1 }}>{notice}</span>
            <button className="icon-btn" onClick={() => setNotice('')}><X size={14} /></button>
          </div>
        )}
        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, background: '#FFF0F0', color: 'var(--danger)', marginBottom: 16, fontSize: 13 }}>
            <AlertCircle size={16} /><span style={{ flex: 1 }}>{error}</span>
            <button className="icon-btn" onClick={() => setError('')}><X size={14} /></button>
          </div>
        )}

        {loading ? (
          <div style={{ minHeight: '50vh', display: 'grid', placeItems: 'center', color: 'var(--brand)' }}>
            <LoaderCircle className="spin" size={32} />
          </div>
        ) : tab === 'overview' ? (
          <OverviewTab stats={stats} aiHealth={aiHealth} activity={activity.slice(0, 8)} flags={flags} onToggleFlag={toggleFlag} onTab={setTab} />
        ) : tab === 'users' ? (
          <UsersTab users={filteredUsers} search={search} setSearch={setSearch} expandedId={expandedId} setExpandedId={setExpandedId}
            isAdmin={isAdmin} meId={user.id} onChangeRole={changeRole} onToggleStatus={toggleUserStatus} onDelete={deleteUser} onExport={exportUsersCsv} />
        ) : tab === 'documents' ? (
          <DocumentsTab docs={filteredDocs} search={search} setSearch={setSearch} filter={docFilter} setFilter={setDocFilter}
            expandedId={expandedId} setExpandedId={setExpandedId} onDelete={deleteDoc} onReprocess={reprocessDoc} />
        ) : tab === 'courses' ? (
          <CoursesTab docs={docs} courses={courses} />
        ) : tab === 'billing' ? (
          <BillingTab users={users} stats={stats} broadcast={broadcast} setBroadcast={setBroadcast} onSend={sendBroadcast} />
        ) : tab === 'ai' ? (
          <AiTab health={aiHealth} prompt={testPrompt} setPrompt={setTestPrompt} reply={testReply} testing={testingAi}
            onTest={runAiTest} onRefresh={() => void loadAll(true)} />
        ) : tab === 'activity' ? (
          <ActivityTab entries={activity} />
        ) : (
          <SystemTab info={systemInfo} user={user} apiBase={(import.meta as any).env?.VITE_API_URL || 'auto'} />
        )}
      </main>
    </div>
  )
}

/* ---------------- SHARED UI ---------------- */

const Card = ({ children, style }: any) => <div className="card" style={{ padding: 20, ...style }}>{children}</div>
const Row = ({ k, v }: any) => (
  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
    <span style={{ color: 'var(--muted)' }}>{k}</span>{v}
  </div>
)

function StatCard({ label, value, sub, icon: Icon, color }: any) {
  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1.2, color: 'var(--muted)', fontWeight: 700 }}>{label}</div>
          <div style={{ fontSize: 34, fontWeight: 800, marginTop: 6 }}>{value}</div>
          {sub && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{sub}</div>}
        </div>
        <div style={{ width: 42, height: 42, borderRadius: 12, background: `${color}1a`, display: 'grid', placeItems: 'center', color }}><Icon size={20} /></div>
      </div>
    </Card>
  )
}

/* ---------------- TABS ---------------- */

function OverviewTab({ stats, aiHealth, activity, flags, onToggleFlag, onTab }: any) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
        <StatCard label="Total Users" value={stats.users} sub={`${stats.admins} admin · ${stats.paid} paid`} icon={Users} color="#2B6CB0" />
        <StatCard label="Documents" value={stats.docs} sub={`${stats.completed} ready · ${stats.processing} processing`} icon={FileText} color="#DF535B" />
        <StatCard label="Active Courses" value={stats.courses} sub="AI-generated" icon={BookOpen} color="#147E5E" />
        <StatCard label="Failed Jobs" value={stats.failed} sub={stats.failed > 0 ? 'Needs attention' : 'All clear'} icon={AlertCircle} color="#C43E48" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <Card>
          <h3 style={{ fontSize: 14, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><Sparkles size={16} color="var(--brand)" /> AI System Health</h3>
          {aiHealth ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <Row k="Status" v={<span className={`badge ${aiHealth.ok ? 'success' : 'danger'}`}>{aiHealth.ok ? 'Online' : 'Offline'}</span>} />
              {aiHealth.provider && <Row k="Provider" v={<strong>{aiHealth.provider}</strong>} />}
              {aiHealth.model && <Row k="Model" v={<strong>{aiHealth.model}</strong>} />}
              {typeof aiHealth.latency_ms === 'number' && <Row k="Latency" v={<strong>{aiHealth.latency_ms} ms</strong>} />}
              {aiHealth.message && <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>{aiHealth.message}</p>}
            </div>
          ) : <p style={{ fontSize: 13, color: 'var(--muted)' }}>No health data.</p>}
        </Card>

        <Card>
          <h3 style={{ fontSize: 14, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><Clock size={16} color="var(--brand)" /> Recent Activity</h3>
          {activity.length === 0 ? <p style={{ fontSize: 13, color: 'var(--muted)' }}>No activity yet.</p> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activity.map((a: AuditEntry) => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, paddingBottom: 6, borderBottom: '1px solid var(--line)' }}>
                  <span><strong>{a.action}</strong> {a.target && <span style={{ color: 'var(--muted)' }}>· {a.target}</span>}</span>
                  <span style={{ color: 'var(--muted)' }}>{fmtDate(a.at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <h3 style={{ fontSize: 14, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><ToggleLeft size={16} color="var(--brand)" /> Feature Flags</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {flags.map((f: FeatureFlag) => (
            <div key={f.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div>
                <strong style={{ fontSize: 13 }}>{f.label}</strong>
                {f.description && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{f.description}</div>}
              </div>
              <button onClick={() => onToggleFlag(f.key)}
                style={{
                  padding: '4px 12px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                  background: f.enabled ? 'var(--brand)' : 'var(--surface)',
                  color: f.enabled ? 'white' : 'var(--muted)',
                  border: '1px solid var(--line)', cursor: 'pointer',
                }}
              >
                {f.enabled ? 'ON' : 'OFF'}
              </button>
            </div>
          ))}
        </div>
      </Card>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => onTab('users')}>Manage Users <ChevronRight size={14} /></button>
        <button className="btn ghost" onClick={() => onTab('documents')}>Documents <ChevronRight size={14} /></button>
        <button className="btn ghost" onClick={() => onTab('ai')}>AI Console <ChevronRight size={14} /></button>
      </div>
    </div>
  )
}

function UsersTab({ users, search, setSearch, expandedId, setExpandedId, isAdmin, meId, onChangeRole, onToggleStatus, onDelete, onExport }: any) {
  return (
    <div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="search" style={{ flex: 1, maxWidth: 420 }}>
          <Search size={18} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users…" />
        </div>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>{users.length} user{users.length === 1 ? '' : 's'}</span>
        <button className="btn ghost" onClick={onExport}><Download size={14} /> Export CSV</button>
      </div>

      {users.length === 0 ? (
        <Card><p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No users match.</p></Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {users.map((u: AdminUser) => {
            const open = expandedId === u.id
            const badge = badgeFor(u.status || 'active')
            return (
              <div key={u.id} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'grid', placeItems: 'center', fontWeight: 800 }}>
                    {(u.display_name || u.email || '?').charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {u.display_name || 'Unnamed user'}
                      {u.id === meId && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--brand)' }}>(you)</span>}
                    </strong>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>{u.email || u.id}</span>
                  </div>
                  <span className={`badge ${badge.cls}`}>{u.role || 'student'}</span>
                  <span className={`badge ${badge.cls}`}>{badge.label}</span>
                  <button className="icon-btn" onClick={() => setExpandedId(open ? null : u.id)}>
                    {open ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {open && (
                  <div style={{ padding: '12px 16px', borderTop: '1px solid var(--line)', background: 'var(--background)' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10, fontSize: 12, marginBottom: 12 }}>
                      <div><span style={{ color: 'var(--muted)' }}>ID: </span>{u.id}</div>
                      <div><span style={{ color: 'var(--muted)' }}>Created: </span>{fmtDate(u.created_at)}</div>
                      <div><span style={{ color: 'var(--muted)' }}>Last seen: </span>{fmtDate(u.last_seen)}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <select value={u.role || 'student'} disabled={!isAdmin} onChange={e => onChangeRole(u, e.target.value)}
                        style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface)', fontSize: 12 }}
                      >
                        <option value="student">Student</option>
                        <option value="tutor">Tutor</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button className="btn ghost" disabled={!isAdmin} onClick={() => onToggleStatus(u)}>
                        {u.status === 'suspended' ? <><UserCheck size={14} /> Reactivate</> : <><UserX size={14} /> Suspend</>}
                      </button>
                      <button className="btn danger" disabled={!isAdmin || u.id === meId} onClick={() => onDelete(u)}><Trash2 size={14} /> Delete</button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function DocumentsTab({ docs, search, setSearch, filter, setFilter, expandedId, setExpandedId, onDelete, onReprocess }: any) {
  return (
    <div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="search" style={{ flex: 1, maxWidth: 420 }}>
          <Search size={18} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search documents…" />
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['all', 'completed', 'processing', 'failed'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              style={{
                padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700,
                background: filter === f ? 'var(--brand)' : 'var(--surface)',
                color: filter === f ? 'white' : 'var(--muted)',
                border: '1px solid var(--line)', cursor: 'pointer', textTransform: 'capitalize',
              }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {docs.length === 0 ? (
        <Card><p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No documents match.</p></Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {docs.map((d: AdminDoc) => {
            const badge = badgeFor(d.processing_status)
            const open = expandedId === d.id
            return (
              <div key={d.id} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px' }}>
                  <FileText size={18} color="#DF535B" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {d.ai_course_title || d.file_name || d.id}
                    </strong>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {d.ai_subject || 'General'} · {fmtSize(d.file_size)} · {fmtDate(d.created_at)}
                    </span>
                  </div>
                  <span className={`badge ${badge.cls}`}>{badge.label}</span>
                  <button className="icon-btn" onClick={() => setExpandedId(open ? null : d.id)}>
                    {open ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {open && (
                  <div style={{ padding: '12px 16px', borderTop: '1px solid var(--line)', background: 'var(--background)' }}>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
                      <div><strong>Doc ID:</strong> {d.id}</div>
                      {d.file_name && <div><strong>File:</strong> {d.file_name}</div>}
                      {d.processing_error && <div style={{ color: 'var(--danger)' }}><strong>Error:</strong> {d.processing_error}</div>}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn ghost" onClick={() => onReprocess(d)}><Play size={14} /> Reprocess</button>
                      <button className="btn danger" onClick={() => onDelete(d)}><Trash2 size={14} /> Delete</button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function CoursesTab({ docs, courses }: any) {
  const derived = courses.length ? courses : docs
    .filter((d: AdminDoc) => d.processing_status === 'completed')
    .map((d: AdminDoc) => ({
      id: d.id, title: d.ai_course_title || d.file_name, subject: d.ai_subject || 'General',
      document_id: d.id, status: 'ready', created_at: d.created_at,
    }))

  return (
    <div>
      <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>
        {derived.length} course{derived.length === 1 ? '' : 's'} generated from processed documents.
      </p>
      {derived.length === 0 ? (
        <Card><p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No courses yet. Courses appear automatically once documents finish processing.</p></Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {derived.map((c: any) => (
            <Card key={c.id} style={{ padding: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'grid', placeItems: 'center' }}>
                  <BookOpen size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block', fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {c.title || 'Untitled course'}
                  </strong>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>{c.subject || 'General'}</span>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)' }}>
                <span>{fmtDate(c.created_at)}</span>
                <span className="badge success">ready</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

function BillingTab({ users, stats, broadcast, setBroadcast, onSend }: any) {
  const paidUsers = users.filter((u: AdminUser) => u.subscription_status === 'active' || u.plan === 'pro')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
        <StatCard label="Paid Subscribers" value={stats.paid} sub="Active subscriptions" icon={CreditCard} color="#147E5E" />
        <StatCard label="Free Users" value={Math.max(0, stats.users - stats.paid)} sub="Not subscribed" icon={Users} color="#2B6CB0" />
      </div>

      <Card>
        <h3 style={{ fontSize: 14, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CreditCard size={16} color="var(--brand)" /> Subscription Ready
        </h3>
        <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 12 }}>
          Wire Stripe / Paystack / MoMo in the backend and populate <code>plan</code> + <code>subscription_status</code> on users.
        </p>
        {paidUsers.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>No paid subscribers yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {paidUsers.map((u: AdminUser) => (
              <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                <span><strong>{u.email || u.id}</strong> · {u.plan || 'pro'}</span>
                <span className="badge success">{u.subscription_status || 'active'}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h3 style={{ fontSize: 14, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Megaphone size={16} color="var(--brand)" /> Broadcast Announcement
        </h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            value={broadcast}
            onChange={e => setBroadcast(e.target.value)}
            placeholder="Message to all users…"
            style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--background)', fontSize: 13 }}
          />
          <button className="btn" onClick={onSend} disabled={!broadcast.trim()}><Send size={14} /> Send</button>
        </div>
      </Card>
    </div>
  )
}

function AiTab({ health, prompt, setPrompt, reply, testing, onTest, onRefresh }: any) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontSize: 14, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Sparkles size={16} color="var(--brand)" /> AI System Status</h3>
          <button className="btn ghost" onClick={onRefresh}><RefreshCw size={14} /> Refresh</button>
        </div>
        {health ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, fontSize: 13 }}>
            <div><span style={{ color: 'var(--muted)' }}>Status: </span><span className={`badge ${health.ok ? 'success' : 'danger'}`}>{health.ok ? 'Online' : 'Offline'}</span></div>
            {health.provider && <div><span style={{ color: 'var(--muted)' }}>Provider: </span><strong>{health.provider}</strong></div>}
            {health.model && <div><span style={{ color: 'var(--muted)' }}>Model: </span><strong>{health.model}</strong></div>}
            {typeof health.latency_ms === 'number' && <div><span style={{ color: 'var(--muted)' }}>Latency: </span><strong>{health.latency_ms} ms</strong></div>}
            {health.message && <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--muted)' }}>{health.message}</div>}
          </div>
        ) : <p style={{ fontSize: 13, color: 'var(--muted)' }}>No health data.</p>}
      </Card>

      <Card>
        <h3 style={{ fontSize: 14, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><Terminal size={16} color="var(--brand)" /> Live AI Test Console</h3>
        <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>Send a prompt to <code>/api/ai/chat</code> to verify the AI pipeline end-to-end.</p>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') onTest() }}
            placeholder="Ask Jonathan anything..."
            style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--background)', fontSize: 13 }}
          />
          <button className="btn" onClick={onTest} disabled={testing || !prompt.trim()}>
            {testing ? <LoaderCircle size={14} className="spin" /> : <Send size={14} />}
            {testing ? 'Sending…' : 'Send'}
          </button>
        </div>
        {reply && (
          <div style={{ padding: 14, borderRadius: 10, background: 'var(--brand-soft)', fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
            {reply}
          </div>
        )}
      </Card>
    </div>
  )
}

function ActivityTab({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) {
    return (
      <Card>
        <div style={{ textAlign: 'center', color: 'var(--muted)' }}>
          <BarChart3 size={32} style={{ marginBottom: 10 }} />
          <p style={{ fontSize: 13 }}>No activity yet. Admin actions will be logged here.</p>
        </div>
      </Card>
    )
  }
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      {entries.map((e, i) => (
        <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: i < entries.length - 1 ? '1px solid var(--line)' : 'none' }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'grid', placeItems: 'center' }}>
            <Activity size={14} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ fontSize: 13 }}>{e.action}</strong>
            {e.target && <span style={{ fontSize: 12, color: 'var(--muted)' }}> · {e.target}</span>}
            {e.detail && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{e.detail}</div>}
          </div>
          <span style={{ fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{fmtDate(e.at)}</span>
        </div>
      ))}
    </div>
  )
}

function SystemTab({ info, user, apiBase }: any) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card>
        <h3 style={{ fontSize: 14, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><Server size={16} color="var(--brand)" /> Environment</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
          <div><span style={{ color: 'var(--muted)' }}>API base: </span><code>{apiBase}</code></div>
          <div><span style={{ color: 'var(--muted)' }}>User role: </span><strong>{user?.role}</strong></div>
          <div><span style={{ color: 'var(--muted)' }}>User ID: </span><code>{user?.id}</code></div>
          <div><span style={{ color: 'var(--muted)' }}>Email: </span>{user?.email}</div>
          <div><span style={{ color: 'var(--muted)' }}>Frontend: </span>Vite dev</div>
          <div><span style={{ color: 'var(--muted)' }}>Build: </span>{new Date().toLocaleDateString()}</div>
        </div>
      </Card>

      {info && (
        <Card>
          <h3 style={{ fontSize: 14, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}><Settings size={16} color="var(--brand)" /> Server Info</h3>
          <pre style={{ fontSize: 12, background: 'var(--background)', padding: 14, borderRadius: 10, overflow: 'auto' }}>
            {JSON.stringify(info, null, 2)}
          </pre>
        </Card>
      )}
    </div>
  )
}