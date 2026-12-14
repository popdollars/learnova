// @ts-nocheck
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, Lock, LoaderCircle, AlertCircle,
  RotateCcw, Sparkles, Send, Globe, BookOpen, Target, Zap, Clock,
  GraduationCap, ChevronRight, MessageCircle, X,
} from 'lucide-react'
import type { ApiResult } from '../types'

/* ============================================================
   VIBE LEARNING — live AI pathway, tri-lingual, mobile-ready
   ============================================================ */

type Doc = {
  id: string
  file_name: string
  ai_course_title?: string
  ai_subject?: string
  ai_summary?: string
  processing_status?: string
}

type FlowNode = { tag: string; label: string; sub?: string }
type CheckQ = { question: string; options: string[]; correctIndex: number; feedback: string }
type StepNode = {
  id: string
  title: string
  subtitle?: string
  details?: string[]
  flow: FlowNode[]
  check: CheckQ
}
type Pathway = { topic: string; title: string; steps: StepNode[] }

type Lang = 'EN' | 'RW' | 'FR'

const LANG_LABEL: Record<Lang, string> = {
  EN: 'English',
  RW: 'Kinyarwanda',
  FR: 'Français',
}

const UI: Record<Lang, Record<string, string>> = {
  EN: {
    spaceKicker: 'Vibe Learning Space',
    greeting: "Hi, I'm Jonathan. What do you want to study today?",
    subGreeting: 'Tell me a topic, a course, or a goal — I will build your visual pathway.',
    placeholder: 'Tell me a topic, a course, or a goal…',
    noDocs: 'You have no documents yet.',
    uploadFirst: 'Upload your first document',
    tryThese: 'Try one of your courses:',
    startVibe: 'Start Vibe Learning',
    notFound: 'I do not have anything on that yet — try one of your courses:',
    generateFree: 'Generate pathway for',
    back: 'Back',
    pace: 'Pace',
    paceFlow: 'Flow',
    paceSprint: 'Sprint',
    paceDeep: 'Deep Dive',
    topic: 'Topic',
    unit: 'Unit',
    mastered: 'Mastered',
    visualPathway: 'Visual Pathway',
    completed: 'Completed',
    active: 'Active',
    next: 'Next',
    locked: 'Locked',
    masteryCheck: 'Quick Mastery Check',
    prev: 'Previous Concept',
    nextStep: 'Next',
    finish: 'Finish pathway',
    building: 'Building your pathway…',
    analysing: 'Jonathan is analysing',
    designing: 'and designing your steps…',
    failed: 'Pathway could not be generated',
    tryAgain: 'Try again',
    stepLabel: 'Step',
    of: 'of',
    interactiveFlow: 'Interactive Flow Module',
    correct: 'Correct.',
    askAI: 'Ask Jonathan',
    askPlaceholder: 'Ask anything about this topic…',
    wrongHelp: 'Not quite — here is the correct explanation:',
    freeToGo: 'You can still continue freely.',
    deepDetails: 'Full explanation',
  },
  RW: {
    spaceKicker: 'Ahantu ho Kwiga Vibe',
    greeting: 'Muraho, ni Jonathan. Ni iki ushaka kwiga uyu munsi?',
    subGreeting: 'Mbwira ikiganiro, isomo, cyangwa intego — nzakubakira inzira yoroshye.',
    placeholder: 'Mbwira ikiganiro, isomo, cyangwa intego…',
    noDocs: 'Nta nyandiko ufite.',
    uploadFirst: 'Ohereza inyandiko yawe ya mbere',
    tryThese: 'Gerageza amasomo yawe:',
    startVibe: 'Tangira Vibe Learning',
    notFound: 'Ntabwo mfite ibyo kuri ibyo — gerageza amasomo yawe:',
    generateFree: 'Kora inzira kuri',
    back: 'Subira inyuma',
    pace: 'Ijwi',
    paceFlow: 'Gutembera',
    paceSprint: 'Vuba',
    paceDeep: 'Byimbitse',
    topic: 'Ikiganiro',
    unit: 'Igice',
    mastered: 'Byatsindiwe',
    visualPathway: 'Inzira Yerekanwa',
    completed: 'Byarangiye',
    active: 'Bikora',
    next: 'Bikurikira',
    locked: 'Bifunze',
    masteryCheck: 'Ikizamini Gito',
    prev: 'Igitekerezo Gishize',
    nextStep: 'Bikurikira',
    finish: 'Rangiza inzira',
    building: 'Turakora inzira yawe…',
    analysing: 'Jonathan arasuzuma',
    designing: 'kandi agenda gushushanya intambwe…',
    failed: 'Inzira ntiyashobotse',
    tryAgain: 'Gerageza ukundi',
    stepLabel: 'Intambwe',
    of: 'kuri',
    interactiveFlow: 'Uburyo Bwuzuye',
    correct: 'Byiza.',
    askAI: 'Baza Jonathan',
    askPlaceholder: 'Baza ikintu cyose kuri iki kiganiro…',
    wrongHelp: 'Si byo — dore igisobanuro nyacyo:',
    freeToGo: 'Ushobora gukomeza nta kibazo.',
    deepDetails: 'Ibisobanuro byuzuye',
  },
  FR: {
    spaceKicker: 'Espace Vibe Learning',
    greeting: "Salut, je suis Jonathan. Qu'est-ce que tu veux étudier aujourd'hui ?",
    subGreeting: 'Dis-moi un sujet, un cours ou un objectif — je construis ton parcours visuel.',
    placeholder: 'Dis-moi un sujet, un cours ou un objectif…',
    noDocs: "Tu n'as pas encore de documents.",
    uploadFirst: 'Téléverse ton premier document',
    tryThese: 'Essaie un de tes cours :',
    startVibe: 'Commencer Vibe Learning',
    notFound: "Je n'ai rien là-dessus — essaie un de tes cours :",
    generateFree: 'Générer le parcours pour',
    back: 'Retour',
    pace: 'Rythme',
    paceFlow: 'Flow',
    paceSprint: 'Rapide',
    paceDeep: 'Approfondi',
    topic: 'Sujet',
    unit: 'Unité',
    mastered: 'Maîtrisé',
    visualPathway: 'Parcours Visuel',
    completed: 'Terminé',
    active: 'Actif',
    next: 'Suivant',
    locked: 'Verrouillé',
    masteryCheck: 'Vérification rapide',
    prev: 'Concept précédent',
    nextStep: 'Suivant',
    finish: 'Terminer le parcours',
    building: 'Construction de ton parcours…',
    analysing: 'Jonathan analyse',
    designing: 'et prépare tes étapes…',
    failed: 'Le parcours n\u2019a pas pu être généré',
    tryAgain: 'Réessayer',
    stepLabel: 'Étape',
    of: 'sur',
    interactiveFlow: 'Module interactif',
    correct: 'Correct.',
    askAI: 'Demander à Jonathan',
    askPlaceholder: 'Pose une question sur ce sujet…',
    wrongHelp: "Pas tout à fait — voici l'explication correcte :",
    freeToGo: 'Tu peux continuer librement.',
    deepDetails: 'Explication complète',
  },
}

const CACHE_KEY = (id: string, lang: Lang) => `learnova_vibe_path_${lang}_${id}`

function normalizePath(raw: any, fallbackTitle: string): Pathway | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.steps) || raw.steps.length === 0) {
    return null
  }
  const steps: StepNode[] = raw.steps.map((s: any, i: number) => ({
    id: String(s.id || `step-${i}`),
    title: String(s.title || `Step ${i + 1}`),
    subtitle: String(s.subtitle || ''),
    details: Array.isArray(s.details) ? s.details.map(String) : [],
    flow:
      Array.isArray(s.flow) && s.flow.length > 0
        ? s.flow.map((f: any, j: number) => ({
            tag: String(f.tag || `Step ${j + 1}`),
            label: String(f.label || 'STEP'),
            sub: String(f.sub || ''),
          }))
        : [
            { tag: 'Step 1', label: 'INPUT' },
            { tag: 'Step 2', label: 'PROCESS' },
            { tag: 'Step 3', label: 'OUTPUT' },
          ],
    check: {
      question: String(s.check?.question || 'Quick check'),
      options:
        Array.isArray(s.check?.options) && s.check.options.length >= 2
          ? s.check.options.map(String)
          : ['Yes', 'No'],
      correctIndex: Number.isFinite(s.check?.correctIndex)
        ? s.check.correctIndex
        : 0,
      feedback: String(s.check?.feedback || 'Correct.'),
    },
  }))
  return {
    topic: String(raw.topic || fallbackTitle),
    title: String(raw.title || fallbackTitle),
    steps,
  }
}

function loadCache(id: string, lang: Lang): Pathway | null {
  try {
    const r = localStorage.getItem(CACHE_KEY(id, lang))
    return r ? (JSON.parse(r) as Pathway) : null
  } catch {
    return null
  }
}
function saveCache(id: string, lang: Lang, data: Pathway) {
  try {
    localStorage.setItem(CACHE_KEY(id, lang), JSON.stringify(data))
  } catch {
    /* ignore */
  }
}

function detectTopicSwitch(raw: string): string | null {
  const txt = raw.trim()
  const m = txt.match(/^SWITCH_TOPIC:\s*(.+)$/i)
  if (m) return m[1].trim()
  const pat = /(?:switch|change|go)\s+(?:topic|course|subject|problem)?\s*(?:to)?\s*[:,-]?\s*(.+)/i
  const m2 = txt.match(pat)
  if (m2 && m2[1] && m2[1].length >= 2) return m2[1].trim()
  const rw = /hindura\s+(?:ikiganiro|isomo|sujet)?\s*[:,-]?\s*(.+)/i
  const m3 = txt.match(rw)
  if (m3 && m3[1] && m3[1].length >= 2) return m3[1].trim()
  return null
}

export default function MyClass({
  api,
}: {
  api: (p: string, o?: RequestInit) => Promise<ApiResult>
}) {
  const navigate = useNavigate()
  const [docs, setDocs] = useState<Doc[]>([])
  const [loadingDocs, setLoadingDocs] = useState(true)
  const [error, setError] = useState('')

  const [lang, setLang] = useState<Lang>(() => {
    try {
      const v = localStorage.getItem('learnova_vibe_lang')
      if (v === 'EN' || v === 'RW' || v === 'FR') return v
    } catch {}
    return 'EN'
  })

  const [phase, setPhase] = useState<'idle' | 'pathway'>('idle')
  const [goal, setGoal] = useState('')
  const [activeDocId, setActiveDocId] = useState<string | null>(null)
  const [activeGoal, setActiveGoal] = useState('')

  const [path, setPath] = useState<Pathway | null>(null)
  const [pace, setPace] = useState<'flow' | 'sprint' | 'deep'>('flow')
  const [stepIdx, setStepIdx] = useState(0)
  const [flowIdx, setFlowIdx] = useState(1)
  const [selected, setSelected] = useState<number | null>(null)
  const [doneMap, setDoneMap] = useState<Record<number, boolean>>({})
  const [genError, setGenError] = useState('')
  const [generating, setGenerating] = useState(false)
  const isGeneratingRef = useRef(false)

  const [chatOpen, setChatOpen] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>([])

  useEffect(() => {
    try {
      localStorage.setItem('learnova_vibe_lang', lang)
    } catch {}
  }, [lang])

  const loadDocs = useCallback(async () => {
    setLoadingDocs(true)
    setError('')
    try {
      const res = await api('/api/documents')
      const list = ((res.documents || []) as any[]).filter(
        (d: any) => d.processing_status === 'completed',
      ) as Doc[]
      setDocs(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your learning space.')
    } finally {
      setLoadingDocs(false)
    }
  }, [api])

  useEffect(() => {
    void loadDocs()
  }, [loadDocs])

  const chips = useMemo(() => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const d of docs) {
      const s = (d.ai_subject || '').trim()
      if (s && !seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase())
        out.push(s)
      }
      if (out.length >= 4) break
    }
    if (out.length === 0) {
      return ['Microsoft Excel', 'ODK Mobile Data', 'File Management', 'ICT Skills']
    }
    return out
  }, [docs])

  const matches = useMemo(() => {
    const q = goal.trim().toLowerCase()
    if (!q) return []
    return docs.filter(
      (d) =>
        (d.ai_course_title || '').toLowerCase().includes(q) ||
        (d.ai_subject || '').toLowerCase().includes(q) ||
        (d.file_name || '').toLowerCase().includes(q) ||
        (d.ai_summary || '').toLowerCase().includes(q),
    )
  }, [docs, goal])

  const generatePathway = useCallback(
    async (d: Doc | null, targetLang: Lang, freeGoal?: string) => {
      if (isGeneratingRef.current) return
      isGeneratingRef.current = true
      setGenerating(true)
      setGenError('')

      try {
        const resp: any = await api('/api/ai/generate-pathway', {
          method: 'POST',
          body: JSON.stringify({
            documentId: d?.id,
            courseId: d?.id,
            language: targetLang,
            goal: freeGoal || undefined,
            topic: freeGoal || undefined,
          }),
        })

        const raw = resp?.lesson ?? resp?.pathway ?? resp
        const norm = normalizePath(raw, freeGoal || d?.ai_course_title || d?.file_name || 'Vibe Learning')
        if (!norm) throw new Error('The AI returned an empty pathway.')
        setPath(norm)
        const cacheId = d?.id || `topic_${(freeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
        saveCache(cacheId, targetLang, norm)
      } catch (e: any) {
        setGenError(e?.message || 'Could not generate your pathway.')
      } finally {
        setGenerating(false)
        isGeneratingRef.current = false
      }
    },
    [api],
  )

  const openDoc = useCallback(
    async (d: Doc) => {
      setActiveDocId(d.id)
      setActiveGoal('')
      setGoal('')
      setSelected(null)
      setStepIdx(0)
      setFlowIdx(1)
      setDoneMap({})
      setPath(null)
      setGenError('')
      setMessages([])
      setPhase('pathway')

      const cached = loadCache(d.id, lang)
      if (cached) {
        setPath(cached)
        return
      }
      await generatePathway(d, lang)
    },
    [lang, generatePathway],
  )

  const openFreeTopic = useCallback(
    async (topic: string) => {
      const clean = topic.trim()
      if (!clean) return
      setActiveDocId(null)
      setActiveGoal(clean)
      setSelected(null)
      setStepIdx(0)
      setFlowIdx(1)
      setDoneMap({})
      setPath(null)
      setGenError('')
      setMessages([])
      setPhase('pathway')

      const cacheId = `topic_${clean.toLowerCase().replace(/\s+/g, '_')}`
      const cached = loadCache(cacheId, lang)
      if (cached) {
        setPath(cached)
        return
      }
      await generatePathway(null, lang, clean)
    },
    [lang, generatePathway],
  )

  const switchLang = useCallback(
    async (next: Lang) => {
      setLang(next)
      if (phase !== 'pathway') return

      if (activeDocId) {
        const doc = docs.find((d) => d.id === activeDocId)
        if (!doc) return

        const cached = loadCache(doc.id, next)
        if (cached) {
          setPath(cached)
          return
        }
        if (path && next !== 'EN') {
          try {
            setGenerating(true)
            const res: any = await api('/api/ai/chat', {
              method: 'POST',
              body: JSON.stringify({
                message: `Translate this JSON pathway to ${LANG_LABEL[next]} keeping the exact JSON keys and shape. Return STRICT JSON only, no markdown.\n${JSON.stringify(path)}`,
              }),
            })
            const cleaned = (res.reply || '')
              .replace(/```json/g, '')
              .replace(/```/g, '')
              .trim()
            const parsed = JSON.parse(cleaned)
            const norm = normalizePath(parsed, doc.ai_course_title || doc.file_name)
            if (norm) {
              setPath(norm)
              saveCache(doc.id, next, norm)
            }
          } catch {
            await generatePathway(doc, next)
          } finally {
            setGenerating(false)
          }
          return
        }
        await generatePathway(doc, next)
        return
      }

      if (activeGoal) {
        const cacheId = `topic_${activeGoal.toLowerCase().replace(/\s+/g, '_')}`
        const cached = loadCache(cacheId, next)
        if (cached) {
          setPath(cached)
          return
        }
        await generatePathway(null, next, activeGoal)
      }
    },
    [phase, activeDocId, activeGoal, docs, path, api, generatePathway],
  )

  const retryPathway = () => {
    if (activeDocId) {
      const d = docs.find((x) => x.id === activeDocId)
      if (d) void generatePathway(d, lang)
    } else if (activeGoal) {
      void generatePathway(null, lang, activeGoal)
    }
  }

  const backToSpace = () => {
    setPhase('idle')
    setPath(null)
    setActiveDocId(null)
    setActiveGoal('')
    setGenError('')
    setMessages([])
  }

  const steps = path?.steps || []
  const step = steps[stepIdx] || null
  const total = steps.length
  const doneCount = Object.values(doneMap).filter(Boolean).length
  const pct = total ? Math.round((doneCount / total) * 100) : 0
  const activeDoc = docs.find((d) => d.id === activeDocId)

  const choose = (i: number) => {
    if (!step) return
    setSelected(i)
    if (i === step.check.correctIndex) {
      setDoneMap((p) => ({ ...p, [stepIdx]: true }))
    }
  }

  const goPrev = () => {
    if (stepIdx > 0) {
      setStepIdx(stepIdx - 1)
      setSelected(null)
      setFlowIdx(1)
    }
  }

  const goNext = () => {
    if (!step) return
    if (stepIdx + 1 >= total) {
      backToSpace()
      return
    }
    setStepIdx(stepIdx + 1)
    setSelected(null)
    setFlowIdx(1)
  }

  const sendChat = async () => {
    const q = chatInput.trim()
    if (!q || chatBusy || !step) return

    const localSwitch = detectTopicSwitch(q)
    if (localSwitch && localSwitch !== q) {
      setChatInput('')
      setChatOpen(false)
      await openFreeTopic(localSwitch)
      return
    }

    setChatInput('')
    setMessages((m) => [...m, { role: 'user', text: q }])
    setChatBusy(true)

    try {
      const sessionContext = {
        topicTitle: path?.title || activeGoal || activeDoc?.ai_course_title || '',
        stepTitle: step.title,
        stepSubtitle: step.subtitle || '',
        stepDetails: step.details || step.flow.map((f) => f.sub).filter(Boolean),
        flow: step.flow,
        check: step.check,
        lang,
      }

      const res: any = await api('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: q,
          documentId: activeDocId || undefined,
          sessionContext,
        }),
      })

      const reply = res?.reply || 'Jonathan could not answer right now.'

      const aiSwitch = detectTopicSwitch(reply)
      if (aiSwitch && aiSwitch !== reply) {
        setChatOpen(false)
        await openFreeTopic(aiSwitch)
        return
      }
      if (/^SWITCH_TOPIC:/i.test(reply.trim())) {
        const t = reply.trim().replace(/^SWITCH_TOPIC:\s*/i, '')
        setChatOpen(false)
        if (t) await openFreeTopic(t)
        return
      }

      setMessages((m) => [...m, { role: 'ai', text: reply }])
    } catch (e: any) {
      setMessages((m) => [...m, { role: 'ai', text: e?.message || 'Chat failed.' }])
    } finally {
      setChatBusy(false)
    }
  }

  const t = UI[lang]

  if (loadingDocs) {
    return (
      <div
        style={{
          minHeight: '100vh',
          width: '100%',
          display: 'grid',
          placeItems: 'center',
          color: '#1fd37a',
          background: '#0b1220',
        }}
      >
        <LoaderCircle className="spin" size={32} />
      </div>
    )
  }

  if (error) {
    return (
      <div
        style={{
          minHeight: '100vh',
          width: '100%',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: '#0b1220',
          color: '#e6edf7',
        }}
      >
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>Could not load Vibe Learning</h2>
          <p style={{ color: '#94a3b8', marginBottom: 20 }}>{error}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn ghost" onClick={() => void loadDocs()}>
              <RotateCcw size={14} /> Retry
            </button>
            <button className="btn" onClick={() => navigate('/documents')}>
              Open Documents
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (phase === 'idle') {
    return (
      <div
        style={{
          minHeight: '100vh',
          width: '100%',
          background: '#0b1220',
          color: '#e6edf7',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div style={{ width: '100%', maxWidth: 720, marginTop: '-6vh' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                marginBottom: 10,
                gap: 4,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: 4,
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <Globe size={14} color="#94a3b8" />
                {(['EN', 'RW', 'FR'] as Lang[]).map((l) => (
                  <button
                    key={l}
                    onClick={() => setLang(l)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontWeight: 800,
                      background: lang === l ? '#1fd37a' : 'transparent',
                      color: lang === l ? '#0b1220' : '#94a3b8',
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 11,
                letterSpacing: 1.4,
                textTransform: 'uppercase',
                color: '#1fd37a',
                fontWeight: 800,
                marginBottom: 14,
              }}
            >
              <Sparkles size={14} /> {t.spaceKicker}
            </div>

            <h1
              style={{
                fontSize: 'clamp(24px, 3.2vw, 34px)',
                fontWeight: 800,
                letterSpacing: '-0.6px',
                margin: '0 0 8px',
                color: '#e6edf7',
                lineHeight: 1.2,
              }}
            >
              {t.greeting}
            </h1>
            <p style={{ color: '#94a3b8', fontSize: 14, margin: '0 0 26px' }}>
              {t.subGreeting}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                const q = goal.trim()
                if (!q) return
                if (matches.length) {
                  void openDoc(matches[0])
                  return
                }
                void openFreeTopic(q)
              }}
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'center',
                padding: '10px 10px 10px 18px',
                borderRadius: 16,
                background: '#111a2e',
                border: '1px solid rgba(255,255,255,0.08)',
                marginBottom: 16,
              }}
            >
              <input
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder={t.placeholder}
                autoFocus
                style={{
                  flex: 1,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: '#e6edf7',
                  fontSize: 15,
                  padding: '6px 0',
                }}
              />
              <button
                type="submit"
                disabled={!goal.trim()}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: goal.trim() ? '#1fd37a' : 'rgba(31,211,122,0.3)',
                  color: '#0b1220',
                  border: 'none',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: goal.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                <Send size={16} />
              </button>
            </form>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 26,
              }}
            >
              {chips.map((c) => (
                <button
                  key={c}
                  onClick={() => setGoal(c)}
                  style={{
                    padding: '9px 14px',
                    borderRadius: 999,
                    fontSize: 13,
                    fontWeight: 700,
                    background: 'rgba(255,255,255,0.04)',
                    color: '#cbd5e1',
                    border: '1px solid rgba(255,255,255,0.08)',
                    cursor: 'pointer',
                  }}
                >
                  {c}
                </button>
              ))}
            </div>

            {goal.trim() && matches.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  marginBottom: 26,
                }}
              >
                {matches.slice(0, 4).map((m) => (
                  <button
                    key={m.id}
                    onClick={() => void openDoc(m)}
                    style={{
                      textAlign: 'left',
                      padding: '16px 18px',
                      borderRadius: 16,
                      background: 'rgba(31,211,122,0.06)',
                      border: '1px solid rgba(31,211,122,0.35)',
                      color: '#e6edf7',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 15,
                          fontWeight: 800,
                          marginBottom: 4,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {m.ai_course_title || m.file_name}
                      </div>
                      <div style={{ fontSize: 12, color: '#94a3b8' }}>
                        {m.ai_subject || 'General'}
                        {m.ai_summary ? ' · ' + m.ai_summary.slice(0, 80) : ''}
                      </div>
                    </div>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        color: '#1fd37a',
                        fontSize: 13,
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t.startVibe} <ArrowRight size={15} />
                    </span>
                  </button>
                ))}
              </div>
            )}

            {goal.trim() && matches.length === 0 && (
              <div style={{ marginBottom: 26 }}>
                <div
                  style={{
                    fontSize: 13,
                    color: '#94a3b8',
                    marginBottom: 12,
                  }}
                >
                  {t.notFound}
                </div>
                <button
                  onClick={() => void openFreeTopic(goal)}
                  style={{
                    padding: '12px 18px',
                    borderRadius: 12,
                    background: '#1fd37a',
                    color: '#0b1220',
                    border: 'none',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  {t.generateFree}: "{goal.trim()}" <ArrowRight size={15} />
                </button>
                {docs.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                    {docs.slice(0, 6).map((d) => (
                      <button
                        key={d.id}
                        onClick={() => void openDoc(d)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 10,
                          fontSize: 12,
                          fontWeight: 700,
                          background: 'rgba(255,255,255,0.04)',
                          color: '#cbd5e1',
                          border: '1px solid rgba(255,255,255,0.08)',
                          cursor: 'pointer',
                        }}
                      >
                        {d.ai_course_title || d.file_name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {docs.length === 0 && (
              <div
                style={{
                  padding: 18,
                  borderRadius: 14,
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.06)',
                  fontSize: 13,
                  color: '#94a3b8',
                }}
              >
                {t.noDocs}{' '}
                <button
                  onClick={() => navigate('/documents')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#1fd37a',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {t.uploadFirst}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const title = activeDoc?.ai_course_title || activeDoc?.file_name || activeGoal || 'Vibe Learning'
  const topicLabel = activeDoc?.ai_subject || activeGoal || 'General'
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 820

  if (!path && generating) {
    return (
      <div
        style={{
          minHeight: '100vh',
          width: '100%',
          background: '#0b1220',
          color: '#e6edf7',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 20px',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
            gap: 12,
          }}
        >
          <button
            onClick={backToSpace}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 12px',
              borderRadius: 10,
              background: 'rgba(255,255,255,0.04)',
              color: '#cbd5e1',
              border: '1px solid rgba(255,255,255,0.08)',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <ArrowLeft size={16} /> {t.back}
          </button>
          <div style={{ fontSize: 13, fontWeight: 800 }}>{t.building}</div>
        </header>
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 20 }}>
          <div style={{ textAlign: 'center', maxWidth: 460 }}>
            <LoaderCircle size={48} className="spin" color="#1fd37a" />
            <div style={{ fontSize: 14, color: '#94a3b8', marginTop: 16, lineHeight: 1.5 }}>
              {t.analysing} "{title}"<br />
              {t.designing}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!path && genError) {
    return (
      <div
        style={{
          minHeight: '100vh',
          width: '100%',
          background: '#0b1220',
          color: '#e6edf7',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
        }}
      >
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>{t.failed}</h2>
          <p style={{ color: '#94a3b8', marginBottom: 20 }}>{genError}</p>
          <div
            style={{
              display: 'flex',
              gap: 10,
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            <button className="btn ghost" onClick={backToSpace}>
              <ArrowLeft size={14} /> {t.back}
            </button>
            <button className="btn" onClick={retryPathway}>
              <RotateCcw size={14} /> {t.tryAgain}
            </button>
          </div>
        </div>
      </div>
    )
  }

  const isWrongSelection = selected !== null && step && selected !== step.check.correctIndex
  const isRightSelection = selected !== null && step && selected === step.check.correctIndex

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        background: '#0b1220',
        color: '#e6edf7',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            onClick={backToSpace}
            title={t.back}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 12px',
              borderRadius: 10,
              background: 'rgba(255,255,255,0.04)',
              color: '#cbd5e1',
              border: '1px solid rgba(255,255,255,0.08)',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <ArrowLeft size={16} /> {t.back}
          </button>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 9,
              background: '#1fd37a',
              display: 'grid',
              placeItems: 'center',
              color: '#0b1220',
              fontWeight: 800,
              fontSize: 13,
            }}
          >
            VL
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 0.2 }}>
              Vibe Learning
            </div>
            <div
              style={{
                fontSize: 10,
                color: '#94a3b8',
                letterSpacing: 1.4,
                textTransform: 'uppercase',
              }}
            >
              {topicLabel}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: 4,
              borderRadius: 10,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <Globe size={14} color="#94a3b8" />
            {(['EN', 'RW', 'FR'] as Lang[]).map((l) => (
              <button
                key={l}
                onClick={() => switchLang(l)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 800,
                  background: lang === l ? '#1fd37a' : 'transparent',
                  color: lang === l ? '#0b1220' : '#94a3b8',
                }}
              >
                {l}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.6 }}>
              {t.pace}
            </span>
            <div
              style={{
                display: 'flex',
                gap: 4,
                padding: 4,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              {(
                [
                  { id: 'flow', label: t.paceFlow },
                  { id: 'sprint', label: t.paceSprint },
                  { id: 'deep', label: t.paceDeep },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPace(p.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    background: pace === p.id ? '#1fd37a' : 'transparent',
                    color: pace === p.id ? '#0b1220' : '#94a3b8',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div style={{ padding: '14px 20px 6px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12, color: '#94a3b8' }}>
          {t.topic}:{' '}
          <span style={{ color: '#e6edf7', fontWeight: 700 }}>
            {path?.title || title}
          </span>
          {' · '}
          {t.unit} {stepIdx + 1} {t.of} {total}
          {' · '}
          <span style={{ color: '#1fd37a', fontWeight: 700 }}>
            {pct}% {t.mastered}
          </span>
        </div>
        <div
          style={{
            height: 6,
            borderRadius: 999,
            background: 'rgba(255,255,255,0.06)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: '100%',
              background: 'linear-gradient(90deg,#1fd37a,#14b86a)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          gap: 20,
          padding: '16px 20px 28px',
          maxWidth: 1200,
          width: '100%',
          margin: '0 auto',
          flexWrap: 'wrap',
        }}
      >
        <aside
          style={{
            width: isMobile ? '100%' : 260,
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: isMobile ? '0 0 8px' : '4px 8px 4px 0',
            borderRight: isMobile ? 'none' : '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: '#94a3b8',
              letterSpacing: 1.2,
              textTransform: 'uppercase',
              marginBottom: 6,
            }}
          >
            {t.visualPathway}
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: isMobile ? 'row' : 'column',
              gap: 8,
              overflowX: isMobile ? 'auto' : 'visible',
              paddingBottom: isMobile ? 6 : 0,
            }}
          >
            {steps.map((s, i) => {
              const isDone = !!doneMap[i]
              const isActive = i === stepIdx
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    setStepIdx(i)
                    setSelected(null)
                    setFlowIdx(1)
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: isMobile ? '8px 10px' : '10px 12px',
                    borderRadius: 12,
                    background: isActive
                      ? 'rgba(31,211,122,0.10)'
                      : 'rgba(255,255,255,0.03)',
                    border: isActive
                      ? '1px solid rgba(31,211,122,0.45)'
                      : '1px solid rgba(255,255,255,0.06)',
                    color: '#e6edf7',
                    cursor: 'pointer',
                    textAlign: 'left',
                    minWidth: isMobile ? 180 : undefined,
                  }}
                >
                  <span
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      display: 'grid',
                      placeItems: 'center',
                      background: isDone || isActive ? '#1fd37a' : 'rgba(255,255,255,0.06)',
                      color: isDone || isActive ? '#0b1220' : '#94a3b8',
                      fontWeight: 800,
                      fontSize: 11,
                      flexShrink: 0,
                      boxShadow: isActive ? '0 0 0 4px rgba(31,211,122,0.25)' : 'none',
                    }}
                  >
                    {isDone ? <Check size={13} /> : i + 1}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: isActive ? 800 : 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: isMobile ? 140 : 170,
                      }}
                    >
                      {s.title}
                    </div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>
                      {isDone ? t.completed : isActive ? t.active : t.next}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </aside>

        <main style={{ flex: 1, minWidth: 0, maxWidth: 760, margin: '0 auto' }}>
          {step && (
            <div
              style={{
                borderRadius: 20,
                background: '#111a2e',
                border: '1px solid rgba(255,255,255,0.08)',
                padding: isMobile ? 18 : 26,
              }}
            >
              <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.4, marginBottom: 4 }}>
                {t.stepLabel} {stepIdx + 1} {t.of} {total} · {t.interactiveFlow}
              </div>
              <h1
                style={{
                  fontSize: isMobile ? 20 : 24,
                  fontWeight: 800,
                  margin: '0 0 4px',
                  letterSpacing: '-0.3px',
                }}
              >
                {stepIdx + 1}. {step.title}
              </h1>
              {step.subtitle && (
                <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 18px' }}>
                  {step.subtitle}
                </p>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'stretch',
                  justifyContent: 'center',
                  gap: isMobile ? 8 : 14,
                  padding: isMobile ? '14px 6px' : '22px 14px',
                  borderRadius: 16,
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.06)',
                  marginBottom: 22,
                  overflowX: 'auto',
                }}
              >
                {step.flow.map((f, i) => {
                  const active = flowIdx === i
                  return (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: isMobile ? 6 : 12,
                      }}
                    >
                      <button
                        onClick={() => setFlowIdx(i)}
                        style={{
                          minWidth: isMobile ? 96 : 150,
                          padding: isMobile ? '10px 8px' : '14px 14px',
                          borderRadius: 14,
                          background: active
                            ? 'rgba(31,211,122,0.14)'
                            : 'rgba(255,255,255,0.04)',
                          border: active
                            ? '1.5px solid #1fd37a'
                            : '1px solid rgba(255,255,255,0.08)',
                          color: '#e6edf7',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 6,
                          cursor: 'pointer',
                          textAlign: 'center',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10,
                            color: '#94a3b8',
                            letterSpacing: 1,
                            textTransform: 'uppercase',
                            fontWeight: 700,
                          }}
                        >
                          {f.tag || `Step ${i + 1}`}
                        </span>
                        <span
                          style={{
                            fontSize: isMobile ? 12 : 13,
                            fontWeight: 800,
                          }}
                        >
                          {f.label}
                        </span>
                        {f.sub && (
                          <span
                            style={{
                              fontSize: 10.5,
                              color: '#94a3b8',
                              lineHeight: 1.35,
                            }}
                          >
                            {f.sub}
                          </span>
                        )}
                      </button>
                      {i < step.flow.length - 1 && (
                        <ArrowRight size={16} color="#475569" style={{ flexShrink: 0 }} />
                      )}
                    </div>
                  )
                })}
              </div>

              {pace === 'deep' && (
                <div
                  style={{
                    marginBottom: 22,
                    padding: 16,
                    borderRadius: 14,
                    background: 'rgba(31,211,122,0.06)',
                    border: '1px solid rgba(31,211,122,0.25)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      color: '#1fd37a',
                      fontWeight: 800,
                      letterSpacing: 1,
                      textTransform: 'uppercase',
                      marginBottom: 8,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <BookOpen size={13} /> {t.deepDetails}
                  </div>
                  {step.subtitle && (
                    <p style={{ fontSize: 13.5, color: '#cbd5e1', margin: '0 0 10px' }}>
                      {step.subtitle}
                    </p>
                  )}
                  {(step.details && step.details.length > 0
                    ? step.details
                    : step.flow.map((f) => f.sub).filter(Boolean)
                  ).map((d, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        gap: 8,
                        fontSize: 13,
                        color: '#cbd5e1',
                        marginBottom: 6,
                        lineHeight: 1.5,
                      }}
                    >
                      <span style={{ color: '#1fd37a', fontWeight: 800 }}>•</span>
                      <span>{d}</span>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ marginBottom: 18 }}>
                <div
                  style={{
                    fontSize: 11,
                    color: '#94a3b8',
                    letterSpacing: 1.2,
                    textTransform: 'uppercase',
                    fontWeight: 700,
                    marginBottom: 4,
                  }}
                >
                  {t.masteryCheck}
                </div>
                <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 12 }}>
                  {step.check.question}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {step.check.options.map((opt, i) => {
                    const chosen = selected === i
                    const correct = i === step.check.correctIndex
                    const showCorrect = selected !== null && correct && (chosen || isWrongSelection)
                    const showWrong = chosen && !correct
                    return (
                      <button
                        key={i}
                        onClick={() => choose(i)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          padding: '14px 16px',
                          borderRadius: 12,
                          background: showCorrect
                            ? 'rgba(31,211,122,0.14)'
                            : showWrong
                              ? 'rgba(239,68,68,0.12)'
                              : 'rgba(255,255,255,0.03)',
                          border: showCorrect
                            ? '1.5px solid #1fd37a'
                            : showWrong
                              ? '1.5px solid #ef4444'
                              : '1px solid rgba(255,255,255,0.08)',
                          color: '#e6edf7',
                          textAlign: 'left',
                          cursor: 'pointer',
                          fontSize: 14,
                        }}
                      >
                        <span
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 8,
                            display: 'grid',
                            placeItems: 'center',
                            background: showCorrect
                              ? '#1fd37a'
                              : showWrong
                                ? '#ef4444'
                                : 'rgba(255,255,255,0.08)',
                            color: showCorrect || showWrong ? '#0b1220' : '#94a3b8',
                            fontWeight: 800,
                            fontSize: 12,
                            flexShrink: 0,
                          }}
                        >
                          {showCorrect ? <Check size={14} /> : String.fromCharCode(65 + i)}
                        </span>
                        <span style={{ fontWeight: 600 }}>{opt}</span>
                      </button>
                    )
                  })}
                </div>
                {selected !== null && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: '12px 14px',
                      borderRadius: 10,
                      background: isRightSelection
                        ? 'rgba(31,211,122,0.10)'
                        : 'rgba(239,68,68,0.10)',
                      border: isRightSelection
                        ? '1px solid rgba(31,211,122,0.3)'
                        : '1px solid rgba(239,68,68,0.3)',
                      color: isRightSelection ? '#1fd37a' : '#fca5a5',
                      fontSize: 13,
                      lineHeight: 1.5,
                    }}
                  >
                    <div style={{ fontWeight: 800, marginBottom: 4 }}>
                      {isRightSelection ? '✓ ' + t.mastered : '✗ ' + t.wrongHelp}
                    </div>
                    <div style={{ color: '#cbd5e1' }}>{step.check.feedback}</div>
                    {isWrongSelection && (
                      <div style={{ marginTop: 6, fontSize: 12, color: '#94a3b8' }}>
                        {t.freeToGo}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginTop: 8,
                }}
              >
                <button
                  onClick={goPrev}
                  disabled={stepIdx === 0}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '12px 18px',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.04)',
                    color: stepIdx === 0 ? '#475569' : '#e6edf7',
                    border: '1px solid rgba(255,255,255,0.08)',
                    cursor: stepIdx === 0 ? 'not-allowed' : 'pointer',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  <ArrowLeft size={15} /> {t.prev}
                </button>
                <button
                  onClick={goNext}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '12px 20px',
                    borderRadius: 12,
                    background: '#1fd37a',
                    color: '#0b1220',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: 800,
                  }}
                >
                  {stepIdx + 1 >= total
                    ? t.finish
                    : `${t.nextStep}: ${steps[stepIdx + 1]?.title || t.nextStep}`}
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      <button
        onClick={() => setChatOpen((v) => !v)}
        style={{
          position: 'fixed',
          right: 20,
          bottom: 20,
          zIndex: 40,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '12px 18px',
          borderRadius: 999,
          background: '#1fd37a',
          color: '#0b1220',
          border: 'none',
          fontWeight: 800,
          fontSize: 13,
          cursor: 'pointer',
          boxShadow: '0 8px 24px rgba(31,211,122,0.35)',
        }}
      >
        {chatOpen ? <X size={16} /> : <MessageCircle size={16} />}
        {chatOpen ? 'Close' : t.askAI}
      </button>

      {chatOpen && (
        <div
          style={{
            position: 'fixed',
            right: isMobile ? 10 : 20,
            left: isMobile ? 10 : 'auto',
            bottom: isMobile ? 72 : 80,
            zIndex: 41,
            width: isMobile ? 'auto' : 390,
            maxHeight: isMobile ? '60vh' : '68vh',
            display: 'flex',
            flexDirection: 'column',
            borderRadius: 16,
            background: '#111a2e',
            border: '1px solid rgba(31,211,122,0.35)',
            boxShadow: '0 16px 48px rgba(0,0,0,0.5)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '12px 16px',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <MessageCircle size={15} color="#1fd37a" style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 800 }}>{t.askAI}</div>
                <div
                  style={{
                    fontSize: 10.5,
                    color: '#94a3b8',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {path?.title || title}{step ? ` · ${step.title}` : ''}
                </div>
              </div>
            </div>
            <button
              onClick={() => setChatOpen(false)}
              style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
            >
              <X size={16} />
            </button>
          </div>
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              minHeight: 160,
            }}
          >
            {messages.length === 0 && (
              <div style={{ fontSize: 12.5, color: '#94a3b8', lineHeight: 1.5 }}>
                {t.askPlaceholder}
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '85%',
                  padding: '9px 12px',
                  borderRadius: 12,
                  background:
                    m.role === 'user'
                      ? 'rgba(31,211,122,0.18)'
                      : 'rgba(255,255,255,0.05)',
                  border:
                    m.role === 'user'
                      ? '1px solid rgba(31,211,122,0.4)'
                      : '1px solid rgba(255,255,255,0.08)',
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: '#e6edf7',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {m.text}
              </div>
            ))}
            {chatBusy && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  fontSize: 12,
                  color: '#94a3b8',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <LoaderCircle size={13} className="spin" /> …
              </div>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendChat()
            }}
            style={{
              display: 'flex',
              gap: 8,
              padding: 10,
              borderTop: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t.askPlaceholder}
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                background: 'rgba(255,255,255,0.04)',
                color: '#e6edf7',
                padding: '10px 12px',
                borderRadius: 10,
                fontSize: 13,
              }}
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || chatBusy}
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background:
                  chatInput.trim() && !chatBusy ? '#1fd37a' : 'rgba(31,211,122,0.3)',
                color: '#0b1220',
                border: 'none',
                display: 'grid',
                placeItems: 'center',
                cursor: chatInput.trim() && !chatBusy ? 'pointer' : 'not-allowed',
              }}
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </div>
  )
}