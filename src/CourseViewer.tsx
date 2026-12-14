// @ts-nocheck
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, CheckCircle2, Circle, Sparkles, Send, ChevronRight,
  X, BookOpen, Layers, Zap, Play, Check, AlertCircle, RotateCcw,
} from 'lucide-react'
import type { ApiResult, VibeLesson } from '../types'
import { loadLanguage, saveLanguage, loadProgress, saveProgress } from '../api'

/* ---------------------------------------------------------
   VIBE CLASSROOM — minimal, depth-aware, tri-lingual, agentic
--------------------------------------------------------- */

type Depth = 'quick' | 'core' | 'exam'
type Lang = 'EN' | 'RW' | 'FR'

type DepthContent = {
  label: string
  summary: string
  bullets: string[]
}

type ExpandedLesson = {
  depths: Record<Depth, DepthContent>
  diagram: {
    title: string
    hint: string
    steps: { tag: string; title: string; sub: string; desc: string }[]
  }
  quiz: {
    question: string
    options: string[]
    correctIndex: number
    explanation: string
  }
}

const DEPTH_LABEL: Record<Depth, string> = {
  quick: 'Quick Vibe (30s)',
  core: 'Core Concept',
  exam: 'Exam Mastery',
}

/* Fallback expander — if backend only has a VibeLesson we derive the 3 depths */
function expandVibeLesson(base: VibeLesson | null, title: string): ExpandedLesson {
  const summary = base?.summary || 'This lesson is being prepared.'
  const points = base?.key_points || []
  const analogy = base?.analogy || 'Think of it like learning a new shortcut on your laptop.'
  const mind = base?.mind_blow || 'One small insight today saves you hours later.'
  return {
    depths: {
      quick: {
        label: DEPTH_LABEL.quick,
        summary: analogy,
        bullets: points.slice(0, 3),
      },
      core: {
        label: DEPTH_LABEL.core,
        summary,
        bullets: points,
      },
      exam: {
        label: DEPTH_LABEL.exam,
        summary: `${summary} — ${mind}`,
        bullets: points.slice(0, 4),
      },
    },
    diagram: {
      title: 'Interactive Flow',
      hint: 'Tap any step to trace how the idea works.',
      steps: [
        { tag: 'Step 1', title: 'Input', sub: title, desc: 'You give the key idea to the system.' },
        { tag: 'Step 2', title: 'Process', sub: 'Core Logic', desc: summary.slice(0, 140) },
        { tag: 'Step 3', title: 'Output', sub: 'Takeaway', desc: mind },
      ],
    },
    quiz: {
      question: 'Quick pulse check: which statement best reflects the core idea?',
      options: [
        'The core idea is summarized correctly.',
        'This lesson has no takeaway.',
        'Only theory matters, not practice.',
      ],
      correctIndex: 0,
      explanation: 'Correct — the core idea captures the essential foundation.',
    },
  }
}

export default function CourseViewer({
  api,
}: {
  api: (p: string, o?: RequestInit) => Promise<ApiResult>
}) {
  const { courseId = '' } = useParams()
  const navigate = useNavigate()

  /* ---- Server data ---- */
  const [data, setData] = useState<ApiResult | null>(null)
  const [docData, setDocData] = useState<any>(null)
  const [vibe, setVibe] = useState<VibeLesson | null>(null)
  const [loadingVibe, setLoadingVibe] = useState(false)
  const [vibeError, setVibeError] = useState('')
  const [error, setError] = useState('')

  /* ---- UI state ---- */
  const [lang, setLang] = useState<Lang>(() => {
    const saved = loadLanguage()
    return saved === 'rw' ? 'RW' : saved === 'fr' ? 'FR' : 'EN'
  })
  const [depth, setDepth] = useState<Depth>('core')
  const [activeStep, setActiveStep] = useState(0)
  const [selectedQuiz, setSelectedQuiz] = useState<number | null>(null)
  const [chatInput, setChatInput] = useState('')
  const [messages, setMessages] = useState<{ from: 'user' | 'ai'; text: string }[]>([])
  const [mobileNav, setMobileNav] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  /* ---- Time tracking ---- */
  const startRef = useRef<number>(Date.now())
  useEffect(() => {
    startRef.current = Date.now()
    return () => {
      const minutes = Math.max(1, Math.round((Date.now() - startRef.current) / 60000))
      const stats = loadProgress()
      stats.minutesLearned += minutes
      saveProgress(stats)
    }
  }, [courseId])

  /* ---- Load course or document ---- */
  useEffect(() => {
    let cancelled = false
    setError('')
    api(`/api/student/courses/${encodeURIComponent(courseId)}`)
      .then(res => { if (!cancelled) setData(res) })
      .catch(async () => {
        try {
          const doc = await api(`/api/documents/${encodeURIComponent(courseId)}`)
          if (!cancelled) setDocData(doc.document)
        } catch (e: any) {
          if (!cancelled) setError(e.message || 'Could not load this module')
        }
      })
    return () => { cancelled = true }
  }, [courseId, api])

  /* ---- Load Vibe lesson ---- */
  const loadVibe = useCallback(() => {
    setLoadingVibe(true)
    setVibeError('')
    setVibe(null)
    api('/api/ai/generate-lesson', {
      method: 'POST',
      body: JSON.stringify(docData?.id ? { documentId: docData.id } : { courseId }),
    })
      .then(res => { if (res.lesson) setVibe(res.lesson) })
      .catch(() => setVibeError('Could not generate lesson. Please retry.'))
      .finally(() => setLoadingVibe(false))
  }, [api, courseId, docData])

  useEffect(() => {
    if (docData || data?.course) loadVibe()
  }, [docData, data, loadVibe])

  /* ---- Derived title ---- */
  const title = docData?.file_name || data?.course?.title || 'Lesson'
  const expanded = useMemo(() => expandVibeLesson(vibe, title), [vibe, title])

  /* ---- Language switch (backend translate) ---- */
  const switchLang = async (next: Lang) => {
    setLang(next)
    saveLanguage(next === 'RW' ? 'rw' : next === 'FR' ? 'fr' : 'en')
    if (!vibe) return
    setLoadingVibe(true)
    try {
      const langWord = next === 'RW' ? 'Kinyarwanda' : next === 'FR' ? 'French' : 'English'
      const prompt = `Translate this JSON lesson into ${langWord} keeping exact JSON keys:\n${JSON.stringify(vibe)}`
      const res = await api('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message: prompt }) })
      const cleaned = (res.reply || '').replace(/```json/g, '').replace(/```/g, '').trim()
      setVibe(JSON.parse(cleaned))
    } catch { /* silent */ }
    setLoadingVibe(false)
  }

  /* ---- Chat send ---- */
  const send = (quick?: string) => {
    const text = (quick || chatInput).trim()
    if (!text) return
    setMessages(prev => [...prev, { from: 'user', text }])
    setChatInput('')
    api('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        message: text,
        documentId: docData?.id,
      }),
    })
      .then(res => {
        setMessages(prev => [...prev, { from: 'ai', text: res.reply || '...' }])
      })
      .catch(() => {
        setMessages(prev => [...prev, { from: 'ai', text: 'Jonathan is unavailable right now.' }])
      })
  }

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const step = expanded.diagram.steps[activeStep] || expanded.diagram.steps[0]
  const depthData = expanded.depths[depth]

  /* ---- Render ---- */
  if (error) {
    return (
      <div className="page">
        <div style={{ padding: 40, textAlign: 'center', border: '2px dashed var(--line)', borderRadius: 24 }}>
          <strong>Could not load module</strong>
          <p>{error}</p>
          <button className="btn" onClick={() => navigate('/modules')}>Back to Modules</button>
        </div>
      </div>
    )
  }

  if (!data?.course && !docData) {
    return <div className="page" style={{ padding: 40 }}>Loading classroom…</div>
  }

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - 76px)', background: 'var(--background)', color: 'var(--ink)' }}>

      {/* ============ LEFT SIDEBAR (module roadmap) ============ */}
      <aside
        style={{
          width: 240,
          borderRight: '1px solid var(--line)',
          padding: 16,
          overflowY: 'auto',
          display: mobileNav ? 'block' : undefined,
        }}
        className={mobileNav ? '' : 'hidden lg:block'}
      >
        <button className="back" onClick={() => navigate('/modules')} style={{ marginBottom: 12 }}>
          <ArrowLeft size={16} /> Modules
        </button>
        <h4 style={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>
          Roadmap
        </h4>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: 'var(--brand)' }}>
          {title}
        </div>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <li
            style={{
              padding: 10, borderRadius: 10,
              background: 'var(--brand-soft)', border: '1px solid var(--brand)',
              display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600,
            }}
          >
            <Play size={14} /> {depthData.label}
          </li>
          <li style={{ padding: 10, opacity: 0.6, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <Circle size={14} /> Practice quiz
          </li>
          <li style={{ padding: 10, opacity: 0.6, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <Circle size={14} /> Deep dive
          </li>
        </ul>
      </aside>

      {/* ============ CENTER CANVAS ============ */}
      <main style={{ flex: 1, padding: '20px 32px', overflowY: 'auto' }}>
        {/* Top row: badge + language */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: 'var(--brand-soft)', color: 'var(--brand)', fontSize: 12, fontWeight: 700 }}>
            <Sparkles size={14} /> Vibe Summary
          </div>
          <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)' }}>
            {(['EN', 'RW', 'FR'] as Lang[]).map(l => (
              <button
                key={l}
                onClick={() => switchLang(l)}
                style={{
                  padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                  background: lang === l ? 'var(--brand)' : 'transparent',
                  color: lang === l ? 'white' : 'var(--muted)',
                  border: 'none', cursor: 'pointer',
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 12px' }}>{title}</h1>

        {/* Depth selector */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
          {([
            { id: 'quick', icon: Zap, label: 'Quick Vibe' },
            { id: 'core', icon: Layers, label: 'Core' },
            { id: 'exam', icon: BookOpen, label: 'Exam' },
          ] as const).map(t => {
            const Icon = t.icon
            const active = depth === t.id
            return (
              <button
                key={t.id}
                onClick={() => setDepth(t.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 600,
                  background: active ? 'var(--brand)' : 'var(--surface)',
                  color: active ? 'white' : 'var(--muted)',
                  border: '1px solid var(--line)', cursor: 'pointer',
                }}
              >
                <Icon size={14} /> {t.label}
              </button>
            )
          })}
        </div>

        {/* Lesson card */}
        {loadingVibe ? (
          <div className="card" style={{ padding: 32, textAlign: 'center' }}>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <p>Preparing your vibe lesson…</p>
          </div>
        ) : vibeError ? (
          <div className="card" style={{ padding: 32, textAlign: 'center' }}>
            <AlertCircle size={32} style={{ marginBottom: 12, color: 'var(--danger)' }} />
            <p>{vibeError}</p>
            <button className="btn" onClick={loadVibe}><RotateCcw size={14} /> Retry</button>
          </div>
        ) : (
          <>
            <div className="card" style={{ padding: 24, marginBottom: 16 }}>
              <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1.2, color: 'var(--muted)', marginBottom: 8 }}>
                {depthData.label}
              </div>
              <p style={{ fontSize: 16, lineHeight: 1.6, marginBottom: 12 }}>{depthData.summary}</p>
              {depthData.bullets.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  {depthData.bullets.map((b, i) => (
                    <li key={i} style={{ fontSize: 14, marginBottom: 6 }}>{b}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Interactive diagram */}
            <div className="card" style={{ padding: 24, marginBottom: 16 }}>
              <h3 style={{ fontSize: 14, marginBottom: 4 }}>{expanded.diagram.title}</h3>
              <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14 }}>{expanded.diagram.hint}</p>

              <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
                {expanded.diagram.steps.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveStep(i)}
                    style={{
                      padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700,
                      background: activeStep === i ? 'var(--brand)' : 'var(--surface)',
                      color: activeStep === i ? 'white' : 'var(--muted)',
                      border: '1px solid var(--line)', cursor: 'pointer',
                    }}
                  >
                    {s.tag}
                  </button>
                ))}
              </div>

              <div style={{ padding: 16, borderRadius: 12, background: 'var(--brand-soft)' }}>
                <div style={{ fontSize: 11, color: 'var(--brand)', fontWeight: 800, marginBottom: 4 }}>
                  {step.tag}
                </div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>{step.title}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>{step.sub}</div>
                <p style={{ fontSize: 13, margin: 0 }}>{step.desc}</p>
              </div>
            </div>

            {/* Quiz */}
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ fontSize: 14, marginBottom: 10 }}>Quick Vibe Pulse Check</h3>
              <p style={{ fontSize: 14, marginBottom: 12 }}>{expanded.quiz.question}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {expanded.quiz.options.map((opt, i) => {
                  const isSelected = selectedQuiz === i
                  const isCorrect = i === expanded.quiz.correctIndex && selectedQuiz !== null
                  return (
                    <button
                      key={i}
                      onClick={() => setSelectedQuiz(i)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '10px 12px', borderRadius: 10, textAlign: 'left',
                        background: isSelected ? (isCorrect ? '#e8f8f1' : '#fff0f0') : 'var(--surface)',
                        color: isSelected ? (isCorrect ? '#147e5e' : '#c43e48') : 'var(--ink)',
                        border: '1px solid var(--line)', cursor: 'pointer', fontSize: 13,
                      }}
                    >
                      {isSelected && isCorrect && <Check size={14} />}
                      {isSelected && !isCorrect && <X size={14} />}
                      {!isSelected && <Circle size={14} />}
                      {opt}
                    </button>
                  )
                })}
              </div>
              {selectedQuiz !== null && (
                <div style={{ marginTop: 14, fontSize: 13, color: selectedQuiz === expanded.quiz.correctIndex ? '#147e5e' : '#c43e48' }}>
                  {expanded.quiz.explanation}
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* ============ RIGHT AI TUTOR PANEL ============ */}
      <aside style={{ width: 320, borderLeft: '1px solid var(--line)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: 16, borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <Sparkles size={18} color="var(--brand)" />
          <strong style={{ fontSize: 14 }}>Jonathan AI</strong>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'var(--brand-soft)', color: 'var(--ink)', fontSize: 13 }}>
            Hi! Tap any step in the diagram or ask me anything.
          </div>
          {messages.map((m, i) => (
            <div
              key={i}
              style={{
                padding: '10px 12px', borderRadius: 12,
                background: m.from === 'user' ? 'var(--brand)' : 'var(--surface)',
                color: m.from === 'user' ? 'white' : 'var(--ink)',
                alignSelf: m.from === 'user' ? 'flex-end' : 'flex-start',
                fontSize: 13, maxWidth: '90%',
              }}
            >
              {m.text}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {/* Quick chips */}
        <div style={{ padding: '8px 16px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['Explain like I am 12', 'Real-life example', 'Why #N/A?'].map((chip, i) => (
            <button
              key={i}
              onClick={() => send(chip)}
              style={{
                fontSize: 11, padding: '6px 10px', borderRadius: 999,
                background: 'var(--brand-soft)', color: 'var(--brand)', fontWeight: 700,
                border: 'none', cursor: 'pointer',
              }}
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={e => { e.preventDefault(); send() }}
          style={{ padding: 12, borderTop: '1px solid var(--line)', display: 'flex', gap: 8 }}
        >
          <input
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            placeholder="Ask Jonathan..."
            style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)', fontSize: 13 }}
          />
          <button
            type="submit"
            style={{
              width: 40, height: 40, borderRadius: 10,
              background: 'var(--brand)', color: 'white', border: 'none',
              cursor: 'pointer', display: 'grid', placeItems: 'center',
            }}
          >
            <Send size={16} />
          </button>
        </form>
      </aside>
    </div>
  )
}