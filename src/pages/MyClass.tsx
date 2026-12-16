// @ts-nocheck
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, LoaderCircle, AlertCircle,
  RotateCcw, Sparkles, Send, Globe, BookOpen,
  MessageCircle, X, Network, ListChecks, PencilLine, RefreshCw,
} from 'lucide-react'
import type { ApiResult } from '../types'

type Doc = {
  id: string
  file_name: string
  ai_course_title?: string
  ai_subject?: string
  ai_summary?: string
  processing_status?: string
}
type CheckQ = { question: string; options: string[]; correctIndex: number; feedback: string }
type Chapter = {
  id: string
  title: string
  subtitle?: string
  summary?: string
  concepts?: string[]
  example?: string
  formula?: string
  pitfalls?: string[]
  check: CheckQ[]
  deep?: string
}
type Pathway = {
  topic: string
  title: string
  estimatedMinutes?: number
  chapters: Chapter[]
}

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
    subGreeting: 'Tell me a topic, a course, or upload a document — I will build a university-level rapid course.',
    placeholder: 'Type any topic, e.g. ODK, Physics, Accounting…',
    noDocs: 'No documents yet. You can still type any topic above.',
    uploadFirst: 'Upload a document',
    tryThese: 'Your courses:',
    startVibe: 'Start course',
    notFound: 'Not in your saved courses — generate a fresh university-level course for this topic:',
    generateFree: 'Generate course for',
    back: 'Back',
    pace: 'Pace',
    paceFlow: 'Flow',
    paceSprint: 'Sprint',
    paceDeep: 'Deep Dive',
    topic: 'Course',
    unit: 'Chapter',
    mastered: 'Mastered',
    visualPathway: 'Chapters',
    completed: 'Completed',
    active: 'Active',
    next: 'Next',
    masteryCheck: 'Check',
    prev: 'Previous chapter',
    nextStep: 'Next',
    finish: 'Finish course',
    building: 'Building your course…',
    analysing: 'Jonathan is analysing',
    designing: 'and designing your chapters…',
    failed: 'Course could not be generated',
    tryAgain: 'Try again',
    stepLabel: 'Chapter',
    of: 'of',
    correct: 'Correct.',
    askAI: 'Ask Jonathan',
    askPlaceholder: 'Ask anything, or say "give a diagram", "switch to Physics", "make a test"…',
    wrongHelp: 'Not quite — here is the explanation:',
    freeToGo: 'You can still continue freely.',
    deepDetails: 'Deep Dive',
    keyConcepts: 'Key concepts',
    example: 'Example',
    formula: 'Formula',
    pitfalls: 'Common mistakes',
    supplementNote: 'Supplementary knowledge (beyond the notes):',
    editChapter: 'Edit chapter',
    makeTest: 'Make test',
    diagram: 'Diagram',
    simplify: 'Simplify',
    switchTopic: 'Switch topic',
    generalMode: 'General AI',
    classMode: 'In class',
  },
  RW: {
    spaceKicker: 'Ahantu ho Kwiga Vibe',
    greeting: 'Muraho, ni Jonathan. Ni iki ushaka kwiga uyu munsi?',
    subGreeting: 'Mbwira ikiganiro, isomo, cyangwa ohereza inyandiko — nzakubakira isomo ry’ijyamera.',
    placeholder: 'Andika ikiganiro, urugero: ODK, Physics…',
    noDocs: 'Nta nyandiko ufite, ariko ushobora kwandika ikiganiro hejuru.',
    uploadFirst: 'Ohereza inyandiko',
    tryThese: 'Amasomo yawe:',
    startVibe: 'Tangira isomo',
    notFound: 'Ntabwo kiri mu masomo yawe — kora isomo rishya kuri iki kiganiro:',
    generateFree: 'Kora isomo kuri',
    back: 'Subira inyuma',
    pace: 'Ijwi',
    paceFlow: 'Gutembera',
    paceSprint: 'Vuba',
    paceDeep: 'Byimbitse',
    topic: 'Isomo',
    unit: 'Igice',
    mastered: 'Byatsindiwe',
    visualPathway: 'Ibyici',
    completed: 'Byarangiye',
    active: 'Bikora',
    next: 'Bikurikira',
    masteryCheck: 'Ikizamini',
    prev: 'Igice gishize',
    nextStep: 'Bikurikira',
    finish: 'Rangiza isomo',
    building: 'Turakora isomo ryawe…',
    analysing: 'Jonathan arasuzuma',
    designing: 'kandi agenda gushushanya ibyici…',
    failed: 'Isomo ntiryashobotse',
    tryAgain: 'Gerageza ukundi',
    stepLabel: 'Igice',
    of: 'kuri',
    correct: 'Byiza.',
    askAI: 'Baza Jonathan',
    askPlaceholder: 'Baza ikintu cyose, cyangwa uvuge "hindura ikiganiro", "kora ikizamini"…',
    wrongHelp: 'Si byo — dore igisobanuro:',
    freeToGo: 'Ushobora gukomeza nta kibazo.',
    deepDetails: 'Byimbitse',
    keyConcepts: 'Ibitekerezo by’ingenzi',
    example: 'Urugero',
    formula: 'Formula',
    pitfalls: 'Amakosa akunze kubaho',
    supplementNote: 'Ubundi bumenyi (hanze y’inyandiko):',
    editChapter: 'Hindura igice',
    makeTest: 'Kora ikizamini',
    diagram: 'Igishushanyo',
    simplify: 'Byoroshye',
    switchTopic: 'Hindura ikiganiro',
    generalMode: 'AI Rusange',
    classMode: 'Muri class',
  },
  FR: {
    spaceKicker: 'Espace Vibe Learning',
    greeting: "Salut, je suis Jonathan. Qu'est-ce que tu veux étudier aujourd'hui ?",
    subGreeting: 'Dis-moi un sujet, un cours, ou téléverse un document — je construis un cours universitaire rapide.',
    placeholder: 'Écris un sujet, ex. ODK, Physique, Comptabilité…',
    noDocs: "Pas encore de documents, mais tu peux taper n'importe quel sujet.",
    uploadFirst: 'Téléverser un document',
    tryThese: 'Tes cours :',
    startVibe: 'Commencer le cours',
    notFound: "Pas dans tes cours — génère un nouveau cours universitaire pour ce sujet :",
    generateFree: 'Générer le cours pour',
    back: 'Retour',
    pace: 'Rythme',
    paceFlow: 'Flow',
    paceSprint: 'Rapide',
    paceDeep: 'Approfondi',
    topic: 'Cours',
    unit: 'Chapitre',
    mastered: 'Maîtrisé',
    visualPathway: 'Chapitres',
    completed: 'Terminé',
    active: 'Actif',
    next: 'Suivant',
    masteryCheck: 'Vérification',
    prev: 'Chapitre précédent',
    nextStep: 'Suivant',
    finish: 'Terminer le cours',
    building: 'Construction de ton cours…',
    analysing: 'Jonathan analyse',
    designing: 'et prépare tes chapitres…',
    failed: 'Le cours n’a pas pu être généré',
    tryAgain: 'Réessayer',
    stepLabel: 'Chapitre',
    of: 'sur',
    correct: 'Correct.',
    askAI: 'Demander à Jonathan',
    askPlaceholder: 'Pose une question, ou dis "change de sujet", "fais un test"…',
    wrongHelp: "Pas tout à fait — voici l'explication :",
    freeToGo: 'Tu peux continuer librement.',
    deepDetails: 'Approfondi',
    keyConcepts: 'Points clés',
    example: 'Exemple',
    formula: 'Formule',
    pitfalls: 'Erreurs fréquentes',
    supplementNote: 'Connaissances complémentaires (hors notes) :',
    editChapter: 'Modifier le chapitre',
    makeTest: 'Faire un test',
    diagram: 'Diagramme',
    simplify: 'Simplifier',
    switchTopic: 'Changer de sujet',
    generalMode: 'IA générale',
    classMode: 'En classe',
  },
}

const CACHE_KEY = (id: string, lang: Lang) => `learnova_vibe_path_v2_${lang}_${id}`

function normalizePath(raw: any, fallbackTitle: string): Pathway | null {
  if (!raw) return null
  // support both new `chapters` and legacy `steps`
  const chaptersRaw = Array.isArray(raw.chapters)
    ? raw.chapters
    : Array.isArray(raw.steps)
      ? raw.steps.map((s: any, i: number) => ({
          id: s.id || `c${i + 1}`,
          title: s.title || `Chapter ${i + 1}`,
          subtitle: s.subtitle || '',
          summary: s.subtitle || '',
          concepts: Array.isArray(s.details) ? s.details : [],
          example: '',
          formula: '',
          pitfalls: [],
          check: s.check ? [s.check] : [],
          deep: '',
        }))
      : []
  if (chaptersRaw.length === 0) return null
  const chapters: Chapter[] = chaptersRaw.map((c: any, i: number) => ({
    id: String(c.id || `c${i + 1}`),
    title: String(c.title || `Chapter ${i + 1}`),
    subtitle: String(c.subtitle || ''),
    summary: String(c.summary || ''),
    concepts: Array.isArray(c.concepts) ? c.concepts.map(String) : [],
    example: String(c.example || ''),
    formula: String(c.formula || ''),
    pitfalls: Array.isArray(c.pitfalls) ? c.pitfalls.map(String) : [],
    check:
      Array.isArray(c.check) && c.check.length > 0
        ? c.check.map((q: any) => ({
            question: String(q.question || ''),
            options:
              Array.isArray(q.options) && q.options.length >= 2
                ? q.options.map(String)
                : ['Yes', 'No'],
            correctIndex: Number.isFinite(q.correctIndex) ? q.correctIndex : 0,
            feedback: String(q.feedback || ''),
          }))
        : [],
    deep: String(c.deep || ''),
  }))
  return {
    topic: String(raw.topic || fallbackTitle),
    title: String(raw.title || fallbackTitle),
    estimatedMinutes: Number(raw.estimatedMinutes) || Math.max(8, chapters.length * 2),
    chapters,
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
  } catch {}
}

function detectSwitch(raw: string): string | null {
  const txt = raw.trim()
  if (/^SWITCH_TOPIC:/i.test(txt)) return txt.replace(/^SWITCH_TOPIC:\s*/i, '').trim() || null
  const m = txt.match(/(?:switch|change|go)\s+(?:topic|course|subject|problem)?\s*(?:to)?\s*[:,-]?\s*(.+)/i)
  if (m && m[1] && m[1].trim().length >= 2) return m[1].trim()
  const rw = txt.match(/hindura\s+(?:ikiganiro|isomo|sujet)?\s*[:,-]?\s*(.+)/i)
  if (rw && rw[1] && rw[1].trim().length >= 2) return rw[1].trim()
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
  const [chapterIdx, setChapterIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [genError, setGenError] = useState('')
  const [generating, setGenerating] = useState(false)
  const isGeneratingRef = useRef(false)

  const [chatOpen, setChatOpen] = useState(false)
  const [chatMode, setChatMode] = useState<'class' | 'general'>('class')
  const [chatInput, setChatInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [messages, setMessages] = useState<
    { role: 'user' | 'ai'; text: string; diagram?: any; test?: any }[]
  >([])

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
    if (out.length === 0) return ['ODK Mobile Data', 'Microsoft Excel', 'ICT Skills', 'Physics']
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
      setChapterIdx(0)
      setAnswers({})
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
      setChapterIdx(0)
      setAnswers({})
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
        if (cached) { setPath(cached); return }
        await generatePathway(doc, next)
        return
      }
      if (activeGoal) {
        const cacheId = `topic_${activeGoal.toLowerCase().replace(/\s+/g, '_')}`
        const cached = loadCache(cacheId, next)
        if (cached) { setPath(cached); return }
        await generatePathway(null, next, activeGoal)
      }
    },
    [phase, activeDocId, activeGoal, docs, generatePathway],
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

  const chapters = path?.chapters || []
  const chapter = chapters[chapterIdx] || null
  const total = chapters.length
  const activeDoc = docs.find((d) => d.id === activeDocId)

  const chapterDone = useMemo(() => {
    const map: Record<number, boolean> = {}
    chapters.forEach((c, i) => {
      if (!c.check || c.check.length === 0) {
        map[i] = i < chapterIdx
        return
      }
      const ok = c.check.every((q, qi) => {
        const ans = answers[`${i}-${qi}`]
        return ans === q.correctIndex
      })
      map[i] = ok
    })
    return map
  }, [chapters, answers, chapterIdx])

  const doneCount = Object.values(chapterDone).filter(Boolean).length
  const pct = total ? Math.round((doneCount / total) * 100) : 0

  const setAnswer = (qi: number, value: number) => {
    setAnswers((p) => ({ ...p, [`${chapterIdx}-${qi}`]: value }))
  }

  const goPrev = () => {
    if (chapterIdx > 0) setChapterIdx(chapterIdx - 1)
  }
  const goNext = () => {
    if (chapterIdx + 1 >= total) {
      backToSpace()
      return
    }
    setChapterIdx(chapterIdx + 1)
  }

  const applyChapterPatch = (patch: any) => {
    if (!path || !chapter) return
    const updated = { ...path, chapters: path.chapters.map((c, i) => (i === chapterIdx ? { ...c, ...patch } : c)) }
    setPath(updated)
    const cacheId = activeDocId || `topic_${(activeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
    saveCache(cacheId, lang, updated)
  }

  const sendChat = async () => {
    const q = chatInput.trim()
    if (!q || chatBusy) return

    // Quick topic switch from user text in class mode
    if (chatMode === 'class') {
      const sw = detectSwitch(q)
      if (sw && sw !== q) {
        setChatInput('')
        setChatOpen(false)
        await openFreeTopic(sw)
        return
      }
    }

    setChatInput('')
    setMessages((m) => [...m, { role: 'user', text: q }])
    setChatBusy(true)

    try {
      if (chatMode === 'general') {
        const res: any = await api('/api/ai/chat-general', {
          method: 'POST',
          body: JSON.stringify({ message: q, lang }),
        })
        setMessages((m) => [...m, { role: 'ai', text: res?.reply || '…' }])
        return
      }

      const res: any = await api('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: q,
          documentId: activeDocId || undefined,
          sessionContext: {
            courseTitle: path?.title || activeGoal || activeDoc?.ai_course_title || '',
            chapterIndex: chapterIdx,
            chapter: chapter || {},
            lang,
          },
        }),
      })

      if (res?.action === 'switch_topic' && res.topic) {
        setChatOpen(false)
        await openFreeTopic(res.topic)
        return
      }
      if (res?.action === 'edit_chapter' && res.patch) {
        applyChapterPatch(res.patch)
        setMessages((m) => [...m, { role: 'ai', text: res.reply || 'Chapter updated.' }])
        return
      }
      if (res?.action === 'diagram') {
        setMessages((m) => [
          ...m,
          { role: 'ai', text: res.reply || 'Diagram', diagram: res.diagram },
        ])
        return
      }
      if (res?.action === 'test') {
        setMessages((m) => [...m, { role: 'ai', text: res.reply || 'Test', test: res.mcqs }])
        return
      }

      const reply = res?.reply || 'Jonathan could not answer right now.'
      const sw = detectSwitch(reply)
      if (sw && sw !== reply) {
        setChatOpen(false)
        await openFreeTopic(sw)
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
      <div style={{ minHeight: '100vh', width: '100%', display: 'grid', placeItems: 'center', color: '#1fd37a', background: '#0b1220' }}>
        <LoaderCircle className="spin" size={32} />
      </div>
    )
  }

  if (error) {
    return (
      <div style={{ minHeight: '100vh', width: '100%', display: 'grid', placeItems: 'center', padding: 24, background: '#0b1220', color: '#e6edf7' }}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>Could not load Vibe Learning</h2>
          <p style={{ color: '#94a3b8', marginBottom: 20 }}>{error}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn ghost" onClick={() => void loadDocs()}>
              <RotateCcw size={14} /> Retry
            </button>
            <button className="btn" onClick={() => navigate('/documents')}>Open Documents</button>
          </div>
        </div>
      </div>
    )
  }

  if (phase === 'idle') {
    return (
      <div style={{ minHeight: '100vh', width: '100%', background: '#0b1220', color: '#e6edf7', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 760, marginTop: '-6vh' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: 4, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <Globe size={14} color="#94a3b8" />
                {(['EN', 'RW', 'FR'] as Lang[]).map((l) => (
                  <button key={l} onClick={() => setLang(l)}
                    style={{ padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 800, background: lang === l ? '#1fd37a' : 'transparent', color: lang === l ? '#0b1220' : '#94a3b8' }}>
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: '#1fd37a', fontWeight: 800, marginBottom: 14 }}>
              <Sparkles size={14} /> {t.spaceKicker}
            </div>
            <h1 style={{ fontSize: 'clamp(24px, 3.2vw, 34px)', fontWeight: 800, letterSpacing: '-0.6px', margin: '0 0 8px', color: '#e6edf7', lineHeight: 1.2 }}>
              {t.greeting}
            </h1>
            <p style={{ color: '#94a3b8', fontSize: 14, margin: '0 0 26px' }}>{t.subGreeting}</p>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                const q = goal.trim()
                if (!q) return
                if (matches.length) void openDoc(matches[0])
                else void openFreeTopic(q)
              }}
              style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 10px 10px 18px', borderRadius: 16, background: '#111a2e', border: '1px solid rgba(255,255,255,0.08)', marginBottom: 16 }}
            >
              <input
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder={t.placeholder}
                autoFocus
                style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', color: '#e6edf7', fontSize: 15, padding: '6px 0' }}
              />
              <button type="submit" disabled={!goal.trim()}
                style={{ width: 42, height: 42, borderRadius: 12, background: goal.trim() ? '#1fd37a' : 'rgba(31,211,122,0.3)', color: '#0b1220', border: 'none', display: 'grid', placeItems: 'center', cursor: goal.trim() ? 'pointer' : 'not-allowed' }}>
                <Send size={16} />
              </button>
            </form>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 26 }}>
              {chips.map((c) => (
                <button key={c} onClick={() => setGoal(c)}
                  style={{ padding: '9px 14px', borderRadius: 999, fontSize: 13, fontWeight: 700, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer' }}>
                  {c}
                </button>
              ))}
            </div>

            {goal.trim() && matches.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 26 }}>
                {matches.slice(0, 4).map((m) => (
                  <button key={m.id} onClick={() => void openDoc(m)}
                    style={{ textAlign: 'left', padding: '16px 18px', borderRadius: 16, background: 'rgba(31,211,122,0.06)', border: '1px solid rgba(31,211,122,0.35)', color: '#e6edf7', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, cursor: 'pointer' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {m.ai_course_title || m.file_name}
                      </div>
                      <div style={{ fontSize: 12, color: '#94a3b8' }}>
                        {m.ai_subject || 'General'}{m.ai_summary ? ' · ' + m.ai_summary.slice(0, 80) : ''}
                      </div>
                    </div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1fd37a', fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' }}>
                      {t.startVibe} <ArrowRight size={15} />
                    </span>
                  </button>
                ))}
              </div>
            )}

            {goal.trim() && matches.length === 0 && (
              <div style={{ marginBottom: 26 }}>
                <div style={{ fontSize: 13, color: '#94a3b8', marginBottom: 12 }}>{t.notFound}</div>
                <button onClick={() => void openFreeTopic(goal)}
                  style={{ padding: '12px 18px', borderRadius: 12, background: '#1fd37a', color: '#0b1220', border: 'none', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {t.generateFree}: "{goal.trim()}" <ArrowRight size={15} />
                </button>
              </div>
            )}

            {docs.length === 0 && (
              <div style={{ padding: 18, borderRadius: 14, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 13, color: '#94a3b8' }}>
                {t.noDocs}{' '}
                <button onClick={() => navigate('/documents')} style={{ background: 'none', border: 'none', color: '#1fd37a', fontWeight: 700, cursor: 'pointer' }}>
                  {t.uploadFirst}
                </button>
              </div>
            )}

            {docs.length > 0 && (
              <div style={{ marginTop: 22 }}>
                <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 10 }}>{t.tryThese}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {docs.slice(0, 8).map((d) => (
                    <button key={d.id} onClick={() => void openDoc(d)}
                      style={{ padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer' }}>
                      {d.ai_course_title || d.file_name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const title = path?.title || activeDoc?.ai_course_title || activeDoc?.file_name || activeGoal || 'Vibe Learning'
  const topicLabel = activeDoc?.ai_subject || activeGoal || path?.topic || 'General'
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 820

  if (!path && generating) {
    return (
      <div style={{ minHeight: '100vh', width: '100%', background: '#0b1220', color: '#e6edf7', display: 'flex', flexDirection: 'column' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', gap: 12 }}>
          <button onClick={backToSpace} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
            <ArrowLeft size={16} /> {t.back}
          </button>
          <div style={{ fontSize: 13, fontWeight: 800 }}>{t.building}</div>
        </header>
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 20 }}>
          <div style={{ textAlign: 'center', maxWidth: 460 }}>
            <LoaderCircle size={48} className="spin" color="#1fd37a" />
            <div style={{ fontSize: 14, color: '#94a3b8', marginTop: 16, lineHeight: 1.5 }}>
              {t.analysing} "{title}"<br />{t.designing}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!path && genError) {
    return (
      <div style={{ minHeight: '100vh', width: '100%', background: '#0b1220', color: '#e6edf7', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>{t.failed}</h2>
          <p style={{ color: '#94a3b8', marginBottom: 20 }}>{genError}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn ghost" onClick={backToSpace}><ArrowLeft size={14} /> {t.back}</button>
            <button className="btn" onClick={retryPathway}><RotateCcw size={14} /> {t.tryAgain}</button>
          </div>
        </div>
      </div>
    )
  }

  const renderCheckBlock = (q: CheckQ, qi: number) => {
    const key = `${chapterIdx}-${qi}`
    const chosen = answers[key]
    const isRight = chosen === q.correctIndex
    const isWrong = chosen !== undefined && !isRight
    return (
      <div key={qi} style={{ marginTop: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>{q.question}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {q.options.map((opt, i) => {
            const chosenThis = chosen === i
            const correct = i === q.correctIndex
            const showCorrect = chosen !== undefined && correct && (chosenThis || isWrong)
            const showWrong = chosenThis && !correct
            return (
              <button key={i} onClick={() => setAnswer(qi, i)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 10,
                  background: showCorrect ? 'rgba(31,211,122,0.12)' : showWrong ? 'rgba(239,68,68,0.10)' : 'rgba(255,255,255,0.03)',
                  border: showCorrect ? '1px solid #1fd37a' : showWrong ? '1px solid #ef4444' : '1px solid rgba(255,255,255,0.08)',
                  color: '#e6edf7', textAlign: 'left', cursor: 'pointer', fontSize: 13.5,
                }}>
                <span style={{ width: 24, height: 24, borderRadius: 7, display: 'grid', placeItems: 'center', background: showCorrect ? '#1fd37a' : showWrong ? '#ef4444' : 'rgba(255,255,255,0.08)', color: showCorrect || showWrong ? '#0b1220' : '#94a3b8', fontWeight: 800, fontSize: 11 }}>
                  {showCorrect ? <Check size={13} /> : String.fromCharCode(65 + i)}
                </span>
                <span>{opt}</span>
              </button>
            )
          })}
        </div>
        {chosen !== undefined && (
          <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 10, background: isRight ? 'rgba(31,211,122,0.08)' : 'rgba(239,68,68,0.08)', border: isRight ? '1px solid rgba(31,211,122,0.3)' : '1px solid rgba(239,68,68,0.3)', color: '#cbd5e1', fontSize: 12.5 }}>
            <div style={{ color: isRight ? '#1fd37a' : '#fca5a5', fontWeight: 800, marginBottom: 4 }}>
              {isRight ? '✓ ' + t.correct : '✗ ' + t.wrongHelp}
            </div>
            <div>{q.feedback}</div>
            {!isRight && <div style={{ marginTop: 4, fontSize: 11.5, color: '#94a3b8' }}>{t.freeToGo}</div>}
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', width: '100%', background: '#0b1220', color: '#e6edf7', display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={backToSpace} title={t.back}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
            <ArrowLeft size={16} /> {t.back}
          </button>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: '#1fd37a', display: 'grid', placeItems: 'center', color: '#0b1220', fontWeight: 800, fontSize: 13 }}>VL</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 0.2 }}>Vibe Learning</div>
            <div style={{ fontSize: 10, color: '#94a3b8', letterSpacing: 1.4, textTransform: 'uppercase' }}>{topicLabel}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: 4, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <Globe size={14} color="#94a3b8" />
            {(['EN', 'RW', 'FR'] as Lang[]).map((l) => (
              <button key={l} onClick={() => switchLang(l)}
                style={{ padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 800, background: lang === l ? '#1fd37a' : 'transparent', color: lang === l ? '#0b1220' : '#94a3b8' }}>
                {l}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.6 }}>{t.pace}</span>
            <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
              {([
                { id: 'flow', label: t.paceFlow },
                { id: 'sprint', label: t.paceSprint },
                { id: 'deep', label: t.paceDeep },
              ] as const).map((p) => (
                <button key={p.id} onClick={() => setPace(p.id)}
                  style={{ padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer', background: pace === p.id ? '#1fd37a' : 'transparent', color: pace === p.id ? '#0b1220' : '#94a3b8' }}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div style={{ padding: '14px 20px 6px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12, color: '#94a3b8' }}>
          {t.topic}: <span style={{ color: '#e6edf7', fontWeight: 700 }}>{path?.title || title}</span>
          {' · '}{total} {t.visualPathway.toLowerCase()}{path?.estimatedMinutes ? ` · ~${path.estimatedMinutes} min` : ''}
          {' · '}{t.unit} {chapterIdx + 1} {t.of} {total}
          {' · '}<span style={{ color: '#1fd37a', fontWeight: 700 }}>{pct}% {t.mastered}</span>
        </div>
        <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg,#1fd37a,#14b86a)', transition: 'width 0.3s ease' }} />
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', gap: 20, padding: '16px 20px 28px', maxWidth: 1240, width: '100%', margin: '0 auto', flexWrap: 'wrap' }}>
        <aside style={{ width: isMobile ? '100%' : 280, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: isMobile ? '0 0 8px' : '4px 8px 4px 0', borderRight: isMobile ? 'none' : '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 6 }}>{t.visualPathway}</div>
          <div style={{ display: 'flex', flexDirection: isMobile ? 'row' : 'column', gap: 8, overflowX: isMobile ? 'auto' : 'visible', paddingBottom: isMobile ? 6 : 0 }}>
            {chapters.map((c, i) => {
              const isDone = !!chapterDone[i]
              const isActive = i === chapterIdx
              return (
                <button key={c.id} onClick={() => setChapterIdx(i)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: isMobile ? '8px 10px' : '10px 12px', borderRadius: 12, background: isActive ? 'rgba(31,211,122,0.10)' : 'rgba(255,255,255,0.03)', border: isActive ? '1px solid rgba(31,211,122,0.45)' : '1px solid rgba(255,255,255,0.06)', color: '#e6edf7', cursor: 'pointer', textAlign: 'left', minWidth: isMobile ? 200 : undefined }}>
                  <span style={{ width: 24, height: 24, borderRadius: 999, display: 'grid', placeItems: 'center', background: isDone || isActive ? '#1fd37a' : 'rgba(255,255,255,0.06)', color: isDone || isActive ? '#0b1220' : '#94a3b8', fontWeight: 800, fontSize: 11, flexShrink: 0, boxShadow: isActive ? '0 0 0 4px rgba(31,211,122,0.25)' : 'none' }}>
                    {isDone ? <Check size={13} /> : i + 1}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: isActive ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: isMobile ? 160 : 190 }}>{c.title}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>{isDone ? t.completed : isActive ? t.active : t.next}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </aside>

        <main style={{ flex: 1, minWidth: 0, maxWidth: 820, margin: '0 auto' }}>
          {chapter && (
            <div style={{ borderRadius: 20, background: '#111a2e', border: '1px solid rgba(255,255,255,0.08)', padding: isMobile ? 18 : 26 }}>
              <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.4, marginBottom: 4 }}>
                {t.stepLabel} {chapterIdx + 1} {t.of} {total}
              </div>
              <h1 style={{ fontSize: isMobile ? 21 : 26, fontWeight: 800, margin: '0 0 4px', letterSpacing: '-0.3px' }}>
                {chapterIdx + 1}. {chapter.title}
              </h1>
              {chapter.subtitle && (
                <p style={{ fontSize: 13.5, color: '#94a3b8', margin: '0 0 18px' }}>{chapter.subtitle}</p>
              )}

              {/* SUMMARY */}
              {chapter.summary && pace !== 'sprint' && (
                <div style={{ marginBottom: 18, fontSize: 14.5, lineHeight: 1.65, color: '#dbe5f1' }}>
                  {chapter.summary}
                </div>
              )}

              {/* CONCEPTS */}
              {(chapter.concepts && chapter.concepts.length > 0) && (
                <div style={{ marginBottom: 18 }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 8 }}>
                    {t.keyConcepts}
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {chapter.concepts.map((c, i) => (
                      <li key={i} style={{ fontSize: 14, color: '#cbd5e1', lineHeight: 1.55 }}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* EXAMPLE (one, after concept) */}
              {chapter.example && pace !== 'sprint' && (
                <div style={{ marginBottom: 18, padding: 16, borderRadius: 14, background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.3)' }}>
                  <div style={{ fontSize: 11, color: '#93c5fd', fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 6 }}>
                    {t.example}
                  </div>
                  <div style={{ fontSize: 14, color: '#dbeafe', lineHeight: 1.6 }}>{chapter.example}</div>
                </div>
              )}

              {/* FORMULA */}
              {chapter.formula && pace !== 'sprint' && (
                <div style={{ marginBottom: 18, padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13.5, color: '#e6edf7' }}>
                  {chapter.formula}
                </div>
              )}

              {/* DEEP DIVE */}
              {pace === 'deep' && (
                <div style={{ marginBottom: 22, padding: 16, borderRadius: 14, background: 'rgba(31,211,122,0.06)', border: '1px solid rgba(31,211,122,0.25)' }}>
                  <div style={{ fontSize: 11, color: '#1fd37a', fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <BookOpen size={13} /> {t.deepDetails}
                  </div>
                  {chapter.deep && (
                    <div style={{ fontSize: 14, color: '#dbe5f1', lineHeight: 1.7, whiteSpace: 'pre-wrap', marginBottom: 12 }}>
                      {chapter.deep}
                    </div>
                  )}
                  {chapter.pitfalls && chapter.pitfalls.length > 0 && (
                    <div>
                      <div style={{ fontSize: 11, color: '#fca5a5', fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 }}>
                        {t.pitfalls}
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {chapter.pitfalls.map((p, i) => (
                          <li key={i} style={{ fontSize: 13.5, color: '#fecaca', lineHeight: 1.5 }}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* CHECKS */}
              {pace !== 'sprint' && chapter.check.length > 0 && (
                <div style={{ marginBottom: 18 }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 700, marginBottom: 4 }}>
                    {t.masteryCheck}
                  </div>
                  {chapter.check.map((q, qi) => renderCheckBlock(q, qi))}
                </div>
              )}

              {/* ACTIONS */}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 14 }}>
                <button onClick={goPrev} disabled={chapterIdx === 0}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', color: chapterIdx === 0 ? '#475569' : '#e6edf7', border: '1px solid rgba(255,255,255,0.08)', cursor: chapterIdx === 0 ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 700 }}>
                  <ArrowLeft size={15} /> {t.prev}
                </button>
                <button onClick={goNext}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 20px', borderRadius: 12, background: '#1fd37a', color: '#0b1220', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 800 }}>
                  {chapterIdx + 1 >= total ? t.finish : `${t.nextStep}: ${chapters[chapterIdx + 1]?.title || t.nextStep}`}
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* FLOATING ASK JONATHAN */}
      <button onClick={() => setChatOpen((v) => !v)}
        style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 40, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderRadius: 999, background: '#1fd37a', color: '#0b1220', border: 'none', fontWeight: 800, fontSize: 13, cursor: 'pointer', boxShadow: '0 8px 24px rgba(31,211,122,0.35)' }}>
        {chatOpen ? <X size={16} /> : <MessageCircle size={16} />}
        {chatOpen ? 'Close' : t.askAI}
      </button>

      {chatOpen && (
        <div style={{
          position: 'fixed',
          right: isMobile ? 10 : 20,
          left: isMobile ? 10 : 'auto',
          bottom: isMobile ? 72 : 80,
          zIndex: 41,
          width: isMobile ? 'auto' : 420,
          maxHeight: isMobile ? '65vh' : '74vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 16,
          background: '#111a2e',
          border: '1px solid rgba(31,211,122,0.35)',
          boxShadow: '0 16px 48px rgba(0,0,0,0.5)',
          overflow: 'hidden',
        }}>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <MessageCircle size={15} color="#1fd37a" style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 800 }}>{t.askAI}</div>
                <div style={{ fontSize: 10.5, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {path?.title || title}{chapter ? ` · ${chapter.title}` : ''}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => setChatMode('class')}
                style={{ padding: '5px 10px', borderRadius: 8, fontSize: 11, fontWeight: 800, cursor: 'pointer', border: '1px solid rgba(255,255,255,0.1)', background: chatMode === 'class' ? '#1fd37a' : 'transparent', color: chatMode === 'class' ? '#0b1220' : '#94a3b8' }}>
                {t.classMode}
              </button>
              <button onClick={() => setChatMode('general')}
                style={{ padding: '5px 10px', borderRadius: 8, fontSize: 11, fontWeight: 800, cursor: 'pointer', border: '1px solid rgba(255,255,255,0.1)', background: chatMode === 'general' ? '#1fd37a' : 'transparent', color: chatMode === 'general' ? '#0b1220' : '#94a3b8' }}>
                {t.generalMode}
              </button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 180 }}>
            {messages.length === 0 && (
              <div style={{ fontSize: 12.5, color: '#94a3b8', lineHeight: 1.55 }}>
                {t.askPlaceholder}
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '90%',
                padding: '10px 12px',
                borderRadius: 12,
                background: m.role === 'user' ? 'rgba(31,211,122,0.18)' : 'rgba(255,255,255,0.05)',
                border: m.role === 'user' ? '1px solid rgba(31,211,122,0.4)' : '1px solid rgba(255,255,255,0.08)',
                fontSize: 13,
                lineHeight: 1.55,
                color: '#e6edf7',
                whiteSpace: 'pre-wrap',
              }}>
                <div>{m.text}</div>
                {m.diagram && (
                  <div style={{ marginTop: 8, padding: 10, borderRadius: 10, background: 'rgba(59,130,246,0.10)', border: '1px solid rgba(59,130,246,0.35)' }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#93c5fd', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Network size={13} /> {m.diagram.title || 'Diagram'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      {(m.diagram.nodes || []).map((n: string, j: number) => (
                        <span key={j} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ padding: '5px 9px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', fontSize: 12 }}>{n}</span>
                          {j < (m.diagram.nodes || []).length - 1 && <span style={{ color: '#64748b' }}>→</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {m.test && Array.isArray(m.test) && m.test.length > 0 && (
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {m.test.map((q: any, j: number) => (
                      <div key={j} style={{ padding: 10, borderRadius: 10, background: 'rgba(31,211,122,0.06)', border: '1px solid rgba(31,211,122,0.25)' }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>{j + 1}. {q.question}</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {(q.options || []).map((o: string, oi: number) => (
                            <div key={oi} style={{ fontSize: 12, color: oi === q.correctIndex ? '#1fd37a' : '#cbd5e1' }}>
                              {String.fromCharCode(65 + oi)}. {o}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {chatBusy && (
              <div style={{ alignSelf: 'flex-start', fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
                <LoaderCircle size={13} className="spin" /> …
              </div>
            )}
          </div>

          {/* Quick suggestion row */}
          <div style={{ display: 'flex', gap: 6, padding: '8px 10px', flexWrap: 'wrap', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            {[
              { label: t.simplify, cmd: 'simplify this chapter' },
              { label: t.example, cmd: 'give me another specific example' },
              { label: t.diagram, cmd: 'give me a diagram' },
              { label: t.makeTest, cmd: 'make a test' },
            ].map((s) => (
              <button key={s.cmd} onClick={() => { setChatInput(s.cmd); setTimeout(() => { void sendChat(); }, 0) }}
                style={{ padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', background: 'rgba(31,211,122,0.08)', color: '#86efac', border: '1px solid rgba(31,211,122,0.35)' }}>
                {s.label}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => { e.preventDefault(); void sendChat() }}
            style={{ display: 'flex', gap: 8, padding: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t.askPlaceholder}
              style={{ flex: 1, border: 'none', outline: 'none', background: 'rgba(255,255,255,0.04)', color: '#e6edf7', padding: '10px 12px', borderRadius: 10, fontSize: 13 }}
            />
            <button type="submit" disabled={!chatInput.trim() || chatBusy}
              style={{ width: 40, height: 40, borderRadius: 10, background: chatInput.trim() && !chatBusy ? '#1fd37a' : 'rgba(31,211,122,0.3)', color: '#0b1220', border: 'none', display: 'grid', placeItems: 'center', cursor: chatInput.trim() && !chatBusy ? 'pointer' : 'not-allowed' }}>
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </div>
  )
}