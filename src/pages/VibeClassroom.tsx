// @ts-nocheck
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, Lock, LoaderCircle, AlertCircle,
  RotateCcw, Sparkles,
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
    subtitle: 'Step 2 of 4 · Interactive Flow Module',
    flow: DEFAULT_FLOW,
    check: {
      question: 'Quick Mastery Check: What happens immediately after instructions are fetched?',
      options: ['Decode operation', 'Store directly to SSD'],
      correctIndex: 0,
      feedback: 'Correct. The Control Unit decodes the instruction before execution.',
    },
  },
  {
    id: 's2',
    title: 'Memory Hierarchy: RAM vs SSD',
    subtitle: 'Step 3 of 4 · Interactive Flow Module',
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
  {
    id: 's3',
    title: 'Cache & Datapaths',
    subtitle: 'Step 4 of 4 · Interactive Flow Module',
    flow: [
      { tag: 'Step 1', label: 'CACHE', sub: 'Store frequently used data' },
      { tag: 'Step 2', label: 'DATAPATH', sub: 'Moves data between blocks' },
      { tag: 'Step 3', label: 'ALU', sub: 'Computes results' },
    ],
    check: {
      question: 'Quick Mastery Check: What does the ALU compute?',
      options: ['Data movement', 'Arithmetic and logic operations'],
      correctIndex: 1,
      feedback: 'Correct. ALU computes arithmetic and logic.',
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
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeDocId, setActiveDocId] = useState<string | null>(null)
  const [path, setPath] = useState<{ topic: string; title: string; steps: StepNode[] } | null>(null)
  const [pace, setPace] = useState<'flow' | 'sprint' | 'deep'>('flow')
  const [stepIdx, setStepIdx] = useState(0)
  const [flowIdx, setFlowIdx] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const [doneMap, setDoneMap] = useState<Record<number, boolean>>({})

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const res = await api('/api/documents')
      const list = ((res.documents || []) as any[]) as Doc[]
      setDocs(list)
      if (list.length && !activeDocId) {
        const cachedId = (() => { try { return localStorage.getItem('learnova_active_doc') } catch { return null } })()
        const pick = list.find(d => d.id === cachedId) || list[0]
        setActiveDocId(pick.id)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your learning space.')
    } finally { setLoading(false) }
  }, [api, activeDocId])

  useEffect(() => { void load() }, [load])

  const activeDoc = useMemo(() => docs.find(d => d.id === activeDocId) || docs[0] || null, [docs, activeDocId])

  useEffect(() => {
    if (!activeDoc) return
    try { localStorage.setItem('learnova_active_doc', activeDoc.id) } catch { /* */ }

    const cached = loadCache(activeDoc.id)
    if (cached) {
      const norm = normalizePath(cached, activeDoc.ai_course_title || activeDoc.file_name)
      if (norm) { setPath(norm); setStepIdx(0); setSelected(null); setDoneMap({}); return }
    }
    ;(async () => {
      try {
        const saved: any = await api(`/api/ai/saved-lesson?courseId=${encodeURIComponent(activeDoc.id)}`)
        const norm = normalizePath(saved?.lesson, activeDoc.ai_course_title || activeDoc.file_name)
        if (norm) { setPath(norm); try { localStorage.setItem(CACHE_KEY(activeDoc.id), JSON.stringify(norm)) } catch {} ; return }
      } catch { /* generate */ }

      try {
        const gen: any = await api('/api/ai/generate-lesson', {
          method: 'POST',
          body: JSON.stringify({ courseId: activeDoc.id, documentId: activeDoc.id, goal: 'overview' }),
        })
        const norm = normalizePath(gen?.lesson, activeDoc.ai_course_title || activeDoc.file_name) || normalizePath(null, activeDoc.ai_course_title || activeDoc.file_name)
        if (norm) { setPath(norm); try { localStorage.setItem(CACHE_KEY(activeDoc.id), JSON.stringify(norm)) } catch {} }
      } catch {
        const fallback = normalizePath(null, activeDoc.ai_course_title || activeDoc.file_name)
        if (fallback) setPath(fallback)
      }
    })()
  }, [activeDoc, api])

  const steps = path?.steps || []
  const step = steps[stepIdx] || null
  const total = steps.length
  const doneCount = Object.values(doneMap).filter(Boolean).length
  const pct = total ? Math.round((doneCount / total) * 100) : 0

  const choose = (i: number) => {
    if (selected !== null || !step) return
    setSelected(i)
    if (i === step.check.correctIndex) setDoneMap(p => ({ ...p, [stepIdx]: true }))
  }

  const goPrev = () => { if (stepIdx > 0) { setStepIdx(stepIdx - 1); setSelected(null); setFlowIdx(1) } }
  const goNext = () => {
    if (!step || !doneMap[stepIdx]) return
    if (stepIdx + 1 >= total) { navigate('/modules'); return }
    setStepIdx(stepIdx + 1); setSelected(null); setFlowIdx(1)
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#1fd37a', background: '#0b1220' }}>
        <LoaderCircle className="spin" size={32} />
      </div>
    )
  }

  if (error) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#0b1220', color: '#e6edf7' }}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>Could not load Vibe Learning</h2>
          <p style={{ color: '#94a3b8', marginBottom: 20 }}>{error}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button className="btn ghost" onClick={() => void load()}><RotateCcw size={14} /> Retry</button>
            <button className="btn" onClick={() => navigate('/documents')}>Open Documents</button>
          </div>
        </div>
      </div>
    )
  }

  if (!docs.length) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#0b1220', color: '#e6edf7' }}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <Sparkles size={40} color="#1fd37a" style={{ marginBottom: 12 }} />
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>Vibe Learning Space</h2>
          <p style={{ color: '#94a3b8', marginBottom: 20 }}>Upload your first document. Jonathan will turn it into a visual pathway.</p>
          <button className="btn" onClick={() => navigate('/documents')}>Upload a document</button>
        </div>
      </div>
    )
  }

  const title = activeDoc?.ai_course_title || activeDoc?.file_name || 'Vibe Learning'
  const topicLabel = activeDoc?.ai_subject || 'General'

  return (
    <div style={{ minHeight: '100vh', background: '#0b1220', color: '#e6edf7', display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => navigate('/')} title="Back" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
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
              <button key={p.id} onClick={() => setPace(p.id)} style={{ padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer', background: pace === p.id ? '#1fd37a' : 'transparent', color: pace === p.id ? '#0b1220' : '#94a3b8' }}>{p.label}</button>
            ))}
          </div>
        </div>
      </header>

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

      <div style={{ flex: 1, display: 'flex', gap: 20, padding: '16px 20px 28px', maxWidth: 1200, width: '100%', margin: '0 auto', flexWrap: 'wrap' }}>
        <aside style={{ width: 260, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: '4px 8px 4px 0', borderRight: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 6 }}>Visual Pathway</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {steps.map((s, i) => {
              const isDone = !!doneMap[i]
              const isActive = i === stepIdx
              return (
                <button key={s.id} onClick={() => { if (i <= stepIdx || isDone) { setStepIdx(i); setSelected(null); setFlowIdx(1) } }} disabled={i > stepIdx && !isDone}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, background: isActive ? 'rgba(31,211,122,0.10)' : 'rgba(255,255,255,0.03)', border: isActive ? '1px solid rgba(31,211,122,0.45)' : '1px solid rgba(255,255,255,0.06)', color: isDone || isActive ? '#e6edf7' : '#64748b', cursor: i <= stepIdx || isDone ? 'pointer' : 'not-allowed', textAlign: 'left', opacity: i > stepIdx && !isDone ? 0.6 : 1 }}
                >
                  <span style={{ width: 24, height: 24, borderRadius: 999, display: 'grid', placeItems: 'center', background: isDone ? '#1fd37a' : isActive ? '#1fd37a' : 'rgba(255,255,255,0.06)', color: isDone || isActive ? '#0b1220' : '#94a3b8', fontWeight: 800, fontSize: 11, flexShrink: 0, boxShadow: isActive ? '0 0 0 4px rgba(31,211,122,0.25)' : 'none' }}>
                    {isDone ? <Check size={13} /> : i > stepIdx ? <Lock size={12} /> : i + 1}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: isActive ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 170 }}>{s.title}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>{isDone ? 'Completed' : isActive ? 'Active' : i === stepIdx + 1 ? 'Next/upcoming' : 'Locked'}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </aside>

        <main style={{ flex: 1, minWidth: 0, maxWidth: 760, margin: '0 auto' }}>
          {step && (
            <div style={{ borderRadius: 20, background: '#111a2e', border: '1px solid rgba(255,255,255,0.08)', padding: 26 }}>
              <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.4, marginBottom: 4 }}>Step {stepIdx + 1} of {total} · Interactive Flow Module</div>
              <h1 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 4px', letterSpacing: '-0.3px' }}>{stepIdx + 1}. {step.title}</h1>
              {step.subtitle && <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 18px' }}>{step.subtitle}</p>}

              <div style={{ display: 'flex', alignItems: 'stretch', justifyContent: 'center', gap: 14, padding: '22px 14px', borderRadius: 16, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', marginBottom: 22, overflowX: 'auto' }}>
                {step.flow.map((f, i) => {
                  const active = flowIdx === i
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <button onClick={() => setFlowIdx(i)} style={{ minWidth: 150, padding: '14px 14px', borderRadius: 14, background: active ? 'rgba(31,211,122,0.14)' : 'rgba(255,255,255,0.04)', border: active ? '1.5px solid #1fd37a' : '1px solid rgba(255,255,255,0.08)', color: '#e6edf7', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, cursor: 'pointer', textAlign: 'center' }}>
                        <span style={{ fontSize: 10, color: '#94a3b8', letterSpacing: 1, textTransform: 'uppercase', fontWeight: 700 }}>{f.tag || `Step ${i + 1}`}</span>
                        <span style={{ fontSize: 13, fontWeight: 800 }}>{f.label}</span>
                        {f.sub && <span style={{ fontSize: 10.5, color: '#94a3b8', lineHeight: 1.35 }}>{f.sub}</span>}
                      </button>
                      {i < step.flow.length - 1 && <ArrowRight size={16} color="#475569" style={{ flexShrink: 0 }} />}
                    </div>
                  )
                })}
              </div>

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