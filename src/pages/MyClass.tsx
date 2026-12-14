// @ts-nocheck
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, Lock, LoaderCircle, AlertCircle,
  RotateCcw, Sparkles, Send,
} from 'lucide-react'
import type { ApiResult } from '../types'

type Doc = {
  id: string
  file_name: string
  ai_course_title?: string
  ai_subject?: string
  ai_summary?: string
  institution?: string
  faculty?: string
  year_level?: string
  processing_status?: string
  tags?: string[]
}

type FlowNode = { tag: string; label: string; sub?: string }
type CheckQ = { question: string; options: string[]; correctIndex: number; feedback: string }
type StepNode = { id: string; title: string; subtitle?: string; flow: FlowNode[]; check: CheckQ }

const CACHE_KEY = (id: string) => `learnova_vibe_path_${id}`

const DEFAULT_FLOW: FlowNode[] = [
  { tag: 'Step 1', label: 'FETCH', sub: 'Instructions from memory to registers' },
  { tag: 'Step 2', label: 'DECODE', sub: 'Control Unit decodes opcode' },
  { tag: 'Step 3', label: 'EXECUTE', sub: 'ALU computes' },
]

const DEFAULT_STEPS: StepNode[] = [
  {
    id: 's1',
    title: 'Fetch–Decode–Execute Loop',
    subtitle: 'Interactive Flow Module',
    flow: DEFAULT_FLOW,
    check: {
      question: 'Quick Mastery Check: What happens right after instructions are fetched?',
      options: ['Decode operation', 'Store to SSD'],
      correctIndex: 0,
      feedback: 'Correct. Control Unit decodes the opcode.',
    },
  },
  {
    id: 's2',
    title: 'Memory Hierarchy: RAM vs SSD',
    subtitle: 'Interactive Flow Module',
    flow: [
      { tag: 'Step 1', label: 'RAM', sub: 'Fast volatile memory' },
      { tag: 'Step 2', label: 'CACHE', sub: 'Faster than RAM' },
      { tag: 'Step 3', label: 'SSD', sub: 'Persistent storage' },
    ],
    check: {
      question: 'Quick Mastery Check: Which is persistent storage?',
      options: ['RAM', 'SSD'],
      correctIndex: 1,
      feedback: 'Correct. SSD keeps data after power off.',
    },
  },
]

function normalizePath(raw: any, fallbackTitle: string): { topic: string; title: string; steps: StepNode[] } | null {
  if (!raw || typeof raw !== 'object') return null
  const steps: StepNode[] = Array.isArray(raw.steps) ? raw.steps.map((s: any, i: number) => ({
    id: s.id || `step-${i}`,
    title: String(s.title || `Step ${i + 1}`),
    subtitle: String(s.subtitle || `Step ${i + 1} of ${raw.steps?.length || 1} · Interactive Flow Module`),
    flow: Array.isArray(s.flow) ? s.flow.map((f: any) => ({
      tag: String(f.tag || ''),
      label: String(f.label || ''),
      sub: String(f.sub || ''),
    })) : DEFAULT_FLOW,
    check: {
      question: String(s.check?.question || 'Quick Mastery Check'),
      options: Array.isArray(s.check?.options) ? s.check.options.map(String) : ['Option A', 'Option B'],
      correctIndex: Number.isFinite(s.check?.correctIndex) ? s.check.correctIndex : 0,
      feedback: String(s.check?.feedback || 'Correct.'),
    },
  })) : DEFAULT_STEPS
  return {
    topic: String(raw.topic || fallbackTitle),
    title: String(raw.title || fallbackTitle),
    steps,
  }
}

function loadCache(id: string): any | null {
  try { const r = localStorage.getItem(CACHE_KEY(id)); return r ? JSON.parse(r) : null } catch { return null }
}

export default function MyClass({ api }: { api: (p: string, o?: RequestInit) => Promise<ApiResult> }) {
  const navigate = useNavigate()
  const [docs, setDocs] = useState<Doc[]>([])
  const [loadingDocs, setLoadingDocs] = useState(true)
  const [error, setError] = useState('')

  // Vibe Learning Space: idle (AI waiting) → pathway (visual learning)
  const [phase, setPhase] = useState<'idle' | 'pathway'>('idle')
  const [goal, setGoal] = useState('')
  const [activeDocId, setActiveDocId] = useState<string | null>(null)

  const [path, setPath] = useState<{ topic: string; title: string; steps: StepNode[] } | null>(null)
  const [pace, setPace] = useState<'flow' | 'sprint' | 'deep'>('flow')
  const [stepIdx, setStepIdx] = useState(0)
  const [flowIdx, setFlowIdx] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const [doneMap, setDoneMap] = useState<Record<number, boolean>>({})

  /* Load the student's real documents */
  const loadDocs = useCallback(async () => {
    setLoadingDocs(true); setError('')
    try {
      const res = await api('/api/documents')
      const list = ((res.documents || []) as any[]) as Doc[]
      setDocs(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your learning space.')
    } finally { setLoadingDocs(false) }
  }, [api])

  useEffect(() => { void loadDocs() }, [loadDocs])

  /* Chips derived from the student's real documents */
  const chips = useMemo(() => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const d of docs) {
      const s = (d.ai_subject || '').trim()
      if (s && !seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); out.push(s) }
      if (out.length >= 4) break
    }
    if (out.length === 0) return ['Microsoft Excel', 'ODK Mobile Data', 'File Management', 'ICT Skills']
    return out
  }, [docs])

  /* Match documents against what the student typed */
  const matches = useMemo(() => {
    const q = goal.trim().toLowerCase()
    if (!q) return []
    return docs.filter(d =>
      (d.ai_course_title || '').toLowerCase().includes(q) ||
      (d.ai_subject || '').toLowerCase().includes(q) ||
      (d.file_name || '').toLowerCase().includes(q) ||
      (d.ai_summary || '').toLowerCase().includes(q) ||
      (d.tags || []).join(' ').toLowerCase().includes(q)
    )
  }, [docs, goal])

  /* When student picks a course → load/generate its pathway */
  const openDoc = async (d: Doc) => {
    setActiveDocId(d.id)
    setGoal('')
    setSelected(null); setStepIdx(0); setFlowIdx(1); setDoneMap({})
    setPath(null)
    setPhase('pathway')

    const cached = loadCache(d.id)
    if (cached) {
      const norm = normalizePath(cached, d.ai_course_title || d.file_name)
      if (norm) { setPath(norm); return }
    }

    try {
      const saved: any = await api(`/api/ai/saved-lesson?courseId=${encodeURIComponent(d.id)}`)
      const norm = normalizePath(saved?.lesson, d.ai_course_title || d.file_name)
      if (norm) {
        setPath(norm)
        try { localStorage.setItem(CACHE_KEY(d.id), JSON.stringify(norm)) } catch { /* */ }
        return
      }
    } catch { /* generate */ }

    try {
      const gen: any = await api('/api/ai/generate-lesson', {
        method: 'POST',
        body: JSON.stringify({ courseId: d.id, documentId: d.id, goal: 'overview' }),
      })
      const norm = normalizePath(gen?.lesson, d.ai_course_title || d.file_name)
      if (norm) {
        setPath(norm)
        try { localStorage.setItem(CACHE_KEY(d.id), JSON.stringify(norm)) } catch { /* */ }
        return
      }
    } catch { /* fallback */ }

    const fallback = normalizePath(null, d.ai_course_title || d.file_name)
    if (fallback) setPath(fallback)
  }

  const backToSpace = () => {
    setPhase('idle'); setPath(null); setActiveDocId(null)
  }

  /* Pathway helpers */
  const steps = path?.steps || []
  const step = steps[stepIdx] || null
  const total = steps.length
  const doneCount = Object.values(doneMap).filter(Boolean).length
  const pct = total ? Math.round((doneCount / total) * 100) : 0
  const activeDoc = docs.find(d => d.id === activeDocId)

  const choose = (i: number) => {
    if (selected !== null || !step) return
    setSelected(i)
    if (i === step.check.correctIndex) setDoneMap(p => ({ ...p, [stepIdx]: true }))
  }
  const goPrev = () => { if (stepIdx > 0) { setStepIdx(stepIdx - 1); setSelected(null); setFlowIdx(1) } }
  const goNext = () => {
    if (!step || !doneMap[stepIdx]) return
    if (stepIdx + 1 >= total) { backToSpace(); return }
    setStepIdx(stepIdx + 1); setSelected(null); setFlowIdx(1)
  }

  /* ================= RENDER ================= */

  if (loadingDocs) {
    return (
      <div style={{ minHeight: '100vh', width: '100vw', display: 'grid', placeItems: 'center', color: '#1fd37a', background: '#0b1220' }}>
        <LoaderCircle className="spin" size={32} />
      </div>
    )
  }

  if (error) {
    return (
      <div style={{ minHeight: '100vh', width: '100vw', display: 'grid', placeItems: 'center', padding: 24, background: '#0b1220', color: '#e6edf7' }}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>Could not load Vibe Learning</h2>
          <p style={{ color: '#94a3b8', marginBottom: 20 }}>{error}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button className="btn ghost" onClick={() => void loadDocs()}><RotateCcw size={14} /> Retry</button>
            <button className="btn" onClick={() => navigate('/documents')}>Open Documents</button>
          </div>
        </div>
      </div>
    )
  }

  /* ================= PHASE 1 — IDLE (AI waiting) ================= */
  if (phase === 'idle') {
    return (
      <div style={{ minHeight: '100vh', width: '100vw', background: '#0b1220', color: '#e6edf7', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ width: '100%', maxWidth: 720, marginTop: '-8vh' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: '#1fd37a', fontWeight: 800, marginBottom: 14 }}>
              <Sparkles size={14} /> Vibe Learning Space
            </div>

            <h1 style={{ fontSize: 'clamp(24px, 3.2vw, 34px)', fontWeight: 800, letterSpacing: '-0.6px', margin: '0 0 8px', color: '#e6edf7' }}>
              Hi, I&apos;m Jonathan. What do you want to study today?
            </h1>
            <p style={{ color: '#94a3b8', fontSize: 14, margin: '0 0 26px' }}>
              Tell me a topic, a course, or a goal — I&apos;ll build your visual pathway.
            </p>

            <form
              onSubmit={e => {
                e.preventDefault()
                const q = goal.trim()
                if (!q) return
                if (matches.length) { void openDoc(matches[0]); return }
                if (docs.length) { void openDoc(docs[0]) }
              }}
              style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 10px 10px 18px', borderRadius: 16, background: '#111a2e', border: '1px solid rgba(255,255,255,0.08)', marginBottom: 16 }}
            >
              <input
                value={goal}
                onChange={e => setGoal(e.target.value)}
                placeholder="Tell me a topic, a course, or a goal…"
                autoFocus
                style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', color: '#e6edf7', fontSize: 15, padding: '6px 0' }}
              />
              <button
                type="submit"
                disabled={!goal.trim()}
                style={{ width: 42, height: 42, borderRadius: 12, background: goal.trim() ? '#1fd37a' : 'rgba(31,211,122,0.3)', color: '#0b1220', border: 'none', display: 'grid', placeItems: 'center', cursor: goal.trim() ? 'pointer' : 'not-allowed' }}
              >
                <Send size={16} />
              </button>
            </form>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 26 }}>
              {chips.map(c => (
                <button
                  key={c}
                  onClick={() => { setGoal(c) }}
                  style={{
                    padding: '9px 14px', borderRadius: 999, fontSize: 13, fontWeight: 700,
                    background: 'rgba(255,255,255,0.04)', color: '#cbd5e1',
                    border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer',
                  }}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* If the student typed something and there are matches, show the revealed course cards */}
            {goal.trim() && matches.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 26 }}>
                {matches.slice(0, 4).map(m => (
                  <button
                    key={m.id}
                    onClick={() => void openDoc(m)}
                    style={{
                      textAlign: 'left', padding: '16px 18px', borderRadius: 16,
                      background: 'rgba(31,211,122,0.06)', border: '1px solid rgba(31,211,122,0.35)',
                      color: '#e6edf7', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, cursor: 'pointer',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {m.ai_course_title || m.file_name}
                      </div>
                      <div style={{ fontSize: 12, color: '#94a3b8' }}>
                        {m.ai_subject || 'General'}{m.ai_summary ? ' · ' + m.ai_summary.slice(0, 80) : ''}
                      </div>
                    </div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1fd37a', fontSize: 13, fontWeight: 800 }}>
                      Start Vibe Learning <ArrowRight size={15} />
                    </span>
                  </button>
                ))}
              </div>
            )}

            {goal.trim() && matches.length === 0 && docs.length > 0 && (
              <div style={{ marginBottom: 26 }}>
                <div style={{ fontSize: 13, color: '#94a3b8', marginBottom: 12 }}>
                  I don&apos;t have anything on that yet — try one of your courses:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {docs.slice(0, 6).map(d => (
                    <button
                      key={d.id}
                      onClick={() => void openDoc(d)}
                      style={{
                        padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700,
                        background: 'rgba(255,255,255,0.04)', color: '#cbd5e1',
                        border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer',
                      }}
                    >
                      {d.ai_course_title || d.file_name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {docs.length === 0 && (
              <div style={{ padding: 18, borderRadius: 14, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 13, color: '#94a3b8' }}>
                You have no documents yet.{' '}
                <button onClick={() => navigate('/documents')} style={{ background: 'none', border: 'none', color: '#1fd37a', fontWeight: 700, cursor: 'pointer' }}>
                  Upload your first document
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  /* ================= PHASE 2 — PATHWAY (visual learning) ================= */
  const title = activeDoc?.ai_course_title || activeDoc?.file_name || 'Vibe Learning'
  const topicLabel = activeDoc?.ai_subject || 'General'
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 820

  return (
    <div style={{ minHeight: '100vh', width: '100vw', background: '#0b1220', color: '#e6edf7', display: 'flex', flexDirection: 'column' }}>
      {/* TOP BAR */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={backToSpace} title="Back to Vibe Learning Space"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: '#1fd37a', display: 'grid', placeItems: 'center', color: '#0b1220', fontWeight: 800, fontSize: 13 }}>VL</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 0.2 }}>Vibe Learning</div>
            <div style={{ fontSize: 10, color: '#94a3b8', letterSpacing: 1.4, textTransform: 'uppercase' }}>{topicLabel}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.6 }}>Pace &amp; Rhythm</span>
          <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            {([{ id: 'flow', label: 'Flow' }, { id: 'sprint', label: 'Sprint (15m)' }, { id: 'deep', label: 'Deep Dive' }] as const).map(p => (
              <button key={p.id} onClick={() => setPace(p.id)}
                style={{ padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer', background: pace === p.id ? '#1fd37a' : 'transparent', color: pace === p.id ? '#0b1220' : '#94a3b8' }}
              >{p.label}</button>
            ))}
          </div>
        </div>
      </header>

      {/* PROGRESS */}
      <div style={{ padding: '14px 20px 6px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12, color: '#94a3b8' }}>
          Topic: <span style={{ color: '#e6edf7', fontWeight: 700 }}>{path?.title || title}</span>
          {' · '}Unit {stepIdx + 1} of {total}
          {' · '}<span style={{ color: '#1fd37a', fontWeight: 700 }}>{pct}% Mastered</span>
        </div>
        <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg,#1fd37a,#14b86a)', transition: 'width 0.3s ease' }} />
        </div>
      </div>

      {/* MAIN */}
      <div style={{ flex: 1, display: 'flex', gap: 20, padding: '16px 20px 28px', maxWidth: 1200, width: '100%', margin: '0 auto', flexWrap: 'wrap' }}>
        {/* LEFT PATHWAY */}
        <aside style={{ width: isMobile ? '100%' : 260, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: isMobile ? '0 0 8px' : '4px 8px 4px 0', borderRight: isMobile ? 'none' : '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 6 }}>Visual Pathway</div>
          <div style={{ display: 'flex', flexDirection: isMobile ? 'row' : 'column', gap: 8, overflowX: isMobile ? 'auto' : 'visible' }}>
            {steps.map((s, i) => {
              const isDone = !!doneMap[i]
              const isActive = i === stepIdx
              return (
                <button key={s.id} onClick={() => { if (i <= stepIdx || isDone) { setStepIdx(i); setSelected(null); setFlowIdx(1) } }} disabled={i > stepIdx && !isDone}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: isMobile ? '8px 10px' : '10px 12px', borderRadius: 12, background: isActive ? 'rgba(31,211,122,0.10)' : 'rgba(255,255,255,0.03)', border: isActive ? '1px solid rgba(31,211,122,0.45)' : '1px solid rgba(255,255,255,0.06)', color: isDone || isActive ? '#e6edf7' : '#64748b', cursor: i <= stepIdx || isDone ? 'pointer' : 'not-allowed', textAlign: 'left', opacity: i > stepIdx && !isDone ? 0.6 : 1, minWidth: isMobile ? 180 : undefined }}
                >
                  <span style={{ width: 24, height: 24, borderRadius: 999, display: 'grid', placeItems: 'center', background: isDone ? '#1fd37a' : isActive ? '#1fd37a' : 'rgba(255,255,255,0.06)', color: isDone || isActive ? '#0b1220' : '#94a3b8', fontWeight: 800, fontSize: 11, flexShrink: 0, boxShadow: isActive ? '0 0 0 4px rgba(31,211,122,0.25)' : 'none' }}>
                    {isDone ? <Check size={13} /> : i > stepIdx ? <Lock size={12} /> : i + 1}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: isActive ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: isMobile ? 140 : 170 }}>{s.title}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>{isDone ? 'Completed' : isActive ? 'Active' : i === stepIdx + 1 ? 'Next/upcoming' : 'Locked'}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </aside>

        {/* CENTER */}
        <main style={{ flex: 1, minWidth: 0, maxWidth: 760, margin: '0 auto' }}>
          {step && (
            <div style={{ borderRadius: 20, background: '#111a2e', border: '1px solid rgba(255,255,255,0.08)', padding: isMobile ? 18 : 26 }}>
              <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.4, marginBottom: 4 }}>Step {stepIdx + 1} of {total} · Interactive Flow Module</div>
              <h1 style={{ fontSize: isMobile ? 20 : 24, fontWeight: 800, margin: '0 0 4px', letterSpacing: '-0.3px' }}>{stepIdx + 1}. {step.title}</h1>
              {step.subtitle && <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 18px' }}>{step.subtitle}</p>}

              {/* FLOW */}
              <div style={{ display: 'flex', alignItems: 'stretch', justifyContent: 'center', gap: isMobile ? 8 : 14, padding: isMobile ? '14px 6px' : '22px 14px', borderRadius: 16, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', marginBottom: 22, overflowX: 'auto' }}>
                {step.flow.map((f, i) => {
                  const active = flowIdx === i
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 6 : 12 }}>
                      <button onClick={() => setFlowIdx(i)} style={{ minWidth: isMobile ? 96 : 150, padding: isMobile ? '10px 8px' : '14px 14px', borderRadius: 14, background: active ? 'rgba(31,211,122,0.14)' : 'rgba(255,255,255,0.04)', border: active ? '1.5px solid #1fd37a' : '1px solid rgba(255,255,255,0.08)', color: '#e6edf7', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, cursor: 'pointer', textAlign: 'center' }}>
                        <span style={{ fontSize: 10, color: '#94a3b8', letterSpacing: 1, textTransform: 'uppercase', fontWeight: 700 }}>{f.tag || `Step ${i + 1}`}</span>
                        <span style={{ fontSize: isMobile ? 12 : 13, fontWeight: 800 }}>{f.label}</span>
                        {f.sub && <span style={{ fontSize: 10.5, color: '#94a3b8', lineHeight: 1.35 }}>{f.sub}</span>}
                      </button>
                      {i < step.flow.length - 1 && <ArrowRight size={16} color="#475569" style={{ flexShrink: 0 }} />}
                    </div>
                  )
                })}
              </div>

              {/* CHECK */}
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 700, marginBottom: 4 }}>Quick Mastery Check</div>
                <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 12 }}>{step.check.question}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {step.check.options.map((opt, i) => {
                    const chosen = selected === i
                    const correct = i === step.check.correctIndex
                    const showCorrect = selected !== null && correct
                    const showWrong = chosen && !correct
                    return (
                      <button key={i} onClick={() => choose(i)} disabled={selected !== null}
                        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 12, background: showCorrect ? 'rgba(31,211,122,0.14)' : showWrong ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.03)', border: showCorrect ? '1.5px solid #1fd37a' : showWrong ? '1.5px solid #ef4444' : '1px solid rgba(255,255,255,0.08)', color: '#e6edf7', textAlign: 'left', cursor: selected !== null ? 'default' : 'pointer', fontSize: 14 }}
                      >
                        <span style={{ width: 26, height: 26, borderRadius: 8, display: 'grid', placeItems: 'center', background: showCorrect ? '#1fd37a' : showWrong ? '#ef4444' : 'rgba(255,255,255,0.08)', color: showCorrect || showWrong ? '#0b1220' : '#94a3b8', fontWeight: 800, fontSize: 12, flexShrink: 0 }}>
                          {showCorrect ? <Check size={14} /> : String.fromCharCode(65 + i)}
                        </span>
                        <span style={{ fontWeight: 600 }}>{opt}</span>
                      </button>
                    )
                  })}
                </div>
                {selected !== null && (
                  <div style={{ marginTop: 12, padding: '12px 14px', borderRadius: 10, background: selected === step.check.correctIndex ? 'rgba(31,211,122,0.10)' : 'rgba(239,68,68,0.10)', color: selected === step.check.correctIndex ? '#1fd37a' : '#fca5a5', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Check size={15} />
                    <span>{selected === step.check.correctIndex ? step.check.feedback : 'Not quite. Try the other option — read the flow again.'}</span>
                  </div>
                )}
              </div>

              {/* ACTIONS */}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 8 }}>
                <button onClick={goPrev} disabled={stepIdx === 0} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', color: stepIdx === 0 ? '#475569' : '#e6edf7', border: '1px solid rgba(255,255,255,0.08)', cursor: stepIdx === 0 ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 700 }}>
                  <ArrowLeft size={15} /> Previous Concept
                </button>
                <button onClick={goNext} disabled={!doneMap[stepIdx]} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 20px', borderRadius: 12, background: doneMap[stepIdx] ? '#1fd37a' : 'rgba(31,211,122,0.25)', color: '#0b1220', border: 'none', cursor: doneMap[stepIdx] ? 'pointer' : 'not-allowed', fontSize: 13, fontWeight: 800 }}>
                  {stepIdx + 1 >= total ? 'Finish pathway' : `Next: ${steps[stepIdx + 1]?.title || 'Next'} `}
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}