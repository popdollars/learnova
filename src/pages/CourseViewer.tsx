// @ts-nocheck
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, CheckCircle2, FileText, Sparkles, Lightbulb,
  TrendingUp, RotateCcw, Image as ImageIcon
} from 'lucide-react'
import type { ApiResult, VibeLesson } from '../types'
import {
  loadLanguage,
  saveLanguage,
  loadProgress,
  saveProgress,
} from '../api'

// ============================================================
// VIBE CLASSROOM — production view of a module
// ============================================================

export default function CourseViewer({
  api,
}: {
  api: (p: string, o?: RequestInit) => Promise<ApiResult>
}) {
  const { courseId = '' } = useParams()
  const navigate = useNavigate()

  const [data, setData] = useState<ApiResult | null>(null)
  const [error, setError] = useState('')
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null)
  const [vibeLesson, setVibeLesson] = useState<VibeLesson | null>(null)
  const [loadingVibe, setLoadingVibe] = useState(false)
  const [vibeError, setVibeError] = useState('')
  const [language, setLanguage] = useState<'en' | 'rw' | 'fr'>(() => loadLanguage())
  const [completedCount, setCompletedCount] = useState(0)
  const [imageFailed, setImageFailed] = useState(false)

  // Track time spent inside the classroom
  const startTimeRef = useRef<number>(Date.now())
  useEffect(() => {
    startTimeRef.current = Date.now()
    return () => {
      const minutes = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 60000))
      const stats = loadProgress()
      stats.minutesLearned += minutes
      saveProgress(stats)
    }
  }, [courseId])

  // Load course data
  useEffect(() => {
    let cancelled = false
    setError('')
    api(`/api/student/courses/${encodeURIComponent(courseId)}`)
      .then(result => {
        if (cancelled) return
        setData(result)
        const lessons = result.lessons || []
        setCompletedCount(lessons.filter(l => l.completed).length)
        if (lessons.length > 0) setSelectedLessonId(lessons[0].id)
      })
      .catch(e => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [courseId, api])

  // Load Vibe lesson for the selected lesson
  const loadVibe = useCallback((lessonId: string) => {
    setLoadingVibe(true)
    setVibeError('')
    setVibeLesson(null)
    setImageFailed(false)
    api('/api/ai/generate-lesson', {
      method: 'POST',
      body: JSON.stringify({ lessonId }),
    })
      .then(res => { if (res.lesson) setVibeLesson(res.lesson) })
      .catch(() => setVibeError('Could not generate lesson. Please retry.'))
      .finally(() => setLoadingVibe(false))
  }, [api])

  useEffect(() => {
    if (!selectedLessonId) return
    loadVibe(selectedLessonId)
  }, [selectedLessonId, loadVibe])

  // Language switch
  const switchLanguage = useCallback(async (lang: 'en' | 'rw' | 'fr') => {
    setLanguage(lang)
    saveLanguage(lang)
    if (!vibeLesson) return
    setLoadingVibe(true)
    try {
      const prompt = `Translate this JSON lesson into ${
        lang === 'rw' ? 'Kinyarwanda' : lang === 'fr' ? 'French' : 'English'
      } keeping exact JSON keys:\n${JSON.stringify(vibeLesson)}`
      const res = await api('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: prompt }),
      })
      const cleaned = (res.reply || '').replace(/```json/g, '').replace(/```/g, '').trim()
      setVibeLesson(JSON.parse(cleaned))
    } catch { /* silent */ }
    setLoadingVibe(false)
  }, [vibeLesson, api])

  const markComplete = useCallback(async () => {
    if (!selectedLessonId) return
    try {
      await api(`/api/student/lessons/${encodeURIComponent(selectedLessonId)}/complete`, { method: 'POST' })
      setCompletedCount(c => Math.min((data?.lessons || []).length, c + 1))
      const stats = loadProgress()
      stats.lessonsCompleted += 1
      saveProgress(stats)
    } catch (e) {
      console.error('Could not mark complete', e)
    }
  }, [selectedLessonId, api, data])

  const nextLesson = useCallback(() => {
    const lessons = data?.lessons || []
    const idx = lessons.findIndex(l => l.id === selectedLessonId)
    if (idx + 1 < lessons.length) setSelectedLessonId(lessons[idx + 1].id)
  }, [data, selectedLessonId])

  // Keyboard shortcut: → for Next Lesson
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && !loadingVibe) nextLesson()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nextLesson, loadingVibe])

  // ---------------- Error state ----------------
  if (error) {
    return (
      <div className="page">
        <div className="empty" style={{ padding: 40, textAlign: 'center', border: '2px dashed var(--line)', borderRadius: 24 }}>
          <strong>Could not load module</strong>
          <span>{error}</span>
          <button className="btn" onClick={() => navigate('/modules')}>Back to Modules</button>
        </div>
      </div>
    )
  }

  // ---------------- Loading state ----------------
  if (!data?.course) {
    return (
      <div className="page">
        <div style={{ minHeight: '50vh', display: 'grid', placeItems: 'center', color: 'var(--brand)' }}>
          <div>Loading your classroom…</div>
        </div>
      </div>
    )
  }

  const lessons = data.lessons || []
  const progress = lessons.length ? Math.round((completedCount / lessons.length) * 100) : 0
  const currentIndex = lessons.findIndex(l => l.id === selectedLessonId)
  const isLastLesson = currentIndex >= lessons.length - 1

  return (
    <div
      className="page vibe-classroom"
      style={{ maxWidth: 1400, margin: '0 auto', padding: '20px 40px' }}
    >
      {/* ==================== TOP BAR ==================== */}
      <div
        className="vibe-topbar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 28,
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ minWidth: 260 }}>
          <button
            className="back"
            onClick={() => navigate('/modules')}
            style={{ marginBottom: 10 }}
            aria-label="Back to Modules"
          >
            <ArrowLeft size={16} /> Modules
          </button>
          <h1 style={{ fontSize: 32, fontWeight: 800, margin: 0, letterSpacing: '-1px' }}>
            {data.course.title}
          </h1>
          <p style={{ color: 'var(--muted)', marginTop: 6 }}>
            {data.course.description || 'Vibe Learning Classroom'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ width: 200 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
              <span>Progress</span>
              <strong>{progress}%</strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <div className="lang-switch" role="group" aria-label="Language">
            {(['en', 'rw', 'fr'] as const).map(l => (
              <button
                key={l}
                className={`lang-btn ${language === l ? 'active' : ''}`}
                onClick={() => switchLanguage(l)}
                aria-label={`Switch to ${l === 'en' ? 'English' : l === 'rw' ? 'Kinyarwanda' : 'French'}`}
              >
                {l === 'en' ? 'EN' : l === 'rw' ? 'RW' : 'FR'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ==================== MAIN GRID ==================== */}
      <div
        className="vibe-grid"
        style={{ display: 'grid', gridTemplateColumns: '270px 1fr', gap: 28 }}
      >
        {/* ---------- LEFT: Lesson Index ---------- */}
        <aside className="vibe-sidebar card">
          <div className="vibe-sidebar-title">
            <span>Units</span>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>{lessons.length} total</span>
          </div>
          {lessons.length === 0 && <p style={{ color: 'var(--muted)' }}>No lessons yet.</p>}
          {lessons.map((lesson, idx) => (
            <button
              key={lesson.id}
              className={`lesson-item ${selectedLessonId === lesson.id ? 'active' : ''}`}
              onClick={() => setSelectedLessonId(lesson.id)}
              style={{ animationDelay: `${idx * 40}ms` }}
              aria-label={`Open lesson ${lesson.title}`}
            >
              <span className={`lesson-badge ${lesson.completed ? 'done' : ''}`}>
                {lesson.completed ? '✓' : idx + 1}
              </span>
              <span className="lesson-title">{lesson.title}</span>
            </button>
          ))}
        </aside>

        {/* ---------- CENTER: Vibe Canvas ---------- */}
        <section className="vibe-canvas">
          {loadingVibe ? (
            <div className="vibe-loader card">
              <div className="spinner" />
              <p>Preparing your vibe lesson…</p>
            </div>
          ) : vibeError ? (
            <div className="vibe-empty card">
              <FileText size={40} />
              <p>{vibeError}</p>
              <button
                className="btn"
                onClick={() => selectedLessonId && loadVibe(selectedLessonId)}
              >
                <RotateCcw size={16} /> Retry
              </button>
            </div>
          ) : vibeLesson ? (
            <>
              {/* Core Idea */}
              <div className="vibe-card card core-card">
                <div className="vibe-kicker">
                  <Sparkles size={16} /> The Core Idea
                </div>
                <p className="core-text">{vibeLesson.summary}</p>
              </div>

              {/* Key Points */}
              <div className="vibe-card card">
                <h3 className="vibe-section-title">
                  <Lightbulb size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Key Points
                </h3>
                <div className="key-chips">
                  {vibeLesson.key_points?.map((p, i) => (
                    <span key={i} className="key-chip" style={{ animationDelay: `${i * 60}ms` }}>
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              {/* Analogy + Diagram */}
              <div className="vibe-two-col">
                <div className="vibe-card card analogy-card">
                  <h3 className="vibe-section-title">💡 Real-Life Analogy</h3>
                  <p>{vibeLesson.analogy}</p>
                </div>

                <div className="vibe-card card diagram-card">
                  <h3 className="vibe-section-title">🖼️ Visual Reference</h3>
                  {imageFailed ? (
                    <div
                      style={{
                        display: 'grid',
                        placeItems: 'center',
                        height: 200,
                        border: '1px dashed var(--line)',
                        borderRadius: 12,
                        color: 'var(--muted)',
                      }}
                    >
                      <ImageIcon size={40} />
                      <p style={{ marginTop: 10 }}>Search: <em>{vibeLesson.diagram_prompt}</em></p>
                    </div>
                  ) : (
                    <>
                      <img
                        src={`https://source.unsplash.com/600x400/?${encodeURIComponent(vibeLesson.diagram_prompt)}`}
                        alt={vibeLesson.diagram_prompt}
                        onError={() => setImageFailed(true)}
                      />
                      <p className="diagram-caption">
                        Search: <em>{vibeLesson.diagram_prompt}</em>
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Mind Blow */}
              <div className="vibe-card card mindblow-card">
                <h3 className="vibe-section-title">
                  <TrendingUp size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Mind Blow
                </h3>
                <p>{vibeLesson.mind_blow}</p>
              </div>

              {/* Actions */}
              <div className="vibe-actions">
                <button className="btn vibe-btn" onClick={markComplete}>
                  <CheckCircle2 size={18} /> Mark as Complete
                </button>
                <button
                  className="btn ghost vibe-btn"
                  onClick={nextLesson}
                  disabled={isLastLesson}
                  title={isLastLesson ? 'This is the last lesson' : 'Go to next lesson (→)'}
                >
                  {isLastLesson ? 'All caught up 🎉' : 'Next Lesson →'}
                </button>
              </div>
            </>
          ) : (
            <div className="vibe-empty card">
              <FileText size={40} />
              <p>Select a lesson from the left to start your Vibe Learning journey.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}