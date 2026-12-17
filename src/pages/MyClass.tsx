// @ts-nocheck
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, LoaderCircle, AlertCircle,
  RotateCcw, Sparkles, Send, Globe, BookOpen,
  MessageCircle, X, Network, ClipboardCheck,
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
type QuizQ = { question: string; options: string[]; correctIndex: number; feedback: string }
type Diagram = {
  type?: string
  title?: string
  nodes?: { id: string; label: string; sub?: string }[]
  edges?: { from: string; to: string; label?: string }[]
}
type Definition = { term: string; definition?: string; easy?: string; analogy?: string }
type Example = { title?: string; body?: string }
type Unit = {
  id: string
  number: number
  title: string
  subtitle?: string
  summary?: string
  keyPoints?: string[]
  definitions?: Definition[]
  examples?: Example[]
  formula?: string
  tools?: string[]
  diagram?: Diagram
  quiz: QuizQ[]
  deep?: string
}
type FinalExam = {
  title?: string
  description?: string
  mcqs: QuizQ[]
  typed: { question: string; answer: string }[]
}
type Pathway = {
  topic: string
  title: string
  estimatedMinutes?: number
  units: Unit[]
  finalExam?: FinalExam
}
type Lang = 'EN' | 'RW' | 'FR'

const UI: Record<Lang, Record<string, string>> = {
  EN: {
    spaceKicker: 'Vibe Learning Space',
    greeting: "Hi, I'm Jonathan. What do you want to study today?",
    subGreeting: 'Give me a topic or upload a document — I will build a school-like course with real units and a final exam.',
    placeholder: 'Type any topic, e.g. ODK, Physics, Excel 2007…',
    noDocs: 'No documents yet. You can still type any topic above.',
    uploadFirst: 'Upload a document',
    tryThese: 'Your courses:',
    startVibe: 'Start course',
    notFound: 'Not in saved courses — generate a fresh course for this topic:',
    generateFree: 'Generate course for',
    back: 'Back',
    pace: 'Pace',
    paceFlow: 'Flow',
    paceSprint: 'Sprint',
    paceDeep: 'Deep Dive',
    topic: 'Course',
    unit: 'Unit',
    mastered: 'Mastered',
    visualPathway: 'Units',
    completed: 'Covered',
    active: 'Active',
    next: 'Next',
    prevUnit: 'Previous unit',
    nextUnit: 'Next unit',
    finishCourse: 'Finish course',
    finalTest: 'Final test',
    finalExam: 'Final exam',
    building: 'Building your course…',
    analysing: 'Jonathan is analysing',
    designing: 'and designing your units…',
    failed: 'Course could not be generated',
    tryAgain: 'Try again',
    correct: 'Correct.',
    askAI: 'Ask Jonathan',
    askPlaceholder: 'Ask anything, or say "give a diagram", "switch to Physics"…',
    wrongHelp: 'Not quite — here is the explanation:',
    freeToGo: 'You can still continue freely.',
    deepDetails: 'Deep Dive',
    keyPoints: 'Key points',
    definitions: 'Definitions',
    examples: 'Examples',
    formula: 'Formula',
    tools: 'Tools',
    diagramLabel: 'Diagram',
    expandDeep: 'Expanding Deep Dive…',
    generalMode: 'General AI',
    classMode: 'In class',
    unitQuiz: 'Unit quiz',
    coveredUnits: 'units covered',
    allCovered: 'All units covered',
    missingUnits: 'Still missing',
    showAll: 'All',
    showMissing: 'Missing only',
    finalScore: 'Final score',
    typedQuestions: 'Written questions',
    showAnswer: 'Show answer',
    submitFinal: 'Finish exam',
    simplify: 'Simplify',
    example: 'Example',
    diagram: 'Diagram',
    makeTest: 'Make test',
    sharedSummary: '✓ Shared summary',
    freshSummary: '✓ Fresh summary — shared with your class',
  },
  RW: {
    spaceKicker: 'Ahantu ho Kwiga Vibe',
    greeting: 'Muraho, ni Jonathan. Ni iki ushaka kwiga uyu munsi?',
    subGreeting: 'Mbwira ikiganiro cyangwa ohereza inyandiko — nzakubakira isomo rya kaminuza rifite ibice nyabyo n’ikizamini cya nyuma.',
    placeholder: 'Andika ikiganiro, urugero: ODK, Excel 2007…',
    noDocs: 'Nta nyandiko ufite, ariko ushobora kwandika ikiganiro hejuru.',
    uploadFirst: 'Ohereza inyandiko',
    tryThese: 'Amasomo yawe:',
    startVibe: 'Tangira isomo',
    notFound: 'Ntabwo kiri mu masomo yawe — kora isomo rishya:',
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
    completed: 'Byakozwe',
    active: 'Bikora',
    next: 'Bikurikira',
    prevUnit: 'Igice gishize',
    nextUnit: 'Igice gikurikira',
    finishCourse: 'Rangiza isomo',
    finalTest: 'Ikizamini cya nyuma',
    finalExam: 'Ikizamini cya nyuma',
    building: 'Turakora isomo ryawe…',
    analysing: 'Jonathan arasuzuma',
    designing: 'kandi agenda gushushanya ibyici…',
    failed: 'Isomo ntiryashobotse',
    tryAgain: 'Gerageza ukundi',
    correct: 'Byiza.',
    askAI: 'Baza Jonathan',
    askPlaceholder: 'Baza ikintu cyose, cyangwa uvuge "hindura ikiganiro"…',
    wrongHelp: 'Si byo — dore igisobanuro:',
    freeToGo: 'Ushobora gukomeza nta kibazo.',
    deepDetails: 'Byimbitse',
    keyPoints: 'Ingingo z’ingenzi',
    definitions: 'Ibisobanuro',
    examples: 'Ingero',
    formula: 'Formula',
    tools: 'Ibikoresho',
    diagramLabel: 'Igishushanyo',
    expandDeep: 'Turimo kwagura Byimbitse…',
    generalMode: 'AI Rusange',
    classMode: 'Muri class',
    unitQuiz: 'Ikizamini cy’igice',
    coveredUnits: 'ibyici byakozwe',
    allCovered: 'Ibyici byose byakozwe',
    missingUnits: 'Bisigaye',
    showAll: 'Byose',
    showMissing: 'Ibisigaye gusa',
    finalScore: 'Amanota ya nyuma',
    typedQuestions: 'Ibibazo byanditse',
    showAnswer: 'Reba igisubizo',
    submitFinal: 'Rangiza ikizamini',
    simplify: 'Byoroshye',
    example: 'Urugero',
    diagram: 'Igishushanyo',
    makeTest: 'Kora ikizamini',
    sharedSummary: '✓ Incamake isangiwe',
    freshSummary: '✓ Incamake nshya — isangiwe n’ishuri ryawe',
  },
  FR: {
    spaceKicker: 'Espace Vibe Learning',
    greeting: "Salut, je suis Jonathan. Qu'est-ce que tu veux étudier aujourd'hui ?",
    subGreeting: 'Donne-moi un sujet ou téléverse un document — je construis un cours scolaire avec de vraies unités et un examen final.',
    placeholder: 'Écris un sujet, ex. ODK, Physique, Excel 2007…',
    noDocs: "Pas encore de documents, mais tu peux taper un sujet.",
    uploadFirst: 'Téléverser un document',
    tryThese: 'Tes cours :',
    startVibe: 'Commencer le cours',
    notFound: "Pas dans tes cours — génère un nouveau cours :",
    generateFree: 'Générer le cours pour',
    back: 'Retour',
    pace: 'Rythme',
    paceFlow: 'Flow',
    paceSprint: 'Rapide',
    paceDeep: 'Approfondi',
    topic: 'Cours',
    unit: 'Unité',
    mastered: 'Maîtrisé',
    visualPathway: 'Unités',
    completed: 'Couvert',
    active: 'Actif',
    next: 'Suivant',
    prevUnit: 'Unité précédente',
    nextUnit: 'Unité suivante',
    finishCourse: 'Terminer le cours',
    finalTest: 'Test final',
    finalExam: 'Examen final',
    building: 'Construction de ton cours…',
    analysing: 'Jonathan analyse',
    designing: 'et prépare tes unités…',
    failed: 'Le cours n’a pas pu être généré',
    tryAgain: 'Réessayer',
    correct: 'Correct.',
    askAI: 'Demander à Jonathan',
    askPlaceholder: 'Pose une question, ou dis "change de sujet"…',
    wrongHelp: "Pas tout à fait — voici l'explication :",
    freeToGo: 'Tu peux continuer librement.',
    deepDetails: 'Approfondi',
    keyPoints: 'Points clés',
    definitions: 'Définitions',
    examples: 'Exemples',
    formula: 'Formule',
    tools: 'Outils',
    diagramLabel: 'Schéma',
    expandDeep: 'Approfondissement…',
    generalMode: 'IA générale',
    classMode: 'En classe',
    unitQuiz: 'Quiz de l’unité',
    coveredUnits: 'unités couvertes',
    allCovered: 'Toutes les unités couvertes',
    missingUnits: 'Encore manquantes',
    showAll: 'Tout',
    showMissing: 'Manquants seulement',
    finalScore: 'Score final',
    typedQuestions: 'Questions écrites',
    showAnswer: 'Voir la réponse',
    submitFinal: 'Terminer l’examen',
    simplify: 'Simplifier',
    example: 'Exemple',
    diagram: 'Schéma',
    makeTest: 'Faire un test',
    sharedSummary: '✓ Résumé partagé',
    freshSummary: '✓ Nouveau résumé — partagé avec ta classe',
  },
}

const CACHE_KEY = (id: string, lang: Lang) => `learnova_vibe_path_v9_${lang}_${id}`
const COVERED_KEY = (id: string, lang: Lang) => `learnova_covered_units_v9_${lang}_${id}`

function normalizePath(raw: any, fallbackTitle: string): Pathway | null {
  if (!raw) return null
  const unitsRaw = Array.isArray(raw.units)
    ? raw.units
    : Array.isArray(raw.chapters)
      ? raw.chapters
      : []
  if (unitsRaw.length === 0) return null

  const units: Unit[] = unitsRaw.map((u: any, i: number) => {
    const isOldShape =
      !Array.isArray(u.keyPoints) && (u.summary || u.easyDefinition || u.analogy || u.concepts || u.example)
    const mappedQuiz = Array.isArray(u.quiz) ? u.quiz : Array.isArray(u.check) ? u.check : []
    const mappedDefs = Array.isArray(u.definitions)
      ? u.definitions
      : isOldShape && (u.easyDefinition || u.analogy)
        ? [{
            term: String(u.title || `Unit ${i + 1}`),
            definition: String(u.summary || ''),
            easy: String(u.easyDefinition || ''),
            analogy: String(u.analogy || ''),
          }]
        : []
    const mappedExamples = Array.isArray(u.examples)
      ? u.examples
      : isOldShape && u.example
        ? [{ title: 'Example', body: String(u.example || '') }]
        : []
    const mappedKeyPoints = Array.isArray(u.keyPoints)
      ? u.keyPoints
      : Array.isArray(u.concepts)
        ? u.concepts
        : []
    return {
      id: String(u.id || `u${i + 1}`),
      number: Number.isFinite(u.number) ? u.number : i + 1,
      title: String(u.title || `Unit ${i + 1}`),
      subtitle: String(u.subtitle || ''),
      summary: String(u.summary || ''),
      keyPoints: mappedKeyPoints.map(String),
      definitions: mappedDefs.map((d: any) => ({
        term: String(d.term || ''),
        definition: String(d.definition || ''),
        easy: String(d.easy || ''),
        analogy: String(d.analogy || ''),
      })),
      examples: mappedExamples.map((ex: any) => ({
        title: String(ex.title || 'Example'),
        body: String(ex.body || ''),
      })),
      formula: String(u.formula || ''),
      tools: Array.isArray(u.tools) ? u.tools.map(String) : [],
      diagram: u.diagram
        ? {
            type: String(u.diagram.type || 'flow'),
            title: String(u.diagram.title || ''),
            nodes: Array.isArray(u.diagram.nodes)
              ? u.diagram.nodes.map((n: any, ni: number) => ({
                  id: String(n.id || `n${ni + 1}`),
                  label: String(n.label || ''),
                  sub: String(n.sub || ''),
                }))
              : [],
            edges: Array.isArray(u.diagram.edges)
              ? u.diagram.edges.map((e: any) => ({
                  from: String(e.from || ''),
                  to: String(e.to || ''),
                  label: String(e.label || ''),
                }))
              : [],
          }
        : undefined,
      quiz: mappedQuiz.map((q: any) => ({
        question: String(q.question || ''),
        options:
          Array.isArray(q.options) && q.options.length >= 2 ? q.options.map(String) : ['Yes', 'No'],
        correctIndex: Number.isFinite(q.correctIndex) ? q.correctIndex : 0,
        feedback: String(q.feedback || ''),
      })),
      deep: String(u.deep || ''),
    }
  })

  const feRaw = raw.finalExam || raw.final_exam || raw.finalTest || {}
  const finalExam: FinalExam = {
    title: String(feRaw.title || 'Final exam'),
    description: String(feRaw.description || 'Covers all units'),
    mcqs: Array.isArray(feRaw.mcqs)
      ? feRaw.mcqs.map((q: any) => ({
          question: String(q.question || ''),
          options:
            Array.isArray(q.options) && q.options.length >= 2 ? q.options.map(String) : ['Yes', 'No'],
          correctIndex: Number.isFinite(q.correctIndex) ? q.correctIndex : 0,
          feedback: String(q.feedback || ''),
        }))
      : [],
    typed: Array.isArray(feRaw.typed)
      ? feRaw.typed.map((q: any) => ({
          question: String(q.question || ''),
          answer: String(q.answer || ''),
        }))
      : [],
  }

  return {
    topic: String(raw.topic || fallbackTitle),
    title: String(raw.title || fallbackTitle),
    estimatedMinutes: Number(raw.estimatedMinutes) || Math.max(8, units.length * 2),
    units,
    finalExam,
  }
}

function loadCache(id: string, lang: Lang): Pathway | null {
  try {
    const r = localStorage.getItem(CACHE_KEY(id, lang))
    if (!r) return null
    const p = JSON.parse(r) as Pathway
    if (!p || !Array.isArray(p.units) || p.units.length < 2) return null
    return p
  } catch {
    return null
  }
}
function saveCache(id: string, lang: Lang, data: Pathway) {
  try {
    localStorage.setItem(CACHE_KEY(id, lang), JSON.stringify(data))
  } catch {}
}
function loadCovered(id: string, lang: Lang): Record<string, boolean> {
  try {
    const r = localStorage.getItem(COVERED_KEY(id, lang))
    return r ? (JSON.parse(r) as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}
function saveCovered(id: string, lang: Lang, data: Record<string, boolean>) {
  try {
    localStorage.setItem(COVERED_KEY(id, lang), JSON.stringify(data))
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

const DiagramView = ({ diagram, label }: { diagram: Diagram; label: string }) => {
  if (!diagram || !diagram.nodes || diagram.nodes.length === 0) return null
  return (
    <div style={{ marginBottom: 18, padding: 16, borderRadius: 14, background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.25)' }}>
      <div style={{ fontSize: 11, color: '#93c5fd', fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
        <Network size={13} /> {label}: {diagram.title || ''}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        {diagram.nodes.map((n, i) => (
          <div key={n.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ minWidth: 120, padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)' }}>
              <div style={{ fontSize: 13, fontWeight: 800 }}>{n.label}</div>
              {n.sub && <div style={{ fontSize: 10.5, color: '#94a3b8' }}>{n.sub}</div>}
            </div>
            {i < diagram.nodes.length - 1 && <ArrowRight size={14} color="#64748b" />}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function MyClass({ api }: { api: (p: string, o?: RequestInit) => Promise<ApiResult> }) {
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
  const [unitIdx, setUnitIdx] = useState(0)
  const [showFinal, setShowFinal] = useState(false)
  const [covered, setCovered] = useState<Record<string, boolean>>({})
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [genError, setGenError] = useState('')
  const [generating, setGenerating] = useState(false)
  const isGeneratingRef = useRef(false)
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [sharedSummary, setSharedSummary] = useState(false)

  const [chatOpen, setChatOpen] = useState(false)
  const [chatMode, setChatMode] = useState<'class' | 'general'>('class')
  const [chatInput, setChatInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string; diagram?: any; test?: any }[]>([])

  const [expanding, setExpanding] = useState(false)
  const expandedRef = useRef<Record<string, boolean>>({})

  useEffect(() => {
    try {
      localStorage.setItem('learnova_vibe_lang', lang)
    } catch {}
  }, [lang])

  const cacheId = activeDocId || `topic_${(activeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
  useEffect(() => {
    setCovered(loadCovered(cacheId, lang))
  }, [cacheId, lang])

  const markCovered = useCallback(
    (unitId: string) => {
      setCovered((prev) => {
        if (prev[unitId]) return prev
        const next = { ...prev, [unitId]: true }
        saveCovered(cacheId, lang, next)
        return next
      })
    },
    [cacheId, lang]
  )

  const loadDocs = useCallback(async () => {
    setLoadingDocs(true)
    setError('')
    try {
      const res = await api('/api/documents')
      const list = ((res.documents || []) as any[]).filter((d: any) => d.processing_status === 'completed') as Doc[]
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
    return out.length ? out : ['ODK Mobile Data', 'Microsoft Excel', 'ICT Skills', 'Physics']
  }, [docs])

  const matches = useMemo(() => {
    const q = goal.trim().toLowerCase()
    if (!q) return []
    return docs.filter(
      (d) =>
        (d.ai_course_title || '').toLowerCase().includes(q) ||
        (d.ai_subject || '').toLowerCase().includes(q) ||
        (d.file_name || '').toLowerCase().includes(q) ||
        (d.ai_summary || '').toLowerCase().includes(q)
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
            goal: freeGoal,
            topic: freeGoal,
          }),
        })
        const raw = resp?.lesson ?? resp?.pathway ?? resp
        const norm = normalizePath(raw, freeGoal || d?.ai_course_title || d?.file_name || 'Vibe Learning')
        if (!norm) throw new Error('The AI returned an empty pathway.')
        setPath(norm)
        setSharedSummary(!!(resp?.cached || resp?.shared))
        const id = d?.id || `topic_${(freeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
        saveCache(id, targetLang, norm)
      } catch (e: any) {
        setGenError(e?.message || 'Could not generate your pathway.')
      } finally {
        setGenerating(false)
        isGeneratingRef.current = false
      }
    },
    [api]
  )

  const openDoc = useCallback(
    async (d: Doc) => {
      setActiveDocId(d.id)
      setActiveGoal('')
      setGoal('')
      setUnitIdx(0)
      setShowFinal(false)
      setAnswers({})
      setPath(null)
      setGenError('')
      setMessages([])
      setPhase('pathway')
      setOnlyMissing(false)
      setSharedSummary(false)
      const cached = loadCache(d.id, lang)
      if (cached) {
        setPath(cached)
        setSharedSummary(true)
        return
      }
      await generatePathway(d, lang)
    },
    [lang, generatePathway]
  )

  const openFreeTopic = useCallback(
    async (topic: string) => {
      const clean = topic.trim()
      if (!clean) return
      setActiveDocId(null)
      setActiveGoal(clean)
      setUnitIdx(0)
      setShowFinal(false)
      setAnswers({})
      setPath(null)
      setGenError('')
      setMessages([])
      setPhase('pathway')
      setOnlyMissing(false)
      setSharedSummary(false)
      const id = `topic_${clean.toLowerCase().replace(/\s+/g, '_')}`
      const cached = loadCache(id, lang)
      if (cached) {
        setPath(cached)
        setSharedSummary(true)
        return
      }
      await generatePathway(null, lang, clean)
    },
    [lang, generatePathway]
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
          setSharedSummary(true)
          return
        }
        await generatePathway(doc, next)
        return
      }
      if (activeGoal) {
        const id = `topic_${activeGoal.toLowerCase().replace(/\s+/g, '_')}`
        const cached = loadCache(id, next)
        if (cached) {
          setPath(cached)
          setSharedSummary(true)
          return
        }
        await generatePathway(null, next, activeGoal)
      }
    },
    [phase, activeDocId, activeGoal, docs, generatePathway]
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
    setSharedSummary(false)
  }

  const units = path?.units || []
  const unit = units[unitIdx] || null
  const activeDoc = docs.find((d) => d.id === activeDocId)

  const visibleUnits = useMemo(() => {
    const all = units.map((u, i) => ({ u, i }))
    if (!onlyMissing) return all
    return all.filter((x) => !covered[x.u.id])
  }, [units, covered, onlyMissing])

  const coveredCount = useMemo(() => units.filter((u) => covered[u.id]).length, [units, covered])
  const pct = units.length ? Math.round((coveredCount / units.length) * 100) : 0
  const missingCount = units.length - coveredCount

  const setAnswer = (key: string, value: number) => setAnswers((p) => ({ ...p, [key]: value }))

  const goToUnit = (idx: number) => {
    if (idx < 0 || idx >= units.length) return
    setShowFinal(false)
    setUnitIdx(idx)
    const u = units[idx]
    if (u) markCovered(u.id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const goPrev = () => {
    if (showFinal) {
      setShowFinal(false)
      return
    }
    goToUnit(unitIdx - 1)
  }
  const goNext = () => {
    if (unit) markCovered(unit.id)
    if (unitIdx + 1 >= units.length) {
      setShowFinal(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    goToUnit(unitIdx + 1)
  }

  const applyUnitPatch = (patch: any) => {
    if (!path || !unit) return
    const updated = { ...path, units: path.units.map((u, i) => (i === unitIdx ? { ...u, ...patch } : u)) }
    setPath(updated)
    saveCache(cacheId, lang, updated)
  }

  const sendChat = async () => {
    const q = chatInput.trim()
    if (!q || chatBusy) return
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
            unitIndex: unitIdx,
            unit: unit || {},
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
        applyUnitPatch(res.patch)
        setMessages((m) => [...m, { role: 'ai', text: res.reply || 'Unit updated.' }])
        return
      }
      if (res?.action === 'diagram') {
        setMessages((m) => [...m, { role: 'ai', text: res.reply || 'Diagram', diagram: res.diagram }])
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

  useEffect(() => {
    if (pace !== 'deep' || !unit || !path) return
    const key = `${activeDocId || activeGoal || 'free'}::${unitIdx}::${lang}`
    if (expandedRef.current[key]) return
    if (unit.deep && unit.deep.length > 400) {
      expandedRef.current[key] = true
      return
    }
    expandedRef.current[key] = true
    setExpanding(true)
    ;(async () => {
      try {
        const res: any = await api('/api/ai/expand-deep', {
          method: 'POST',
          body: JSON.stringify({
            documentId: activeDocId || undefined,
            courseTitle: path.title,
            unitIndex: unitIdx,
            unit,
            lang,
          }),
        })
        const patch: any = {}
        if (res.deep) patch.deep = res.deep
        if (Array.isArray(res.examples) && res.examples.length) {
          patch.examples = [...(unit.examples || []), ...res.examples]
        }
        if (res.formula && !unit.formula) patch.formula = res.formula
        if (Array.isArray(res.quiz) && res.quiz.length) patch.quiz = res.quiz
        applyUnitPatch(patch)
      } catch {
        /* ignore */
      } finally {
        setExpanding(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pace, unitIdx, lang, activeDocId, activeGoal])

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
      <div style={{ minHeight: '100vh', width: '100%', background: '#0b1220', color: '#e6edf7', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 760, marginTop: '-6vh' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: 4, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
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
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: '#1fd37a', fontWeight: 800, marginBottom: 14 }}>
              <Sparkles size={14} /> {t.spaceKicker}
            </div>
            <h1 style={{ fontSize: 'clamp(24px, 3.2vw, 34px)', fontWeight: 800, letterSpacing: '-0.6px', margin: '0 0 8px', lineHeight: 1.2 }}>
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
                style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', color: '#e6edf7', fontSize: 15, padding: '6px 0' }}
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 26 }}>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 26 }}>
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
                      <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {m.ai_course_title || m.file_name}
                      </div>
                      <div style={{ fontSize: 12, color: '#94a3b8' }}>
                        {m.ai_subject || 'General'}
                        {m.ai_summary ? ' · ' + m.ai_summary.slice(0, 80) : ''}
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
      <div style={{ minHeight: '100vh', width: '100%', background: '#0b1220', color: '#e6edf7', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>{t.failed}</h2>
          <p style={{ color: '#94a3b8', marginBottom: 20 }}>{genError}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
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

  const renderQuiz = (q: QuizQ, key: string, idx: number) => {
    const chosen = answers[key]
    const isRight = chosen === q.correctIndex
    const isWrong = chosen !== undefined && !isRight
    return (
      <div key={key} style={{ marginTop: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
          {idx + 1}. {q.question}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {q.options.map((opt, i) => {
            const chosenThis = chosen === i
            const correct = i === q.correctIndex
            const showCorrect = chosen !== undefined && correct && (chosenThis || isWrong)
            const showWrong = chosenThis && !correct
            return (
              <button
                key={i}
                onClick={() => setAnswer(key, i)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: showCorrect ? 'rgba(31,211,122,0.12)' : showWrong ? 'rgba(239,68,68,0.10)' : 'rgba(255,255,255,0.03)',
                  border: showCorrect ? '1px solid #1fd37a' : showWrong ? '1px solid #ef4444' : '1px solid rgba(255,255,255,0.08)',
                  color: '#e6edf7',
                  textAlign: 'left',
                  cursor: 'pointer',
                  fontSize: 13.5,
                }}
              >
                <span
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 7,
                    display: 'grid',
                    placeItems: 'center',
                    background: showCorrect ? '#1fd37a' : showWrong ? '#ef4444' : 'rgba(255,255,255,0.08)',
                    color: showCorrect || showWrong ? '#0b1220' : '#94a3b8',
                    fontWeight: 800,
                    fontSize: 11,
                  }}
                >
                  {showCorrect ? <Check size={13} /> : String.fromCharCode(65 + i)}
                </span>
                <span>{opt}</span>
              </button>
            )
          })}
        </div>
        {chosen !== undefined && (
          <div
            style={{
              marginTop: 10,
              padding: '10px 12px',
              borderRadius: 10,
              background: isRight ? 'rgba(31,211,122,0.08)' : 'rgba(239,68,68,0.08)',
              border: isRight ? '1px solid rgba(31,211,122,0.3)' : '1px solid rgba(239,68,68,0.3)',
              color: '#cbd5e1',
              fontSize: 12.5,
            }}
          >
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

  const renderFinalExam = () => {
    const fe = path?.finalExam
    if (!fe) return null
    const totalMcq = fe.mcqs.length
    const correctCount = fe.mcqs.reduce((sum, q, i) => sum + (answers[`final-${i}`] === q.correctIndex ? 1 : 0), 0)
    return (
      <div style={{ borderRadius: 20, background: '#111a2e', border: '1px solid rgba(255,255,255,0.08)', padding: isMobile ? 18 : 26 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <ClipboardCheck size={18} color="#1fd37a" />
          <span style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.6, textTransform: 'uppercase', fontWeight: 800 }}>{t.finalExam}</span>
        </div>
        <h1 style={{ fontSize: isMobile ? 21 : 26, fontWeight: 800, margin: '0 0 6px' }}>{fe.title || t.finalExam}</h1>
        {fe.description && <p style={{ fontSize: 13.5, color: '#94a3b8', margin: '0 0 18px' }}>{fe.description}</p>}

        {fe.mcqs.length > 0 && <div style={{ marginBottom: 18 }}>{fe.mcqs.map((q, i) => renderQuiz(q, `final-${i}`, i))}</div>}

        {fe.typed.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 800, marginBottom: 8 }}>
              {t.typedQuestions}
            </div>
            {fe.typed.map((q, i) => (
              <div
                key={i}
                style={{
                  marginBottom: 12,
                  padding: 12,
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 6 }}>
                  {i + 1}. {q.question}
                </div>
                <details>
                  <summary style={{ fontSize: 12, color: '#1fd37a', cursor: 'pointer', fontWeight: 700 }}>{t.showAnswer}</summary>
                  <div style={{ marginTop: 8, fontSize: 13, color: '#cbd5e1', lineHeight: 1.55 }}>{q.answer}</div>
                </details>
              </div>
            ))}
          </div>
        )}

        {totalMcq > 0 && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(31,211,122,0.08)',
              border: '1px solid rgba(31,211,122,0.3)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 16,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 800, color: '#1fd37a' }}>
              {t.finalScore}: {correctCount}/{totalMcq} ({Math.round((correctCount / totalMcq) * 100)}%)
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
              {t.coveredUnits}: {coveredCount}/{units.length}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <button
            onClick={goPrev}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '12px 18px',
              borderRadius: 12,
              background: 'rgba(255,255,255,0.04)',
              color: '#e6edf7',
              border: '1px solid rgba(255,255,255,0.08)',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            <ArrowLeft size={15} /> {t.prevUnit}
          </button>
          <button
            onClick={backToSpace}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '12px 22px',
              borderRadius: 12,
              background: '#1fd37a',
              color: '#0b1220',
              border: 'none',
              cursor: 'pointer',
              fontSize: 13.5,
              fontWeight: 800,
            }}
          >
            {t.submitFinal} <ArrowRight size={15} />
          </button>
        </div>
      </div>
    )
  }

  const renderUnit = (u: Unit) => (
    <div style={{ borderRadius: 20, background: '#111a2e', border: '1px solid rgba(255,255,255,0.08)', padding: isMobile ? 18 : 26 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 10.5, color: '#94a3b8', letterSpacing: 0.6, textTransform: 'uppercase', fontWeight: 800 }}>
          {t.unit} {u.number} {lang === 'RW' ? 'kuri' : lang === 'FR' ? 'sur' : 'of'} {units.length}
        </span>
        {covered[u.id] && (
          <>
            <span style={{ color: '#475569' }}>·</span>
            <span style={{ fontSize: 10.5, color: '#1fd37a', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Check size={11} /> {t.completed}
            </span>
          </>
        )}
      </div>

      <h1 style={{ fontSize: isMobile ? 21 : 26, fontWeight: 800, margin: '0 0 4px', letterSpacing: '-0.3px' }}>
        {u.number}. {u.title}
      </h1>
      {u.subtitle && <p style={{ fontSize: 13.5, color: '#94a3b8', margin: '0 0 18px' }}>{u.subtitle}</p>}

      {u.summary && pace !== 'sprint' && (
        <div style={{ marginBottom: 18, fontSize: 14.5, lineHeight: 1.65, color: '#dbe5f1', whiteSpace: 'pre-wrap' }}>{u.summary}</div>
      )}

      {u.keyPoints && u.keyPoints.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 8 }}>
            {t.keyPoints}
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {u.keyPoints.map((k, i) => (
              <li key={i} style={{ fontSize: 14, color: '#cbd5e1', lineHeight: 1.55 }}>
                {k}
              </li>
            ))}
          </ul>
        </div>
      )}

      {u.definitions && u.definitions.length > 0 && pace !== 'sprint' && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 8 }}>
            {t.definitions}
          </div>
          {u.definitions.map((d, i) => (
            <div
              key={i}
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'rgba(31,211,122,0.05)',
                border: '1px solid rgba(31,211,122,0.22)',
                marginBottom: 10,
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 800, color: '#d1fae5', marginBottom: 4 }}>{d.term}</div>
              {d.definition && <div style={{ fontSize: 13.5, color: '#cbd5e1', lineHeight: 1.55, marginBottom: 4 }}>{d.definition}</div>}
              {d.easy && (
                <div style={{ fontSize: 13, color: '#a7f3d0', lineHeight: 1.5, marginBottom: 4 }}>
                  <strong>{t.definitions}:</strong> {d.easy}
                </div>
              )}
              {d.analogy && <div style={{ fontSize: 13, color: '#cbd5e1', fontStyle: 'italic', lineHeight: 1.5 }}>💡 {d.analogy}</div>}
            </div>
          ))}
        </div>
      )}

      {u.diagram && pace !== 'sprint' && <DiagramView diagram={u.diagram} label={t.diagramLabel} />}

      {u.formula && pace !== 'sprint' && (
        <div
          style={{
            marginBottom: 18,
            padding: 14,
            borderRadius: 12,
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 13.5,
            color: '#e6edf7',
          }}
        >
          {u.formula}
        </div>
      )}

      {u.examples && u.examples.length > 0 && pace !== 'sprint' && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 8 }}>
            {t.examples}
          </div>
          {u.examples.map((ex, i) => (
            <div
              key={i}
              style={{
                padding: 16,
                borderRadius: 14,
                background: 'rgba(59,130,246,0.08)',
                border: '1px solid rgba(59,130,246,0.3)',
                marginBottom: 10,
              }}
            >
              {ex.title && <div style={{ fontSize: 12, fontWeight: 800, color: '#93c5fd', marginBottom: 6 }}>{ex.title}</div>}
              <div style={{ fontSize: 14, color: '#dbeafe', lineHeight: 1.6 }}>{ex.body}</div>
            </div>
          ))}
        </div>
      )}

      {u.tools && u.tools.length > 0 && (
        <div style={{ marginBottom: 18, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase' }}>{t.tools}:</span>
          {u.tools.map((tool, i) => (
            <span
              key={i}
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                fontSize: 12,
                color: '#cbd5e1',
              }}
            >
              {tool}
            </span>
          ))}
        </div>
      )}

      {pace === 'deep' && (
        <div style={{ marginBottom: 22, padding: 16, borderRadius: 14, background: 'rgba(31,211,122,0.06)', border: '1px solid rgba(31,211,122,0.25)' }}>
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
          {expanding && (
            <div style={{ fontSize: 12.5, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <LoaderCircle size={13} className="spin" /> {t.expandDeep}
            </div>
          )}
          {u.deep && <div style={{ fontSize: 14, color: '#dbe5f1', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{u.deep}</div>}
        </div>
      )}

      {pace !== 'sprint' && u.quiz && u.quiz.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 700, marginBottom: 4 }}>
            {t.unitQuiz}
          </div>
          {u.quiz.map((q, qi) => renderQuiz(q, `u-${unitIdx}-${qi}`, qi))}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 14, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <button
          onClick={goPrev}
          disabled={unitIdx === 0 && !showFinal}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 18px',
            borderRadius: 12,
            background: 'rgba(255,255,255,0.04)',
            color: unitIdx === 0 ? '#475569' : '#e6edf7',
            border: '1px solid rgba(255,255,255,0.08)',
            cursor: unitIdx === 0 ? 'not-allowed' : 'pointer',
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          <ArrowLeft size={15} /> {t.prevUnit}
        </button>
        <button
          onClick={goNext}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 22px',
            borderRadius: 12,
            background: '#1fd37a',
            color: '#0b1220',
            border: 'none',
            cursor: 'pointer',
            fontSize: 13.5,
            fontWeight: 800,
          }}
        >
          {unitIdx + 1 >= units.length ? t.finalExam : `${t.nextUnit}: ${units[unitIdx + 1]?.title || ''}`}
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', width: '100%', background: '#0b1220', color: '#e6edf7', display: 'flex', flexDirection: 'column' }}>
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
          <div style={{ width: 32, height: 32, borderRadius: 9, background: '#1fd37a', display: 'grid', placeItems: 'center', color: '#0b1220', fontWeight: 800, fontSize: 13 }}>
            VL
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 0.2 }}>Vibe Learning</div>
            <div style={{ fontSize: 10, color: '#94a3b8', letterSpacing: 1.4, textTransform: 'uppercase' }}>{topicLabel}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
            <span style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 0.6 }}>{t.pace}</span>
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
              {([
                { id: 'flow', label: t.paceFlow },
                { id: 'sprint', label: t.paceSprint },
                { id: 'deep', label: t.paceDeep },
              ] as const).map((p) => (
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
        <div style={{ fontSize: 12, color: '#94a3b8', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span>
            {t.topic}: <span style={{ color: '#e6edf7', fontWeight: 700 }}>{path?.title || title}</span>
          </span>
          <span
            style={{
              marginLeft: 8,
              padding: '2px 8px',
              borderRadius: 999,
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: 0.4,
              background: sharedSummary ? 'rgba(31,211,122,0.15)' : 'rgba(251,191,36,0.15)',
              color: sharedSummary ? '#1fd37a' : '#fbbf24',
              border: sharedSummary ? '1px solid rgba(31,211,122,0.4)' : '1px solid rgba(251,191,36,0.4)',
            }}
          >
            {sharedSummary ? t.sharedSummary : t.freshSummary}
          </span>
          <span>
            · {units.length} {t.unit.toLowerCase()}
            {units.length > 1 ? 's' : ''}
            {path?.estimatedMinutes ? ` · ~${path.estimatedMinutes} min` : ''}
          </span>
          <span>
            ·{' '}
            <span style={{ color: '#1fd37a', fontWeight: 700 }}>
              {coveredCount}/{units.length} {t.coveredUnits}
            </span>
          </span>
          <span>
            ·{' '}
            <span style={{ color: '#1fd37a', fontWeight: 700 }}>
              {pct}% {t.mastered}
            </span>
          </span>
          {missingCount > 0 ? (
            <span>
              ·{' '}
              <span style={{ color: '#fbbf24', fontWeight: 700 }}>
                {missingCount} {t.missingUnits.toLowerCase()}
              </span>
            </span>
          ) : (
            <span>
              · <span style={{ color: '#1fd37a', fontWeight: 700 }}>{t.allCovered}</span>
            </span>
          )}
        </div>
        <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg,#1fd37a,#14b86a)', transition: 'width 0.3s ease' }} />
        </div>
      </div>

      {isMobile && (
        <div style={{ padding: '6px 12px 10px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
            {units.map((u, i) => {
              const isActive = !showFinal && i === unitIdx
              const isCov = !!covered[u.id]
              return (
                <button
                  key={u.id}
                  onClick={() => goToUnit(i)}
                  style={{
                    flexShrink: 0,
                    minWidth: 170,
                    textAlign: 'left',
                    padding: '8px 12px',
                    borderRadius: 12,
                    background: isActive ? 'rgba(31,211,122,0.14)' : 'rgba(255,255,255,0.03)',
                    border: isActive
                      ? '1px solid rgba(31,211,122,0.5)'
                      : isCov
                        ? '1px solid rgba(31,211,122,0.25)'
                        : '1px solid rgba(255,255,255,0.08)',
                    color: '#e6edf7',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 10,
                      color: isCov ? '#1fd37a' : '#94a3b8',
                      textTransform: 'uppercase',
                      letterSpacing: 0.6,
                      fontWeight: 700,
                    }}
                  >
                    {isCov ? <Check size={10} /> : null} {t.unit} {u.number}
                  </span>
                  <div style={{ fontSize: 12, fontWeight: isActive ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {u.title}
                  </div>
                </button>
              )
            })}
            <button
              onClick={() => {
                setShowFinal(true)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              style={{
                flexShrink: 0,
                minWidth: 150,
                textAlign: 'left',
                padding: '8px 12px',
                borderRadius: 12,
                background: showFinal ? 'rgba(251,191,36,0.15)' : 'rgba(255,255,255,0.03)',
                border: showFinal ? '1px solid rgba(251,191,36,0.5)' : '1px solid rgba(255,255,255,0.08)',
                color: '#fbbf24',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 700 }}>{t.finalExam}</span>
              <div style={{ fontSize: 12, fontWeight: 800 }}>🏁</div>
            </button>
          </div>
        </div>
      )}

      <div
        style={{
          flex: 1,
          display: 'flex',
          gap: 20,
          padding: '16px 20px 28px',
          maxWidth: 1280,
          width: '100%',
          margin: '0 auto',
          flexWrap: 'wrap',
        }}
      >
        {!isMobile && (
          <aside
            style={{
              width: 300,
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              padding: '4px 12px 4px 0',
              borderRight: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1.2, textTransform: 'uppercase' }}>{t.visualPathway}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  onClick={() => setOnlyMissing(false)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 999,
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: '1px solid rgba(255,255,255,0.1)',
                    background: !onlyMissing ? '#1fd37a' : 'transparent',
                    color: !onlyMissing ? '#0b1220' : '#94a3b8',
                  }}
                >
                  {t.showAll}
                </button>
                <button
                  onClick={() => setOnlyMissing(true)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 999,
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: '1px solid rgba(255,255,255,0.1)',
                    background: onlyMissing ? '#fbbf24' : 'transparent',
                    color: onlyMissing ? '#0b1220' : '#94a3b8',
                  }}
                >
                  {t.showMissing} ({missingCount})
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', maxHeight: 'calc(100vh - 260px)', paddingRight: 4 }}>
              {visibleUnits.map(({ u, i }) => {
                const isActive = !showFinal && i === unitIdx
                const isCov = !!covered[u.id]
                return (
                  <button
                    key={u.id}
                    onClick={() => goToUnit(i)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: isActive ? 'rgba(31,211,122,0.10)' : 'rgba(255,255,255,0.03)',
                      border: isActive
                        ? '1px solid rgba(31,211,122,0.45)'
                        : isCov
                          ? '1px solid rgba(31,211,122,0.2)'
                          : '1px solid rgba(255,255,255,0.06)',
                      color: '#e6edf7',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        display: 'grid',
                        placeItems: 'center',
                        background: isCov || isActive ? '#1fd37a' : 'rgba(255,255,255,0.06)',
                        color: isCov || isActive ? '#0b1220' : '#94a3b8',
                        fontWeight: 800,
                        fontSize: 11,
                        flexShrink: 0,
                        boxShadow: isActive ? '0 0 0 4px rgba(31,211,122,0.25)' : 'none',
                      }}
                    >
                      {isCov ? <Check size={13} /> : u.number}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: isActive ? 800 : 600,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: 210,
                        }}
                      >
                        {u.title}
                      </div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>{isCov ? t.completed : isActive ? t.active : t.next}</div>
                    </div>
                  </button>
                )
              })}
              <button
                onClick={() => {
                  setShowFinal(true)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 12,
                  marginTop: 6,
                  background: showFinal ? 'rgba(251,191,36,0.15)' : 'rgba(255,255,255,0.03)',
                  border: showFinal ? '1px solid rgba(251,191,36,0.5)' : '1px solid rgba(251,191,36,0.25)',
                  color: '#fbbf24',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontWeight: 800,
                  fontSize: 12.5,
                }}
              >
                <ClipboardCheck size={16} /> {t.finalExam}
              </button>
            </div>
          </aside>
        )}

        <main style={{ flex: 1, minWidth: 0, maxWidth: 860, margin: '0 auto' }}>
          {showFinal ? (
            renderFinalExam()
          ) : unit ? (
            renderUnit(unit)
          ) : (
            <div style={{ padding: 24, borderRadius: 16, background: '#111a2e', border: '1px solid rgba(255,255,255,0.08)', textAlign: 'center' }}>
              <div style={{ fontSize: 14, color: '#94a3b8', marginBottom: 12 }}>{t.allCovered}</div>
              <button
                onClick={() => setOnlyMissing(false)}
                style={{ padding: '10px 16px', borderRadius: 10, background: '#1fd37a', color: '#0b1220', border: 'none', fontWeight: 800, cursor: 'pointer' }}
              >
                {t.showAll}
              </button>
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
            width: isMobile ? 'auto' : 420,
            maxHeight: isMobile ? '65vh' : '74vh',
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
              padding: '10px 14px',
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
                <div style={{ fontSize: 10.5, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {path?.title || title}
                  {unit ? ` · ${unit.title}` : ''}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={() => setChatMode('class')}
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: chatMode === 'class' ? '#1fd37a' : 'transparent',
                  color: chatMode === 'class' ? '#0b1220' : '#94a3b8',
                }}
              >
                {t.classMode}
              </button>
              <button
                onClick={() => setChatMode('general')}
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: chatMode === 'general' ? '#1fd37a' : 'transparent',
                  color: chatMode === 'general' ? '#0b1220' : '#94a3b8',
                }}
              >
                {t.generalMode}
              </button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 180 }}>
            {messages.length === 0 && <div style={{ fontSize: 12.5, color: '#94a3b8', lineHeight: 1.55 }}>{t.askPlaceholder}</div>}
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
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
                }}
              >
                <div>{m.text}</div>
                {m.diagram && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: 10,
                      borderRadius: 10,
                      background: 'rgba(59,130,246,0.10)',
                      border: '1px solid rgba(59,130,246,0.35)',
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#93c5fd', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Network size={13} /> {m.diagram.title || 'Diagram'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      {(m.diagram.nodes || []).map((n: any, j: number) => (
                        <span key={j} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span
                            style={{
                              padding: '5px 9px',
                              borderRadius: 8,
                              background: 'rgba(255,255,255,0.06)',
                              border: '1px solid rgba(255,255,255,0.12)',
                              fontSize: 12,
                            }}
                          >
                            {typeof n === 'string' ? n : n.label || ''}
                          </span>
                          {j < (m.diagram.nodes || []).length - 1 && <span style={{ color: '#64748b' }}>→</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {m.test && Array.isArray(m.test) && m.test.length > 0 && (
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {m.test.map((q: any, j: number) => (
                      <div
                        key={j}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          background: 'rgba(31,211,122,0.06)',
                          border: '1px solid rgba(31,211,122,0.25)',
                        }}
                      >
                        <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                          {j + 1}. {q.question}
                        </div>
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

          <div style={{ display: 'flex', gap: 6, padding: '8px 10px', flexWrap: 'wrap', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            {[
              { label: t.simplify, cmd: 'simplify this unit' },
              { label: t.examples, cmd: 'give me another specific example' },
              { label: t.diagramLabel, cmd: 'give me a diagram' },
              { label: t.unitQuiz, cmd: 'make a test' },
            ].map((s) => (
              <button
                key={s.cmd}
                onClick={() => {
                  setChatInput(s.cmd)
                  setTimeout(() => {
                    void sendChat()
                  }, 0)
                }}
                style={{
                  padding: '5px 10px',
                  borderRadius: 999,
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: 'rgba(31,211,122,0.08)',
                  color: '#86efac',
                  border: '1px solid rgba(31,211,122,0.35)',
                }}
              >
                {s.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendChat()
            }}
            style={{ display: 'flex', gap: 8, padding: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}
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
                background: chatInput.trim() && !chatBusy ? '#1fd37a' : 'rgba(31,211,122,0.3)',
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