// @ts-nocheck
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, LoaderCircle, AlertCircle,
  RotateCcw, Sparkles, Send, Globe, BookOpen,
  MessageCircle, X, Network, ClipboardCheck, Lightbulb,
  HelpCircle, Plus, ListChecks, Zap, Play, Trash2,
  Search, Mic, Home, Upload, User, MoreVertical, Grid3x3, List,
  BookMarked, GraduationCap, FileText, Clock,
} from 'lucide-react'
import type { ApiResult } from '../types'

type Doc = { id: string; file_name: string; ai_course_title?: string; ai_subject?: string; ai_summary?: string; processing_status?: string }
type QuizQ = { question: string; options: string[]; correctIndex: number; feedback: string }
type Diagram = { type?: string; title?: string; nodes?: { id: string; label: string; sub?: string }[]; edges?: { from: string; to: string; label?: string }[] }
type Definition = { term: string; definition?: string; easy?: string; analogy?: string }
type Example = { title?: string; body?: string }
type Extras = {
  explainSimple?: string | null
  hints?: string[]
  extraExamples?: Example[]
  extraQuizzes?: QuizQ[]
  extraDiagrams?: Diagram[]
  extraDeep?: string[]
  analogies?: Record<string, string>
}
type UnitOutline = { id: string; number: number; title: string; description?: string }
type UnitFull = {
  summary?: string
  keyPoints?: string[]
  definitions?: Definition[]
  examples?: Example[]
  formula?: string
  tools?: string[]
  diagram?: Diagram | null
  microDrill?: QuizQ[]
  quiz?: QuizQ[]
  deep?: string
  extras?: Extras
}
type Unit = UnitOutline & UnitFull
type FinalExam = { title?: string; description?: string; mcqs: QuizQ[]; typed: { question: string; answer: string }[] }
type Pathway = { topic: string; title: string; estimatedMinutes?: number; units: Unit[]; finalExam?: FinalExam; hash?: string; language?: string }
type Lang = 'EN' | 'RW' | 'FR'
type ChatMode = 'auto' | 'class' | 'general'

const C = {
  bg: '#0f172a',
  card: '#1a2337',
  card2: '#1e2a44',
  line: 'rgba(255,255,255,0.08)',
  text: '#f1f5f9',
  muted: '#94a3b8',
  green: '#4ade80',
  greenSoft: 'rgba(74,222,128,0.10)',
  amber: '#fbbf24',
  amberSoft: 'rgba(251,191,36,0.10)',
  blue: '#60a5fa',
  blueSoft: 'rgba(96,165,250,0.10)',
  purple: '#a78bfa',
  purpleSoft: 'rgba(167,139,250,0.10)',
  red: '#f87171',
  redSoft: 'rgba(248,113,113,0.10)',
  pink: '#f472b6',
  pinkSoft: 'rgba(244,114,182,0.10)',
  teal: '#2dd4bf',
  tealSoft: 'rgba(45,212,191,0.10)',
}

const CACHE_KEY = (id: string, lang: Lang) => `learnova_vibe_path_v10_${lang}_${id}`
const COVERED_KEY = (id: string, lang: Lang) => `learnova_covered_units_v10_${lang}_${id}`
const SESSION_KEY = 'learnova_vibe_session'

type VibeSession = {
  activeDocId: string | null
  activeGoal: string
  unitIdx: number
  lang: Lang
}

function loadSession(): VibeSession | null {
  try {
    const r = localStorage.getItem(SESSION_KEY)
    if (!r) return null
    const s = JSON.parse(r)
    if (!s || typeof s !== 'object') return null
    return {
      activeDocId: typeof s.activeDocId === 'string' ? s.activeDocId : null,
      activeGoal: typeof s.activeGoal === 'string' ? s.activeGoal : '',
      unitIdx: Number.isFinite(s.unitIdx) ? s.unitIdx : 0,
      lang: (s.lang === 'EN' || s.lang === 'RW' || s.lang === 'FR') ? s.lang : 'EN',
    }
  } catch { return null }
}
function saveSession(s: VibeSession) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)) } catch {}
}
function clearSession() {
  try { localStorage.removeItem(SESSION_KEY) } catch {}
}

function loadCache(id: string, lang: Lang): Pathway | null {
  try {
    const r = localStorage.getItem(CACHE_KEY(id, lang))
    if (!r) return null
    const p = JSON.parse(r) as Pathway
    if (!p || !Array.isArray(p.units) || p.units.length < 2) return null
    return p
  } catch { return null }
}
function saveCache(id: string, lang: Lang, data: Pathway) {
  try { localStorage.setItem(CACHE_KEY(id, lang), JSON.stringify(data)) } catch {}
}
function loadCovered(id: string, lang: Lang): Record<string, boolean> {
  try {
    const r = localStorage.getItem(COVERED_KEY(id, lang))
    return r ? (JSON.parse(r) as Record<string, boolean>) : {}
  } catch { return {} }
}
function saveCovered(id: string, lang: Lang, data: Record<string, boolean>) {
  try { localStorage.setItem(COVERED_KEY(id, lang), JSON.stringify(data)) } catch {}
}

const SUBJECT_STYLE: Record<string, { color: string; soft: string; icon: any }> = {
  excel: { color: C.green, soft: C.greenSoft, icon: FileText },
  odk: { color: C.amber, soft: C.amberSoft, icon: BookOpen },
  ict: { color: C.blue, soft: C.blueSoft, icon: GraduationCap },
  word: { color: C.purple, soft: C.purpleSoft, icon: BookMarked },
  file: { color: C.teal, soft: C.tealSoft, icon: FileText },
  default: { color: C.blue, soft: C.blueSoft, icon: BookOpen },
}
function subjectStyle(subject?: string) {
  const s = (subject || '').toLowerCase()
  if (s.includes('excel')) return SUBJECT_STYLE.excel
  if (s.includes('odk')) return SUBJECT_STYLE.odk
  if (s.includes('ict') || s.includes('comput')) return SUBJECT_STYLE.ict
  if (s.includes('word')) return SUBJECT_STYLE.word
  if (s.includes('file') || s.includes('manage')) return SUBJECT_STYLE.file
  return SUBJECT_STYLE.default
}

const UI: Record<Lang, Record<string, string>> = {
  EN: {
    back: 'Back', greeting: "Hi, I'm Jonathan. What do you want to study today?",
    subGreeting: 'Type a topic, ask a question, or open a document. I will build a school-like course.',
    placeholder: 'e.g. ODK, Physics, Excel 2007…',
    goodMorning: 'Good morning', goodAfternoon: 'Good afternoon', goodEvening: 'Good evening',
    brand: 'VIBE LEARNING',
    buildingOutline: 'Building outline…', analysing: 'Jonathan is reading', designing: 'and finding the chapters…',
    outlineFailed: 'Could not build outline', tryAgain: 'Try again',
    unitLabel: 'Unit', of: 'of', covered: 'Covered', active: 'Active', next: 'Next',
    showAll: 'All', showMissing: 'Missing only', allCovered: 'All units covered',
    sharedBadge: '✓ Shared — from your class', freshBadge: '✓ Fresh — now shared',
    finalExam: 'Final exam', generateFinalExam: 'Generate final exam', buildingExam: 'Building final exam…',
    finalScore: 'Score', typedQuestions: 'Written questions', showAnswer: 'Show answer', submitExam: 'Finish exam',
    prevUnit: 'Previous', nextUnit: 'Next',
    generateUnit: 'Generate this unit', buildingUnit: 'Building this unit…',
    unitNotGenerated: 'This unit has not been generated yet.',
    unitNotGeneratedDesc: 'Tap the button to build the summary, definitions, examples, and quizzes for this unit. It will be saved for your whole class.',
    chipExplainSimple: "Explain like I'm 10", chipDiagram: 'Show diagram', chipHint: 'Hint',
    chipExample: 'Another example', chipTest: 'Test me', chipDeep: 'More depth', chipAnalogy: 'Real-life analogy',
    chipWalk: 'Walk me through it', chipExplainArrows: 'Explain the arrows',
    lblSummary: 'Summary', lblKeyPoints: 'Key points', lblDefinitions: 'Definitions',
    lblExamples: 'Examples', lblFormula: 'Formula', lblTools: 'Tools', lblDiagram: 'Diagram',
    lblMicroDrill: 'Rapid drill', lblQuiz: 'Unit quiz', lblDeep: 'Deep dive',
    explainSimple: 'Simpler version', hints: 'Hint', extraExample: 'Another example', extraQuiz: 'Extra test',
    units: 'Units', addUnit: '+ Add a unit', addUnitPrompt: 'What unit do you want to add?',
    addUnitPlaceholder: 'e.g. ODK Briefcase troubleshooting', addUnitConfirm: 'Add', addUnitCancel: 'Cancel', addingUnit: 'Adding…',
    progress: 'Progress', testMe: 'Test me on this unit', hintMe: 'Hint for this unit', askMe: 'Ask a question',
    askAI: 'Ask Jonathan', classMode: 'In class', generalMode: 'General AI', autoMode: 'Auto', close: 'Close',
    askPlaceholder: 'Ask anything…', thinking: 'Thinking…',
    correct: 'Correct.', wrongHelp: 'Not quite — explanation:',
    noDocs: 'No documents yet. You can still type a topic above.',
    uploadFirst: 'Upload PDF', startCourse: 'Start Course', continueCourse: 'Continue',
    notFound: 'Not in your saved courses — generate a fresh one:',
    generateFree: 'Generate course for',
    needMoreUnits: 'Generate at least 3 units first so the exam has content to test you on.',
    unitPlaceholder: 'Not built yet',
    forThisUnit: 'For this unit',
    classCourses: 'YOUR COURSES',
    classCoursesSub: 'courses available',
    remove: 'Remove', open: 'Open',
    confirmRemove: 'Remove this course from your class list?',
    allTab: 'All', inProgressTab: 'In Progress', completedTab: 'Completed',
    sortRecent: 'Recently opened', listView: 'List view', gridView: 'Grid view',
    notStarted: 'Not started',
    navHome: 'Home', navCourses: 'My Courses', navUpload: 'Upload', navTutor: 'AI Tutor', navProfile: 'Profile',
    searchAria: 'Search your learning…',
    uploadPdf: '+ Upload PDF',
    lessonsSuffix: 'lessons',
    completedPct: 'completed',
  },
  RW: {
    back: 'Subira inyuma', greeting: 'Muraho, ni Jonathan. Ni iki ushaka kwiga uyu munsi?',
    subGreeting: 'Andika ikiganiro, baza ikibazo, cyangwa fungura inyandiko. Nzakubakira isomo rya shuri.',
    placeholder: 'Urugero: ODK, Excel 2007…',
    goodMorning: 'Mwaramutse', goodAfternoon: 'Mwiriwe', goodEvening: 'Mwiruke',
    brand: 'VIBE LEARNING',
    buildingOutline: 'Turakora urutonde rw’ibyici…', analysing: 'Jonathan arasoma', designing: 'kandi arashaka ibyici…',
    outlineFailed: 'Ntibyashobotse gukora urutonde', tryAgain: 'Gerageza ukundi',
    unitLabel: 'Igice', of: 'kuri', covered: 'Byakozwe', active: 'Bikora', next: 'Bikurikira',
    showAll: 'Byose', showMissing: 'Ibisigaye', allCovered: 'Ibyici byose byakozwe',
    sharedBadge: '✓ Byasangiwe — n’ishuri ryawe', freshBadge: '✓ Bishya — byasangiwe',
    finalExam: 'Ikizamini cya nyuma', generateFinalExam: 'Kora ikizamini cya nyuma', buildingExam: 'Turakora ikizamini…',
    finalScore: 'Amanota', typedQuestions: 'Ibibazo byanditse', showAnswer: 'Reba igisubizo', submitExam: 'Rangiza ikizamini',
    prevUnit: 'Gishize', nextUnit: 'Gikurikira',
    generateUnit: 'Kora iki gice', buildingUnit: 'Turakora iki gice…',
    unitNotGenerated: 'Iki gice ntikirakorwa.',
    unitNotGeneratedDesc: 'Kanda kuri buto kugira ngo ubone incamake, ibisobanuro, ingero, n’ibizamini by’iki gice. Bizabitswe ku ishuri ryawe.',
    chipExplainSimple: 'Sobanura nk’umwana', chipDiagram: 'Erekana igishushanyo', chipHint: 'Inama',
    chipExample: 'Urundi rugero', chipTest: 'Ngerageze', chipDeep: 'Ibirenzeho', chipAnalogy: 'Ingero y’ubuzima',
    chipWalk: 'Mbisobanurire', chipExplainArrows: 'Sobanura amashusho',
    lblSummary: 'Incamake', lblKeyPoints: 'Ingingo z’ingenzi', lblDefinitions: 'Ibisobanuro',
    lblExamples: 'Ingero', lblFormula: 'Formula', lblTools: 'Ibikoresho', lblDiagram: 'Igishushanyo',
    lblMicroDrill: 'Imyitozo yihuse', lblQuiz: 'Ikizamini cy’igice', lblDeep: 'Byimbitse',
    explainSimple: 'Incamake yoroshye', hints: 'Inama', extraExample: 'Urundi rugero', extraQuiz: 'Ikizamini cyongeweho',
    units: 'Ibyici', addUnit: '+ Ongeraho igice', addUnitPrompt: 'Ni ikihe gice ushaka kongeraho?',
    addUnitPlaceholder: 'Urugero: ODK Briefcase troubleshooting', addUnitConfirm: 'Ongeraho', addUnitCancel: 'Hagarika', addingUnit: 'Turongeraho…',
    progress: 'Intambwe', testMe: 'Ngerageze kuri iki gice', hintMe: 'Inama y’iki gice', askMe: 'Baza ikibazo',
    askAI: 'Baza Jonathan', classMode: 'Muri class', generalMode: 'AI Rusange', autoMode: 'Auto', close: 'Funga',
    askPlaceholder: 'Baza ikintu cyose…', thinking: 'Aratekereza…',
    correct: 'Byiza.', wrongHelp: 'Si byo — igisobanuro:',
    noDocs: 'Nta nyandiko ufite. Ushobora kwandika ikiganiro hejuru.',
    uploadFirst: 'Ohereza PDF', startCourse: 'Tangira isomo', continueCourse: 'Komeza',
    notFound: 'Ntabwo kiri mu masomo yawe — kora ishisha:',
    generateFree: 'Kora isomo kuri',
    needMoreUnits: 'Banza ukore nibura ibyici 3 kugira ngo ikizamini kigire ibyo kugerageza.',
    unitPlaceholder: 'Ntikirakorwa',
    forThisUnit: 'Kuri iki gice',
    classCourses: 'AMASOMO YAWE',
    classCoursesSub: 'amasomo aboneka',
    remove: 'Kuraho', open: 'Fungura',
    confirmRemove: 'Gukuramo iri somo ku rutonde rw’ishuri ryawe?',
    allTab: 'Byose', inProgressTab: 'Bikomeje', completedTab: 'Byarangiye',
    sortRecent: 'Bishya byafunguwe', listView: 'Urutonde', gridView: 'Amakarita',
    notStarted: 'Ntibitangira',
    navHome: 'Ahabanza', navCourses: 'Amasomo', navUpload: 'Ohereza', navTutor: 'AI Tutor', navProfile: 'Umwirondoro',
    searchAria: 'Shakisha amasomo…',
    uploadPdf: '+ Ohereza PDF',
    lessonsSuffix: 'ibyici',
    completedPct: 'byarangiye',
  },
  FR: {
    back: 'Retour', greeting: "Salut, je suis Jonathan. Qu'est-ce que tu veux étudier ?",
    subGreeting: 'Tape un sujet, pose une question ou ouvre un document. Je construis un cours scolaire.',
    placeholder: 'ex. ODK, Physique, Excel 2007…',
    goodMorning: 'Bonjour', goodAfternoon: 'Bon après-midi', goodEvening: 'Bonsoir',
    brand: 'VIBE LEARNING',
    buildingOutline: 'Construction du plan…', analysing: 'Jonathan lit', designing: 'et trouve les chapitres…',
    outlineFailed: 'Le plan n’a pas pu être créé', tryAgain: 'Réessayer',
    unitLabel: 'Unité', of: 'sur', covered: 'Couvert', active: 'Actif', next: 'Suivant',
    showAll: 'Tout', showMissing: 'Manquants', allCovered: 'Toutes les unités couvertes',
    sharedBadge: '✓ Partagé — de ta classe', freshBadge: '✓ Nouveau — partagé',
    finalExam: 'Examen final', generateFinalExam: 'Générer l’examen final', buildingExam: 'Construction de l’examen…',
    finalScore: 'Score', typedQuestions: 'Questions écrites', showAnswer: 'Voir la réponse', submitExam: 'Terminer l’examen',
    prevUnit: 'Précédent', nextUnit: 'Suivant',
    generateUnit: 'Générer cette unité', buildingUnit: 'Construction de l’unité…',
    unitNotGenerated: 'Cette unité n’a pas encore été générée.',
    unitNotGeneratedDesc: 'Appuie pour générer le résumé, les définitions, les exemples et les quiz de cette unité. Ce sera sauvegardé pour ta classe.',
    chipExplainSimple: 'Explique comme à un enfant', chipDiagram: 'Voir le schéma', chipHint: 'Indice',
    chipExample: 'Un autre exemple', chipTest: 'Teste-moi', chipDeep: 'Plus de profondeur', chipAnalogy: 'Analogie du quotidien',
    chipWalk: 'Explique-moi', chipExplainArrows: 'Explique les flèches',
    lblSummary: 'Résumé', lblKeyPoints: 'Points clés', lblDefinitions: 'Définitions',
    lblExamples: 'Exemples', lblFormula: 'Formule', lblTools: 'Outils', lblDiagram: 'Schéma',
    lblMicroDrill: 'Drill rapide', lblQuiz: 'Quiz de l’unité', lblDeep: 'Approfondissement',
    explainSimple: 'Version plus simple', hints: 'Indice', extraExample: 'Autre exemple', extraQuiz: 'Test supplémentaire',
    units: 'Unités', addUnit: '+ Ajouter une unité', addUnitPrompt: 'Quelle unité veux-tu ajouter ?',
    addUnitPlaceholder: 'ex. ODK Briefcase troubleshooting', addUnitConfirm: 'Ajouter', addUnitCancel: 'Annuler', addingUnit: 'Ajout…',
    progress: 'Progression', testMe: 'Teste-moi sur cette unité', hintMe: 'Indice pour cette unité', askMe: 'Poser une question',
    askAI: 'Demander à Jonathan', classMode: 'En classe', generalMode: 'IA générale', autoMode: 'Auto', close: 'Fermer',
    askPlaceholder: 'Pose une question…', thinking: 'Réflexion…',
    correct: 'Correct.', wrongHelp: 'Pas tout à fait — explication :',
    noDocs: 'Pas encore de documents. Tu peux taper un sujet.',
    uploadFirst: 'Téléverser PDF', startCourse: 'Commencer', continueCourse: 'Continuer',
    notFound: 'Pas dans tes cours — génère un nouveau :',
    generateFree: 'Générer le cours pour',
    needMoreUnits: 'Génère au moins 3 unités pour que l’examen ait du contenu.',
    unitPlaceholder: 'Pas encore construit',
    forThisUnit: 'Pour cette unité',
    classCourses: 'VOS COURS',
    classCoursesSub: 'cours disponibles',
    remove: 'Retirer', open: 'Ouvrir',
    confirmRemove: 'Retirer ce cours de la liste de ta classe ?',
    allTab: 'Tout', inProgressTab: 'En cours', completedTab: 'Terminés',
    sortRecent: 'Récemment ouverts', listView: 'Liste', gridView: 'Grille',
    notStarted: 'Pas commencé',
    navHome: 'Accueil', navCourses: 'Mes cours', navUpload: 'Téléverser', navTutor: 'IA tuteur', navProfile: 'Profil',
    searchAria: 'Rechercher un cours…',
    uploadPdf: '+ Téléverser PDF',
    lessonsSuffix: 'unités',
    completedPct: 'terminé',
  },
}

const DiagramView = ({ diagram, label, onExplain }: { diagram: Diagram; label: string; onExplain?: () => void }) => {
  if (!diagram || !diagram.nodes || diagram.nodes.length === 0) return null
  return (
    <div style={{ padding: 16, borderRadius: 14, background: C.blueSoft, border: `1px solid rgba(96,165,250,0.35)` }}>
      <div style={{ fontSize: 11, color: C.blue, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
        <Network size={13} /> {label}{diagram.title ? `: ${diagram.title}` : ''}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        {diagram.nodes.map((n, i) => (
          <div key={n.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ minWidth: 120, padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.05)', border: `1px solid rgba(96,165,250,0.35)` }}>
              <div style={{ fontSize: 13, fontWeight: 800 }}>{n.label}</div>
              {n.sub && <div style={{ fontSize: 10.5, color: C.muted }}>{n.sub}</div>}
            </div>
            {i < diagram.nodes.length - 1 && <ArrowRight size={14} color="#64748b" />}
          </div>
        ))}
      </div>
      {onExplain && (
        <button onClick={onExplain} style={{ marginTop: 10, padding: '6px 10px', borderRadius: 8, background: 'transparent', color: C.blue, border: `1px solid rgba(96,165,250,0.4)`, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <HelpCircle size={12} /> Explain the arrows
        </button>
      )}
    </div>
  )
}

function Chip({
  icon: Icon, label, color, onClick, busy, done,
}: {
  icon: any; label: string; color: 'green' | 'amber' | 'blue' | 'purple'
  onClick: () => void; busy?: boolean; done?: boolean
}) {
  const map = { green: C.green, amber: C.amber, blue: C.blue, purple: C.purple }
  const soft = { green: C.greenSoft, amber: C.amberSoft, blue: C.blueSoft, purple: C.purpleSoft }
  const c = map[color]
  const s = soft[color]
  if (done) return null
  return (
    <button onClick={onClick} disabled={busy} style={{ padding: '7px 12px', borderRadius: 999, background: s, color: c, border: `1px solid ${c}44`, fontSize: 12, fontWeight: 700, cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {busy ? <LoaderCircle size={12} className="spin" /> : <Icon size={12} />}
      {label}
    </button>
  )
}

function timeGreeting(t: Record<string, string>): string {
  const h = new Date().getHours()
  if (h < 12) return t.goodMorning
  if (h < 18) return t.goodAfternoon
  return t.goodEvening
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
  const [unitIdx, setUnitIdx] = useState(0)
  const [showFinal, setShowFinal] = useState(false)
  const [covered, setCovered] = useState<Record<string, boolean>>({})
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [genError, setGenError] = useState('')
  const [generating, setGenerating] = useState(false)
  const [generatingUnitId, setGeneratingUnitId] = useState<string | null>(null)
  const [generatingExam, setGeneratingExam] = useState(false)
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [sharedOutline, setSharedOutline] = useState(false)
  const [unitShared, setUnitShared] = useState<Record<string, boolean>>({})

  const [showAddUnit, setShowAddUnit] = useState(false)
  const [addUnitPrompt, setAddUnitPrompt] = useState('')
  const [addingUnit, setAddingUnit] = useState(false)

  const [chatOpen, setChatOpen] = useState(false)
  const [chatMode, setChatMode] = useState<ChatMode>('auto')
  const [chatInput, setChatInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string; diagram?: any; test?: any }[]>([])

  const [extrasBusy, setExtrasBusy] = useState<Record<string, boolean>>({})

  // Landing page state
  const [tab, setTab] = useState<'all' | 'inprogress' | 'completed'>('all')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null)

  const isGeneratingRef = useRef(false)
  const hydratedRef = useRef(false)

  useEffect(() => { try { localStorage.setItem('learnova_vibe_lang', lang) } catch {} }, [lang])

  useEffect(() => {
    if (phase !== 'pathway') return
    saveSession({ activeDocId, activeGoal, unitIdx, lang })
  }, [phase, activeDocId, activeGoal, unitIdx, lang])

  useEffect(() => {
    if (!path) return
    const id = activeDocId || `topic_${(activeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
    saveCache(id, lang, path)
  }, [path, activeDocId, activeGoal, lang])

  const loadDocs = useCallback(async () => {
    setLoadingDocs(true); setError('')
    try {
      const res = await api('/api/documents')
      const list = ((res.documents || []) as any[]).filter((d: any) => d.processing_status === 'completed') as Doc[]
      setDocs(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your learning space.')
    } finally { setLoadingDocs(false) }
  }, [api])

  useEffect(() => { void loadDocs() }, [loadDocs])

  const chips = useMemo(() => {
    const seen = new Set<string>(); const out: string[] = []
    for (const d of docs) {
      const s = (d.ai_subject || '').trim()
      if (s && !seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); out.push(s) }
      if (out.length >= 4) break
    }
    return out.length ? out : ['Microsoft Excel', 'ODK Mobile Data', 'ICT Skills', 'Microsoft Word']
  }, [docs])

  const matches = useMemo(() => {
    const q = goal.trim().toLowerCase()
    if (!q) return []
    return docs.filter(d =>
      (d.ai_course_title || '').toLowerCase().includes(q) ||
      (d.ai_subject || '').toLowerCase().includes(q) ||
      (d.file_name || '').toLowerCase().includes(q) ||
      (d.ai_summary || '').toLowerCase().includes(q))
  }, [docs, goal])

  const generateOutline = useCallback(async (d: Doc | null, targetLang: Lang, freeGoal?: string) => {
    if (isGeneratingRef.current) return
    isGeneratingRef.current = true; setGenerating(true); setGenError('')
    try {
      const resp: any = await api('/api/ai/generate-pathway', {
        method: 'POST',
        body: JSON.stringify({ documentId: d?.id, courseId: d?.id, language: targetLang, goal: freeGoal, topic: freeGoal }),
      })
      const raw = resp?.lesson ?? resp
      const unitsRaw = Array.isArray(raw?.units) ? raw.units : []
      if (unitsRaw.length === 0) throw new Error('The AI returned an empty outline.')
      const norm: Pathway = {
        topic: String(raw.topic || freeGoal || d?.ai_course_title || d?.file_name || 'Vibe Learning'),
        title: String(raw.title || freeGoal || d?.ai_course_title || d?.file_name || 'Vibe Learning'),
        estimatedMinutes: Number(raw.estimatedMinutes) || Math.max(8, unitsRaw.length * 3),
        hash: String(resp?.hash || ''),
        language: targetLang,
        units: unitsRaw.map((u: any, i: number) => ({
          id: String(u.id || `u${i + 1}`),
          number: Number.isFinite(u.number) ? u.number : i + 1,
          title: String(u.title || `Unit ${i + 1}`),
          description: String(u.description || u.subtitle || ''),
        })),
      }
      setPath(norm)
      setSharedOutline(!!resp?.cached)
      const id = d?.id || `topic_${(freeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
      saveCache(id, targetLang, norm)
    } catch (e: any) {
      setGenError(e?.message || 'Could not generate outline.')
    } finally { setGenerating(false); isGeneratingRef.current = false }
  }, [api])

  useEffect(() => {
    if (hydratedRef.current) return
    if (loadingDocs) return
    hydratedRef.current = true

    const s = loadSession()
    if (!s) return
    if (!s.activeDocId && !s.activeGoal) return

    if (s.lang && s.lang !== lang) {
      setLang(s.lang)
      hydratedRef.current = false
      return
    }

    if (s.activeDocId) {
      const doc = docs.find(d => d.id === s.activeDocId)
      if (!doc) return
      const cached = loadCache(doc.id, lang)
      if (cached) {
        setActiveDocId(doc.id)
        setActiveGoal('')
        setUnitIdx(Math.min(s.unitIdx, Math.max(0, cached.units.length - 1)))
        setPath(cached)
        setSharedOutline(true)
        setPhase('pathway')
        return
      }
      setActiveDocId(doc.id)
      setActiveGoal('')
      setPhase('pathway')
      void generateOutline(doc, lang)
      return
    }

    if (s.activeGoal) {
      const id = `topic_${s.activeGoal.toLowerCase().replace(/\s+/g, '_')}`
      const cached = loadCache(id, lang)
      if (cached) {
        setActiveGoal(s.activeGoal)
        setUnitIdx(Math.min(s.unitIdx, Math.max(0, cached.units.length - 1)))
        setPath(cached)
        setSharedOutline(true)
        setPhase('pathway')
        return
      }
      setActiveGoal(s.activeGoal)
      setPhase('pathway')
      void generateOutline(null, lang, s.activeGoal)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingDocs, docs, lang])

  const cacheId = activeDocId || `topic_${(activeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
  useEffect(() => { setCovered(loadCovered(cacheId, lang)) }, [cacheId, lang])

  const markCovered = useCallback((unitId: string) => {
    setCovered((prev) => {
      if (prev[unitId]) return prev
      const next = { ...prev, [unitId]: true }
      saveCovered(cacheId, lang, next)
      return next
    })
  }, [cacheId, lang])

  const openDoc = useCallback(async (d: Doc) => {
    setActiveDocId(d.id); setActiveGoal(''); setGoal('')
    setUnitIdx(0); setShowFinal(false); setAnswers({}); setPath(null); setGenError('')
    setMessages([]); setPhase('pathway'); setOnlyMissing(false); setSharedOutline(false)
    setUnitShared({})
    const cached = loadCache(d.id, lang)
    if (cached) { setPath(cached); setSharedOutline(true); return }
    await generateOutline(d, lang)
  }, [lang, generateOutline])

  const openFreeTopic = useCallback(async (topic: string) => {
    const clean = topic.trim(); if (!clean) return
    setActiveDocId(null); setActiveGoal(clean)
    setUnitIdx(0); setShowFinal(false); setAnswers({}); setPath(null); setGenError('')
    setMessages([]); setPhase('pathway'); setOnlyMissing(false); setSharedOutline(false)
    setUnitShared({})
    const id = `topic_${clean.toLowerCase().replace(/\s+/g, '_')}`
    const cached = loadCache(id, lang)
    if (cached) { setPath(cached); setSharedOutline(true); return }
    await generateOutline(null, lang, clean)
  }, [lang, generateOutline])

  const switchLang = useCallback(async (next: Lang) => {
    setLang(next); if (phase !== 'pathway') return
    if (activeDocId) {
      const doc = docs.find(d => d.id === activeDocId); if (!doc) return
      const cached = loadCache(doc.id, next); if (cached) { setPath(cached); setSharedOutline(true); return }
      await generateOutline(doc, next); return
    }
    if (activeGoal) {
      const id = `topic_${activeGoal.toLowerCase().replace(/\s+/g, '_')}`
      const cached = loadCache(id, next); if (cached) { setPath(cached); setSharedOutline(true); return }
      await generateOutline(null, next, activeGoal)
    }
  }, [phase, activeDocId, activeGoal, docs, generateOutline])

  const retryOutline = () => {
    if (activeDocId) { const d = docs.find(x => x.id === activeDocId); if (d) void generateOutline(d, lang) }
    else if (activeGoal) void generateOutline(null, lang, activeGoal)
  }
  const backToSpace = () => {
    setPhase('idle'); setPath(null); setActiveDocId(null); setActiveGoal('')
    setGenError(''); setMessages([]); setSharedOutline(false); setUnitShared({})
    clearSession()
  }

  const removeDoc = async (d: Doc) => {
    const t = UI[lang]
    if (!window.confirm(t.confirmRemove)) return
    try {
      await api(`/api/documents/${d.id}`, { method: 'DELETE' })
      setDocs(prev => prev.filter(x => x.id !== d.id))
      setMenuOpenId(null)
    } catch (e: any) {
      alert(e?.message || 'Could not remove.')
    }
  }

  const units = path?.units || []
  const unit = units[unitIdx] || null
  const busyForUnit = (kind: string, atIdx?: number) => {
    const u = atIdx !== undefined ? units[atIdx] : unit
    const id = (u as any)?.id
    if (!id) return false
    return !!extrasBusy[`${id}::${kind}`]
  }
  const activeDoc = docs.find(d => d.id === activeDocId)

  const visibleUnits = useMemo(() => {
    const all = units.map((u, i) => ({ u, i }))
    if (!onlyMissing) return all
    return all.filter(x => !covered[x.u.id])
  }, [units, covered, onlyMissing])

  const coveredCount = useMemo(() => units.filter(u => covered[u.id]).length, [units, covered])
  const pct = units.length ? Math.round((coveredCount / units.length) * 100) : 0
  const missingCount = units.length - coveredCount

  const setAnswer = (key: string, value: number) => setAnswers(p => ({ ...p, [key]: value }))

  const updateUnit = (idx: number, patch: Partial<Unit>) => {
    setPath(prev => {
      if (!prev) return prev
      const next = { ...prev, units: prev.units.map((u, i) => i === idx ? { ...u, ...patch } : u) }
      const id = activeDocId || `topic_${(activeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
      saveCache(id, lang, next)
      return next
    })
  }

  const goToUnit = (idx: number) => {
    if (idx < 0 || idx >= units.length) return
    setShowFinal(false); setUnitIdx(idx)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    const u = units[idx]
    if (u && u.summary) markCovered(u.id)
  }

  const goPrev = () => { if (showFinal) { setShowFinal(false); return } goToUnit(unitIdx - 1) }
  const goNext = () => {
    if (unit && unit.summary) markCovered(unit.id)
    if (unitIdx + 1 >= units.length) { setShowFinal(true); window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    goToUnit(unitIdx + 1)
  }

  const generateUnit = async (idx: number) => {
    if (!path) return
    const u = units[idx]; if (!u || u.summary) return
    setGeneratingUnitId(u.id)
    try {
      const resp: any = await api('/api/ai/generate-unit', {
        method: 'POST',
        body: JSON.stringify({
          documentId: activeDocId || undefined, language: lang, goal: activeGoal || undefined,
          hash: path.hash, unitId: u.id, unitTitle: u.title, unitDescription: u.description || '', courseTitle: path.title,
        }),
      })
      const full = resp?.unit || {}
      updateUnit(idx, {
        summary: full.summary, keyPoints: full.keyPoints, definitions: full.definitions, examples: full.examples,
        formula: full.formula, tools: full.tools, diagram: full.diagram, microDrill: full.microDrill,
        quiz: full.quiz, deep: full.deep, extras: full.extras,
      })
      setUnitShared(prev => ({ ...prev, [u.id]: !!resp?.cached }))
      markCovered(u.id)
    } catch (e: any) {
      setGenError(e?.message || 'Could not generate this unit.')
    } finally { setGeneratingUnitId(null) }
  }

  const generateExam = async () => {
    if (!path) return
    const readyCount = units.filter(u => u.summary).length
    if (readyCount < 3) { setGenError(UI[lang].needMoreUnits); return }
    setGeneratingExam(true); setGenError('')
    try {
      const resp: any = await api('/api/ai/generate-exam', {
        method: 'POST',
        body: JSON.stringify({
          documentId: activeDocId || undefined, language: lang, goal: activeGoal || undefined,
          hash: path.hash, courseTitle: path.title,
          unitTitles: units.map(u => u.title), unitSummaries: units.map(u => u.summary || ''),
        }),
      })
      const exam = resp?.exam || { mcqs: [], typed: [] }
      setPath(prev => {
        if (!prev) return prev
        const next = { ...prev, finalExam: exam }
        const id = activeDocId || `topic_${(activeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
        saveCache(id, lang, next)
        return next
      })
    } catch (e: any) {
      setGenError(e?.message || 'Could not generate final exam.')
    } finally { setGeneratingExam(false) }
  }

  const addToUnit = async (kind: string, unitAtIdx = unitIdx) => {
    if (!path) return
    const u = units[unitAtIdx]; if (!u) return
    const busyKey = `${u.id}::${kind}`
    setExtrasBusy(prev => ({ ...prev, [busyKey]: true }))
    try {
      const resp: any = await api('/api/ai/add-to-unit', {
        method: 'POST',
        body: JSON.stringify({
          documentId: activeDocId || undefined, language: lang, goal: activeGoal || undefined,
          hash: path.hash, unitId: u.id, unitTitle: u.title, unitSummary: u.summary || '', kind,
        }),
      })
      const result = resp?.result || {}
      const extras = { ...(u.extras || {}) }
      if (kind === 'diagram' && result.diagram) extras.extraDiagrams = [...(extras.extraDiagrams || []), result.diagram]
      else if (kind === 'test' && Array.isArray(result.mcqs)) extras.extraQuizzes = [...(extras.extraQuizzes || []), ...result.mcqs]
      else if (kind === 'example' && result.example) extras.extraExamples = [...(extras.extraExamples || []), result.example]
      else if (kind === 'hint' && result.hint) extras.hints = [...(extras.hints || []), result.hint]
      else if (kind === 'explain-simple' && result.explainSimple) extras.explainSimple = result.explainSimple
      else if (kind === 'analogy' && result.analogy) extras.analogies = { ...(extras.analogies || {}), main: result.analogy }
      else if (kind === 'deep' && result.deep) extras.extraDeep = [...(extras.extraDeep || []), result.deep]
      updateUnit(unitAtIdx, { extras })
    } catch (e: any) {
      setGenError(e?.message || 'Could not add this.')
    } finally {
      setExtrasBusy(prev => { const p = { ...prev }; delete p[busyKey]; return p })
    }
  }

  const handleAddUnit = async () => {
    const p = addUnitPrompt.trim(); if (!p || !path) return
    setAddingUnit(true)
    try {
      const resp: any = await api('/api/ai/add-unit', {
        method: 'POST',
        body: JSON.stringify({
          documentId: activeDocId || undefined, language: lang, hash: path.hash, prompt: p,
          existingTitles: units.map(u => u.title), courseTitle: path.title, goal: activeGoal || undefined,
        }),
      })
      const nu = resp?.unit
      if (nu?.title) {
        const newUnit: Unit = { id: `u${units.length + 1}`, number: units.length + 1, title: nu.title, description: nu.description || '' }
        setPath(prev => {
          if (!prev) return prev
          const next = { ...prev, units: [...prev.units, newUnit] }
          const id = activeDocId || `topic_${(activeGoal || 'free').toLowerCase().replace(/\s+/g, '_')}`
          saveCache(id, lang, next)
          return next
        })
        setAddUnitPrompt(''); setShowAddUnit(false); setUnitIdx(units.length)
      }
    } catch (e: any) {
      setGenError(e?.message || 'Could not add unit.')
    } finally { setAddingUnit(false) }
  }

  const sendChat = async () => {
    const q = chatInput.trim(); if (!q || chatBusy) return
    setChatInput(''); setMessages(m => [...m, { role: 'user', text: q }]); setChatBusy(true)
    try {
      const mode = chatMode
      if (mode === 'general') {
        const res: any = await api('/api/ai/chat-general', { method: 'POST', body: JSON.stringify({ message: q, lang }) })
        setMessages(m => [...m, { role: 'ai', text: res?.reply || '…' }]); return
      }
      const res: any = await api('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: q, documentId: activeDocId || undefined,
          chatMode: mode,
          sessionContext: {
            scope: mode === 'auto' ? 'auto' : 'class',
            courseTitle: path?.title || activeGoal || activeDoc?.ai_course_title || '',
            unitIndex: unitIdx, unit: unit || {}, lang,
          },
        }),
      })
      setMessages(m => [...m, { role: 'ai', text: res?.reply || '…' }])
    } catch (e: any) {
      setMessages(m => [...m, { role: 'ai', text: e?.message || 'Chat failed.' }])
    } finally { setChatBusy(false) }
  }

  const t = UI[lang]

  if (loadingDocs) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: C.bg, color: C.green }}><LoaderCircle className="spin" size={32} /></div>

  if (error) return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: C.bg, color: C.text }}>
      <div style={{ textAlign: 'center', maxWidth: 460 }}>
        <AlertCircle size={40} color={C.red} style={{ marginBottom: 12 }} />
        <h2 style={{ margin: '0 0 8px' }}>Could not load Vibe Learning</h2>
        <p style={{ color: C.muted, marginBottom: 20 }}>{error}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button onClick={() => void loadDocs()} style={{ padding: '10px 16px', borderRadius: 10, background: 'transparent', color: C.text, border: `1px solid ${C.line}`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}><RotateCcw size={14} /> Retry</button>
          <button onClick={() => navigate('/documents')} style={{ padding: '10px 16px', borderRadius: 10, background: C.green, color: '#0b1220', border: 'none', fontWeight: 800, cursor: 'pointer' }}>Open Documents</button>
        </div>
      </div>
    </div>
  )

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 900

  /* ================= IDLE / PROFESSIONAL CLASS LANDING ================= */
  if (phase === 'idle') {
    const allDocs = docs
    const totalCount = allDocs.length
    const visibleDocs = allDocs.filter(d => {
      const key = `learnova_covered_units_v10_${lang}_${d.id}`
      let cov = 0, tot = 0
      try {
        const r = localStorage.getItem(key)
        const c = r ? JSON.parse(r) : {}
        cov = Object.values(c).filter(Boolean).length
      } catch {}
      const courseKey = CACHE_KEY(d.id, lang)
      try {
        const p = JSON.parse(localStorage.getItem(courseKey) || 'null')
        tot = Array.isArray(p?.units) ? p.units.length : 0
      } catch {}
      const progress = tot ? cov / tot : 0
      if (tab === 'inprogress') return progress > 0 && progress < 1
      if (tab === 'completed') return progress >= 1
      return true
    })
    const filteredBySearch = goal.trim()
      ? visibleDocs.filter(d => matches.includes(d))
      : visibleDocs

    return (
      <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, padding: isMobile ? '18px 14px 90px' : '28px 36px', maxWidth: 1280, width: '100%', margin: '0 auto' }}>
          {/* Top bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: isMobile ? 18 : 26 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 30, height: 30, borderRadius: 9, background: C.green, display: 'grid', placeItems: 'center', color: '#0b1220', fontWeight: 800, fontSize: 12 }}>VL</div>
              <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 1.2, color: C.green }}>{t.brand}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: 4, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}` }}>
                <Globe size={13} color={C.muted} />
                {(['EN', 'RW', 'FR'] as Lang[]).map(l => (
                  <button key={l} onClick={() => setLang(l)} style={{ padding: '4px 9px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 10.5, fontWeight: 800, background: lang === l ? C.green : 'transparent', color: lang === l ? '#0b1220' : C.muted }}>{l}</button>
                ))}
              </div>
              <div style={{ width: 34, height: 34, borderRadius: 999, background: C.purpleSoft, border: `1px solid ${C.purple}55`, display: 'grid', placeItems: 'center', color: C.purple, fontWeight: 800, fontSize: 12 }}>
                <User size={16} />
              </div>
            </div>
          </div>

          {/* Greeting */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 4 }}>{timeGreeting(t)} 👋</div>
            <h1 style={{ fontSize: isMobile ? 24 : 'clamp(26px, 3vw, 36px)', fontWeight: 800, letterSpacing: '-0.6px', margin: '0 0 6px', lineHeight: 1.15 }}>{t.greeting}</h1>
            <p style={{ color: C.muted, fontSize: 13.5, margin: 0 }}>{t.subGreeting}</p>
          </div>

          {/* Search */}
          <form onSubmit={e => { e.preventDefault(); const q = goal.trim(); if (!q) return; if (matches.length) void openDoc(matches[0]); else void openFreeTopic(q) }}
            style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 10px 10px 16px', borderRadius: 16, background: C.card, border: `1px solid ${C.line}`, marginBottom: 14 }}>
            <Search size={17} color={C.muted} />
            <input value={goal} onChange={e => setGoal(e.target.value)} placeholder={t.placeholder}
              style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', color: C.text, fontSize: 14.5, padding: '6px 0' }} />
            <Mic size={16} color={C.muted} />
            <button type="submit" disabled={!goal.trim()} style={{ width: 40, height: 40, borderRadius: 11, background: goal.trim() ? C.green : 'rgba(74,222,128,0.3)', color: '#0b1220', border: 'none', display: 'grid', placeItems: 'center', cursor: goal.trim() ? 'pointer' : 'not-allowed' }}>
              <Send size={15} />
            </button>
          </form>

          {/* Chips + Upload */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 22 }}>
            {chips.map(c => (
              <button key={c} onClick={() => setGoal(c)} style={{ padding: '8px 13px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: `1px solid ${C.line}`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {c}
              </button>
            ))}
            <button onClick={() => navigate('/documents')} style={{ padding: '8px 13px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, background: C.greenSoft, color: C.green, border: `1px solid ${C.green}55`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Upload size={13} /> {t.uploadPdf}
            </button>
          </div>

          {/* Search result / generation prompt */}
          {goal.trim() && matches.length === 0 && (
            <div style={{ marginBottom: 22, padding: 16, borderRadius: 14, background: C.amberSoft, border: `1px solid ${C.amber}44` }}>
              <div style={{ fontSize: 13, color: C.amber, fontWeight: 700, marginBottom: 10 }}>{t.notFound}</div>
              <button onClick={() => void openFreeTopic(goal)} style={{ padding: '11px 16px', borderRadius: 11, background: C.green, color: '#0b1220', border: 'none', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {t.generateFree}: "{goal.trim()}" <ArrowRight size={15} />
              </button>
            </div>
          )}

          {/* YOUR COURSES */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 11, color: C.muted, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 800 }}>{t.classCourses}</div>
              <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>{totalCount} {t.classCoursesSub}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {([
                  { id: 'all', label: t.allTab },
                  { id: 'inprogress', label: t.inProgressTab },
                  { id: 'completed', label: t.completedTab },
                ] as const).map(x => (
                  <button key={x.id} onClick={() => setTab(x.id)} style={{ padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 800, cursor: 'pointer', border: `1px solid ${C.line}`, background: tab === x.id ? C.green : 'transparent', color: tab === x.id ? '#0b1220' : C.muted }}>
                    {x.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}` }}>
                <button onClick={() => setView('grid')} title={t.gridView} style={{ padding: 6, borderRadius: 6, border: 'none', cursor: 'pointer', background: view === 'grid' ? C.green : 'transparent', color: view === 'grid' ? '#0b1220' : C.muted }}><Grid3x3 size={14} /></button>
                <button onClick={() => setView('list')} title={t.listView} style={{ padding: 6, borderRadius: 6, border: 'none', cursor: 'pointer', background: view === 'list' ? C.green : 'transparent', color: view === 'list' ? '#0b1220' : C.muted }}><List size={14} /></button>
              </div>
            </div>
          </div>

          {docs.length === 0 && (
            <div style={{ padding: 22, borderRadius: 16, background: C.card, border: `1px dashed ${C.line}`, textAlign: 'center', marginTop: 12 }}>
              <FileText size={28} color={C.muted} style={{ marginBottom: 10 }} />
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>{t.noDocs}</div>
              <button onClick={() => navigate('/documents')} style={{ padding: '11px 18px', borderRadius: 11, background: C.green, color: '#0b1220', border: 'none', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <Upload size={15} /> {t.uploadFirst}
              </button>
            </div>
          )}

          {/* Course cards */}
          {filteredBySearch.length > 0 && (
            <div style={{
              display: view === 'grid' ? 'grid' : 'flex',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(300px, 1fr))',
              flexDirection: 'column',
              gap: 14, marginTop: 8,
            }}>
              {filteredBySearch.map(d => {
                const st = subjectStyle(d.ai_subject)
                const Icon = st.icon
                const courseKey = CACHE_KEY(d.id, lang)
                const covKey = COVERED_KEY(d.id, lang)
                let unitsTotal = 0, coveredUnits = 0, hasCache = false
                try {
                  const p = JSON.parse(localStorage.getItem(courseKey) || 'null')
                  unitsTotal = Array.isArray(p?.units) ? p.units.length : 0
                  hasCache = !!p
                  const c = JSON.parse(localStorage.getItem(covKey) || '{}')
                  coveredUnits = Object.values(c).filter(Boolean).length
                } catch {}
                const prog = unitsTotal ? Math.round((coveredUnits / unitsTotal) * 100) : 0
                const started = coveredUnits > 0
                const menuOpen = menuOpenId === d.id
                return (
                  <div key={d.id} style={{ position: 'relative', borderRadius: 18, background: C.card, border: `1px solid ${C.line}`, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <div style={{ width: 42, height: 42, borderRadius: 12, background: st.soft, border: `1px solid ${st.color}55`, display: 'grid', placeItems: 'center', color: st.color, flexShrink: 0 }}>
                          <Icon size={20} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 14.5, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.ai_course_title || d.file_name}</div>
                          <div style={{ fontSize: 11.5, color: C.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.ai_subject || 'General'}</div>
                        </div>
                      </div>
                      <button onClick={() => setMenuOpenId(menuOpen ? null : d.id)} style={{ padding: 6, borderRadius: 8, background: 'transparent', color: C.muted, border: 'none', cursor: 'pointer' }}>
                        <MoreVertical size={16} />
                      </button>
                    </div>

                    {menuOpen && (
                      <div style={{ position: 'absolute', top: 52, right: 14, zIndex: 30, minWidth: 160, borderRadius: 12, background: C.card2, border: `1px solid ${C.line}`, boxShadow: '0 12px 30px rgba(0,0,0,0.4)', overflow: 'hidden' }}>
                        <button onClick={() => { setMenuOpenId(null); void openDoc(d) }} style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'transparent', border: 'none', color: C.text, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Play size={14} /> {t.open}
                        </button>
                        <button onClick={() => void removeDoc(d)} style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'transparent', border: 'none', color: C.red, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, borderTop: `1px solid ${C.line}` }}>
                          <Trash2 size={14} /> {t.remove}
                        </button>
                      </div>
                    )}

                    <div>
                      <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                        <div style={{ width: `${prog}%`, height: '100%', background: `linear-gradient(90deg,${st.color},${C.green})` }} />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                        <span style={{ fontSize: 11.5, color: C.muted }}>
                          {hasCache
                            ? `${prog}% ${t.completedPct} (${coveredUnits}/${unitsTotal} ${t.lessonsSuffix})`
                            : t.notStarted}
                        </span>
                        <button onClick={() => void openDoc(d)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: 'transparent', border: 'none', color: C.green, fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}>
                          {started ? t.continueCourse : t.startCourse} <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {goal.trim() && filteredBySearch.length === 0 && matches.length === 0 && (
            <div style={{ marginTop: 14, fontSize: 12.5, color: C.muted }}>{t.notFound}</div>
          )}
        </div>

        {/* Mobile bottom tab bar */}
        {isMobile && (
          <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', background: C.card, borderTop: `1px solid ${C.line}`, padding: '8px 4px 10px' }}>
            {[
              { icon: Home, label: t.navHome, action: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
              { icon: BookMarked, label: t.navCourses, action: () => {} },
              { icon: Upload, label: t.navUpload, action: () => navigate('/documents') },
              { icon: MessageCircle, label: t.navTutor, action: () => setChatOpen(true) },
              { icon: User, label: t.navProfile, action: () => navigate('/dashboard') },
            ].map((item, i) => {
              const Icon = item.icon
              return (
                <button key={i} onClick={item.action} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, background: 'transparent', border: 'none', color: i === 0 ? C.green : C.muted, fontSize: 10, fontWeight: 700, cursor: 'pointer' }}>
                  <Icon size={18} /> {item.label}
                </button>
              )
            })}
          </div>
        )}

        {/* Chat on landing page */}
        {chatOpen && (
          <div style={
            isMobile
              ? { position: 'fixed', left: 0, right: 0, bottom: 62, height: '48vh', zIndex: 60, background: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTop: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', boxShadow: '0 -12px 40px rgba(0,0,0,0.5)' }
              : { position: 'fixed', top: 0, right: 0, bottom: 0, width: 380, background: C.card, borderLeft: `1px solid ${C.line}`, zIndex: 60, display: 'flex', flexDirection: 'column', boxShadow: '0 0 40px rgba(0,0,0,0.5)' }
          }>
            <div style={{ padding: '12px 14px', borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MessageCircle size={16} color={C.green} />
                <div style={{ fontSize: 13, fontWeight: 800 }}>{t.askAI}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                {(['auto', 'class', 'general'] as ChatMode[]).map(m => (
                  <button key={m} onClick={() => setChatMode(m)} style={{ padding: '4px 9px', borderRadius: 8, fontSize: 10.5, fontWeight: 800, cursor: 'pointer', border: `1px solid ${C.line}`, background: chatMode === m ? C.green : 'transparent', color: chatMode === m ? '#0b1220' : C.muted }}>
                    {m === 'auto' ? t.autoMode : m === 'class' ? t.classMode : t.generalMode}
                  </button>
                ))}
                <button onClick={() => setChatOpen(false)} style={{ padding: '5px 7px', borderRadius: 8, background: 'transparent', color: C.muted, border: `1px solid ${C.line}`, cursor: 'pointer' }}><X size={14} /></button>
              </div>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {messages.length === 0 && <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.55 }}>{t.askPlaceholder}</div>}
              {messages.map((m, i) => (
                <div key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', padding: '10px 12px', borderRadius: 12, background: m.role === 'user' ? C.greenSoft : 'rgba(255,255,255,0.05)', border: m.role === 'user' ? `1px solid ${C.green}55` : `1px solid ${C.line}`, fontSize: 13, lineHeight: 1.55, color: C.text, whiteSpace: 'pre-wrap' }}>
                  {m.text}
                </div>
              ))}
              {chatBusy && <div style={{ alignSelf: 'flex-start', fontSize: 12, color: C.muted, display: 'flex', alignItems: 'center', gap: 6 }}><LoaderCircle size={13} className="spin" /> {t.thinking}</div>}
            </div>
            <form onSubmit={e => { e.preventDefault(); void sendChat() }} style={{ display: 'flex', gap: 8, padding: 10, borderTop: `1px solid ${C.line}` }}>
              <input value={chatInput} onChange={e => setChatInput(e.target.value)} placeholder={t.askPlaceholder} style={{ flex: 1, border: 'none', outline: 'none', background: 'rgba(255,255,255,0.04)', color: C.text, padding: '10px 12px', borderRadius: 10, fontSize: 13 }} />
              <button type="submit" disabled={!chatInput.trim() || chatBusy} style={{ width: 40, height: 40, borderRadius: 10, background: chatInput.trim() && !chatBusy ? C.green : 'rgba(74,222,128,0.3)', color: '#0b1220', border: 'none', display: 'grid', placeItems: 'center', cursor: chatInput.trim() && !chatBusy ? 'pointer' : 'not-allowed' }}><Send size={15} /></button>
            </form>
          </div>
        )}
        {!chatOpen && (
          <button onClick={() => setChatOpen(true)} style={{ position: 'fixed', right: 20, bottom: isMobile ? 84 : 20, zIndex: 40, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderRadius: 999, background: C.green, color: '#0b1220', border: 'none', fontWeight: 800, fontSize: 13, cursor: 'pointer', boxShadow: '0 8px 24px rgba(74,222,128,0.35)' }}>
            <MessageCircle size={16} /> {t.askAI}
          </button>
        )}
      </div>
    )
  }

  /* ================= PATHWAY VIEW (UNCHANGED FROM v10.2) ================= */
  const title = path?.title || activeDoc?.ai_course_title || activeDoc?.file_name || activeGoal || 'Vibe Learning'
  const topicLabel = activeDoc?.ai_subject || activeGoal || path?.topic || 'General'

  if (!path && generating) return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: `1px solid ${C.line}` }}>
        <button onClick={backToSpace} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: `1px solid ${C.line}`, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}><ArrowLeft size={16} /> {t.back}</button>
        <div style={{ fontSize: 13, fontWeight: 800 }}>{t.buildingOutline}</div>
      </header>
      <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 20 }}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <LoaderCircle size={48} className="spin" color={C.green} />
          <div style={{ fontSize: 14, color: C.muted, marginTop: 16, lineHeight: 1.5 }}>{t.analysing} "{title}"<br />{t.designing}</div>
        </div>
      </div>
    </div>
  )

  if (!path && genError) return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ textAlign: 'center', maxWidth: 460 }}>
        <AlertCircle size={40} color={C.red} style={{ marginBottom: 12 }} />
        <h2 style={{ margin: '0 0 8px' }}>{t.outlineFailed}</h2>
        <p style={{ color: C.muted, marginBottom: 20 }}>{genError}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button onClick={backToSpace} style={{ padding: '10px 16px', borderRadius: 10, background: 'transparent', color: C.text, border: `1px solid ${C.line}`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}><ArrowLeft size={14} /> {t.back}</button>
          <button onClick={retryOutline} style={{ padding: '10px 16px', borderRadius: 10, background: C.green, color: '#0b1220', border: 'none', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}><RotateCcw size={14} /> {t.tryAgain}</button>
        </div>
      </div>
    </div>
  )

  const renderQuiz = (q: QuizQ, key: string, idx: number) => {
    const chosen = answers[key]
    const isRight = chosen === q.correctIndex
    const isWrong = chosen !== undefined && !isRight
    return (
      <div key={key} style={{ marginTop: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>{idx + 1}. {q.question}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {q.options.map((opt, i) => {
            const chosenThis = chosen === i
            const correct = i === q.correctIndex
            const showCorrect = chosen !== undefined && correct && (chosenThis || isWrong)
            const showWrong = chosenThis && !correct
            return (
              <button key={i} onClick={() => setAnswer(key, i)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 13px', borderRadius: 10, background: showCorrect ? C.greenSoft : showWrong ? C.redSoft : 'rgba(255,255,255,0.03)', border: showCorrect ? `1px solid ${C.green}` : showWrong ? `1px solid ${C.red}` : `1px solid ${C.line}`, color: C.text, textAlign: 'left', cursor: 'pointer', fontSize: 13.5 }}>
                <span style={{ width: 24, height: 24, borderRadius: 7, display: 'grid', placeItems: 'center', background: showCorrect ? C.green : showWrong ? C.red : 'rgba(255,255,255,0.08)', color: showCorrect || showWrong ? '#0b1220' : C.muted, fontWeight: 800, fontSize: 11 }}>
                  {showCorrect ? <Check size={13} /> : String.fromCharCode(65 + i)}
                </span>
                <span>{opt}</span>
              </button>
            )
          })}
        </div>
        {chosen !== undefined && (
          <div style={{ marginTop: 8, padding: '10px 12px', borderRadius: 10, background: isRight ? C.greenSoft : C.redSoft, border: isRight ? `1px solid rgba(74,222,128,0.3)` : `1px solid rgba(248,113,113,0.3)`, color: '#cbd5e1', fontSize: 12.5 }}>
            <div style={{ color: isRight ? C.green : C.red, fontWeight: 800, marginBottom: 4 }}>{isRight ? '✓ ' + t.correct : '✗ ' + t.wrongHelp}</div>
            <div>{q.feedback}</div>
          </div>
        )}
      </div>
    )
  }

  const renderFinalExam = () => {
    const fe = path?.finalExam
    if (!fe || (!fe.mcqs?.length && !fe.typed?.length)) {
      return (
        <div style={{ borderRadius: 20, background: C.card, border: `1px solid ${C.line}`, padding: 24, textAlign: 'center' }}>
          <ClipboardCheck size={32} color={C.amber} style={{ marginBottom: 12 }} />
          <h2 style={{ margin: '0 0 6px' }}>{t.finalExam}</h2>
          <p style={{ color: C.muted, marginBottom: 18, fontSize: 13.5 }}>Build a final exam covering all units in this course. Shared with your class.</p>
          {genError && <div style={{ marginBottom: 14, padding: '10px 12px', borderRadius: 10, background: C.amberSoft, border: `1px solid ${C.amber}44`, color: C.amber, fontSize: 12.5, fontWeight: 700 }}>{genError}</div>}
          <button onClick={generateExam} disabled={generatingExam} style={{ padding: '12px 20px', borderRadius: 12, background: C.green, color: '#0b1220', border: 'none', fontWeight: 800, cursor: generatingExam ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {generatingExam ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
            {generatingExam ? t.buildingExam : t.generateFinalExam}
          </button>
        </div>
      )
    }
    const totalMcq = fe.mcqs.length
    const correctCount = fe.mcqs.reduce((sum, q, i) => sum + (answers[`final-${i}`] === q.correctIndex ? 1 : 0), 0)
    return (
      <div style={{ borderRadius: 20, background: C.card, border: `1px solid ${C.line}`, padding: isMobile ? 18 : 26 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <ClipboardCheck size={18} color={C.amber} />
          <span style={{ fontSize: 11, color: C.muted, letterSpacing: 0.6, textTransform: 'uppercase', fontWeight: 800 }}>{t.finalExam}</span>
        </div>
        <h1 style={{ fontSize: isMobile ? 21 : 26, fontWeight: 800, margin: '0 0 6px' }}>{fe.title || t.finalExam}</h1>
        {fe.description && <p style={{ fontSize: 13.5, color: C.muted, margin: '0 0 18px' }}>{fe.description}</p>}
        {fe.mcqs.length > 0 && <div style={{ marginBottom: 18 }}>{fe.mcqs.map((q, i) => renderQuiz(q, `final-${i}`, i))}</div>}
        {fe.typed.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 11, color: C.muted, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 800, marginBottom: 8 }}>{t.typedQuestions}</div>
            {fe.typed.map((q, i) => (
              <div key={i} style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: `1px solid ${C.line}` }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 6 }}>{i + 1}. {q.question}</div>
                <details>
                  <summary style={{ fontSize: 12, color: C.green, cursor: 'pointer', fontWeight: 700 }}>{t.showAnswer}</summary>
                  <div style={{ marginTop: 8, fontSize: 13, color: '#cbd5e1', lineHeight: 1.55 }}>{q.answer}</div>
                </details>
              </div>
            ))}
          </div>
        )}
        {totalMcq > 0 && (
          <div style={{ padding: '12px 14px', borderRadius: 12, background: C.amberSoft, border: `1px solid rgba(251,191,36,0.3)`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.amber }}>{t.finalScore}: {correctCount}/{totalMcq} ({Math.round((correctCount / totalMcq) * 100)}%)</div>
            <div style={{ fontSize: 11.5, color: C.muted }}>{t.covered} {coveredCount}/{units.length}</div>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingTop: 18, borderTop: `1px solid ${C.line}` }}>
          <button onClick={goPrev} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', color: C.text, border: `1px solid ${C.line}`, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}><ArrowLeft size={15} /> {t.prevUnit}</button>
          <button onClick={backToSpace} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 22px', borderRadius: 12, background: C.green, color: '#0b1220', border: 'none', cursor: 'pointer', fontSize: 13.5, fontWeight: 800 }}>{t.submitExam} <ArrowRight size={15} /></button>
        </div>
      </div>
    )
  }

  const renderUnit = (u: Unit) => {
    const idx = unitIdx
    const uAny = u as any
    const ex: Extras = uAny.extras || {}
    const chipDone = (kind: string): boolean => {
      if (kind === 'explain-simple') return !!ex.explainSimple
      if (kind === 'hint') return (ex.hints || []).length > 0
      if (kind === 'example') return (ex.extraExamples || []).length > 0
      if (kind === 'test') return (ex.extraQuizzes || []).length > 0
      if (kind === 'diagram') return (ex.extraDiagrams || []).length > 0
      if (kind === 'deep') return (ex.extraDeep || []).length > 0
      if (kind === 'analogy') return !!(ex.analogies || {}).main
      return false
    }
    const busyFor = (kind: string) => busyForUnit(kind, idx)

    if (!uAny.summary) {
      const busy = generatingUnitId === u.id
      return (
        <div style={{ borderRadius: 20, background: C.card, border: `1px solid ${C.line}`, padding: isMobile ? 20 : 28 }}>
          <div style={{ fontSize: 11, color: C.muted, letterSpacing: 0.6, textTransform: 'uppercase', fontWeight: 800, marginBottom: 8 }}>{t.unitLabel} {u.number} {t.of} {units.length}</div>
          <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 800, margin: '0 0 8px' }}>{u.number}. {u.title}</h1>
          {u.description && <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.6, margin: '0 0 22px' }}>{u.description}</p>}
          <div style={{ padding: 20, borderRadius: 16, background: C.amberSoft, border: `1px solid rgba(251,191,36,0.35)` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: C.amber, marginBottom: 8 }}>
              <Lightbulb size={15} /> {t.unitNotGenerated}
            </div>
            <p style={{ fontSize: 13.5, color: '#fde68a', lineHeight: 1.55, margin: '0 0 14px' }}>{t.unitNotGeneratedDesc}</p>
            <button onClick={() => generateUnit(idx)} disabled={busy} style={{ padding: '12px 20px', borderRadius: 12, background: C.green, color: '#0b1220', border: 'none', fontWeight: 800, cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
              {busy ? <LoaderCircle size={15} className="spin" /> : <Zap size={15} />}
              {busy ? t.buildingUnit : t.generateUnit}
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 16, paddingTop: 16, borderTop: `1px solid ${C.line}` }}>
            <button onClick={goPrev} disabled={idx === 0} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', color: idx === 0 ? '#475569' : C.text, border: `1px solid ${C.line}`, cursor: idx === 0 ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 700 }}>
              <ArrowLeft size={15} /> {t.prevUnit}
            </button>
            <button onClick={goNext} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 22px', borderRadius: 12, background: C.green, color: '#0b1220', border: 'none', cursor: 'pointer', fontSize: 13.5, fontWeight: 800 }}>
              {idx + 1 >= units.length ? t.finalExam : `${t.nextUnit}: ${units[idx + 1]?.title || ''}`} <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )
    }

    const shared = unitShared[u.id]
    return (
      <div style={{ borderRadius: 20, background: C.card, border: `1px solid ${C.line}`, padding: isMobile ? 18 : 26 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 10.5, color: C.muted, letterSpacing: 0.6, textTransform: 'uppercase', fontWeight: 800 }}>{t.unitLabel} {u.number} {t.of} {units.length}</span>
          {covered[u.id] && (
            <span style={{ fontSize: 10.5, color: C.green, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Check size={11} /> {t.covered}</span>
          )}
          {shared !== undefined && (
            <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 999, fontWeight: 800, background: shared ? C.greenSoft : C.amberSoft, color: shared ? C.green : C.amber, border: shared ? `1px solid ${C.green}44` : `1px solid ${C.amber}44` }}>
              {shared ? t.sharedBadge : t.freshBadge}
            </span>
          )}
        </div>
        <h1 style={{ fontSize: isMobile ? 22 : 28, fontWeight: 800, margin: '0 0 20px', letterSpacing: '-0.3px' }}>{u.number}. {u.title}</h1>

        {uAny.summary && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.blueSoft, border: `1px solid rgba(96,165,250,0.28)` }}>
            <div style={{ fontSize: 10.5, color: C.blue, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 8 }}>{t.lblSummary}</div>
            <div style={{ fontSize: 15, color: '#dbeafe', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{uAny.summary}</div>
            {ex.explainSimple && (
              <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}` }}>
                <div style={{ fontSize: 10.5, color: C.green, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 }}>{t.explainSimple}</div>
                <div style={{ fontSize: 13.5, color: '#d1fae5', lineHeight: 1.6 }}>{ex.explainSimple}</div>
              </div>
            )}
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Chip icon={Lightbulb} label={t.chipExplainSimple} color="green" onClick={() => addToUnit('explain-simple')} busy={busyFor('explain-simple')} done={chipDone('explain-simple')} />
              {!uAny.diagram && <Chip icon={Network} label={t.chipDiagram} color="blue" onClick={() => addToUnit('diagram')} busy={busyFor('diagram')} done={chipDone('diagram')} />}
              <Chip icon={HelpCircle} label={t.chipHint} color="amber" onClick={() => addToUnit('hint')} busy={busyFor('hint')} done={false} />
            </div>
          </div>
        )}

        {uAny.microDrill && uAny.microDrill.length > 0 && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.greenSoft, border: `1px solid rgba(74,222,128,0.32)` }}>
            <div style={{ fontSize: 10.5, color: C.green, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Zap size={12} /> {t.lblMicroDrill}
            </div>
            {uAny.microDrill.map((q: QuizQ, qi: number) => renderQuiz(q, `md-${u.id}-${qi}`, qi))}
          </div>
        )}

        {uAny.keyPoints && uAny.keyPoints.length > 0 && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.greenSoft, border: `1px solid rgba(74,222,128,0.22)` }}>
            <div style={{ fontSize: 10.5, color: C.green, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 10 }}>{t.lblKeyPoints}</div>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {uAny.keyPoints.map((k: string, i: number) => <li key={i} style={{ fontSize: 14, color: '#cbd5e1', lineHeight: 1.55 }}>{k}</li>)}
            </ul>
          </div>
        )}

        {uAny.definitions && uAny.definitions.length > 0 && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.greenSoft, border: `1px solid rgba(74,222,128,0.22)` }}>
            <div style={{ fontSize: 10.5, color: C.green, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 10 }}>{t.lblDefinitions}</div>
            {uAny.definitions.map((d: Definition, i: number) => (
              <div key={i} style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}`, marginBottom: 10 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#d1fae5', marginBottom: 4 }}>{d.term}</div>
                {d.definition && <div style={{ fontSize: 13.5, color: '#cbd5e1', lineHeight: 1.55, marginBottom: 6 }}>{d.definition}</div>}
                {d.easy && <div style={{ fontSize: 13, color: '#a7f3d0', lineHeight: 1.5, marginBottom: 4 }}><strong>Easy:</strong> {d.easy}</div>}
                {d.analogy && <div style={{ fontSize: 13, color: '#cbd5e1', fontStyle: 'italic', lineHeight: 1.5 }}>💡 {d.analogy}</div>}
              </div>
            ))}
            {ex.analogies?.main && (
              <div style={{ marginTop: 8, padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}` }}>
                <div style={{ fontSize: 10.5, color: C.amber, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>{t.chipAnalogy}</div>
                <div style={{ fontSize: 13.5, color: '#fde68a', fontStyle: 'italic', lineHeight: 1.55 }}>{ex.analogies.main}</div>
              </div>
            )}
            <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
              <Chip icon={Sparkles} label={t.chipAnalogy} color="amber" onClick={() => addToUnit('analogy')} busy={busyFor('analogy')} done={chipDone('analogy')} />
            </div>
          </div>
        )}

        {(uAny.diagram || (ex.extraDiagrams && ex.extraDiagrams.length > 0)) && (
          <div style={{ marginBottom: 14 }}>
            {uAny.diagram && <DiagramView diagram={uAny.diagram} label={t.lblDiagram} onExplain={() => { setChatInput('Explain the arrows in this diagram'); setChatOpen(true) }} />}
            {(ex.extraDiagrams || []).map((d, i) => (
              <div key={i} style={{ marginTop: 10 }}><DiagramView diagram={d} label={t.lblDiagram} /></div>
            ))}
          </div>
        )}

        {uAny.formula && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.purpleSoft, border: `1px solid rgba(167,139,250,0.28)` }}>
            <div style={{ fontSize: 10.5, color: C.purple, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 8 }}>{t.lblFormula}</div>
            <div style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13.5, color: C.text, whiteSpace: 'pre-wrap' }}>{uAny.formula}</div>
            <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Chip icon={Play} label={t.chipWalk} color="purple" onClick={() => { setChatInput(`Walk me through this formula: ${uAny.formula}`); setChatOpen(true) }} />
            </div>
          </div>
        )}

        {uAny.examples && uAny.examples.length > 0 && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.amberSoft, border: `1px solid rgba(251,191,36,0.28)` }}>
            <div style={{ fontSize: 10.5, color: C.amber, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 10 }}>{t.lblExamples}</div>
            {uAny.examples.map((exx: Example, i: number) => (
              <div key={i} style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}`, marginBottom: 10 }}>
                {exx.title && <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a', marginBottom: 6 }}>{exx.title}</div>}
                <div style={{ fontSize: 14, color: '#fef3c7', lineHeight: 1.6 }}>{exx.body}</div>
              </div>
            ))}
            {(ex.extraExamples || []).map((exx, i) => (
              <div key={`x-${i}`} style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: `1px dashed rgba(251,191,36,0.4)`, marginBottom: 10 }}>
                {exx.title && <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a', marginBottom: 6 }}>{exx.title}</div>}
                <div style={{ fontSize: 14, color: '#fef3c7', lineHeight: 1.6 }}>{exx.body}</div>
              </div>
            ))}
            <div style={{ marginTop: 6, display: 'flex', gap: 8 }}>
              <Chip icon={RotateCcw} label={t.chipExample} color="amber" onClick={() => addToUnit('example')} busy={busyFor('example')} done={chipDone('example')} />
            </div>
          </div>
        )}

        {uAny.tools && uAny.tools.length > 0 && (
          <div style={{ marginBottom: 14, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 10.5, color: C.muted, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase' }}>{t.lblTools}:</span>
            {uAny.tools.map((tool: string, i: number) => (
              <span key={i} style={{ padding: '4px 10px', borderRadius: 999, background: 'rgba(255,255,255,0.05)', border: `1px solid ${C.line}`, fontSize: 12, color: '#cbd5e1' }}>{tool}</span>
            ))}
          </div>
        )}

        {uAny.quiz && uAny.quiz.length > 0 && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.greenSoft, border: `1px solid rgba(74,222,128,0.32)` }}>
            <div style={{ fontSize: 10.5, color: C.green, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ListChecks size={12} /> {t.lblQuiz}
            </div>
            {uAny.quiz.map((q: QuizQ, qi: number) => renderQuiz(q, `u-${u.id}-${qi}`, qi))}
          </div>
        )}

        {ex.extraQuizzes && ex.extraQuizzes.length > 0 && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.greenSoft, border: `1px dashed rgba(74,222,128,0.45)` }}>
            <div style={{ fontSize: 10.5, color: C.green, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 10 }}>{t.extraQuiz}</div>
            {ex.extraQuizzes.map((q, qi) => renderQuiz(q, `u-${u.id}-x-${qi}`, qi))}
          </div>
        )}

        {uAny.deep && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: 'rgba(74,222,128,0.05)', border: `1px solid rgba(74,222,128,0.25)` }}>
            <div style={{ fontSize: 10.5, color: C.green, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <BookOpen size={12} /> {t.lblDeep}
            </div>
            <div style={{ fontSize: 14, color: '#dbe5f1', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{uAny.deep}</div>
            {(ex.extraDeep || []).map((d, i) => (
              <div key={i} style={{ marginTop: 12, padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: `1px dashed rgba(74,222,128,0.4)` }}>
                <div style={{ fontSize: 13.5, color: '#dbe5f1', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{d}</div>
              </div>
            ))}
            <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
              <Chip icon={BookOpen} label={t.chipDeep} color="green" onClick={() => addToUnit('deep')} busy={busyFor('deep')} done={chipDone('deep')} />
            </div>
          </div>
        )}

        {ex.hints && ex.hints.length > 0 && (
          <div style={{ marginBottom: 14, padding: 18, borderRadius: 16, background: C.amberSoft, border: `1px dashed rgba(251,191,36,0.4)` }}>
            <div style={{ fontSize: 10.5, color: C.amber, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Lightbulb size={12} /> {t.hints}
            </div>
            {ex.hints.map((h, i) => <div key={i} style={{ fontSize: 13.5, color: '#fde68a', lineHeight: 1.6, marginBottom: 8 }}>{h}</div>)}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 8, paddingTop: 16, borderTop: `1px solid ${C.line}` }}>
          <button onClick={goPrev} disabled={unitIdx === 0} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', color: unitIdx === 0 ? '#475569' : C.text, border: `1px solid ${C.line}`, cursor: unitIdx === 0 ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 700 }}>
            <ArrowLeft size={15} /> {t.prevUnit}
          </button>
          <button onClick={goNext} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 22px', borderRadius: 12, background: C.green, color: '#0b1220', border: 'none', cursor: 'pointer', fontSize: 13.5, fontWeight: 800 }}>
            {unitIdx + 1 >= units.length ? t.finalExam : `${t.nextUnit}: ${units[unitIdx + 1]?.title || ''}`} <ArrowRight size={15} />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: `1px solid ${C.line}`, gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={backToSpace} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1', border: `1px solid ${C.line}`, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
            <ArrowLeft size={16} /> {t.back}
          </button>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: C.green, display: 'grid', placeItems: 'center', color: '#0b1220', fontWeight: 800, fontSize: 13 }}>VL</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 800 }}>Vibe Learning</div>
            <div style={{ fontSize: 10, color: C.muted, letterSpacing: 1.4, textTransform: 'uppercase' }}>{topicLabel}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: 4, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}` }}>
            <Globe size={14} color={C.muted} />
            {(['EN', 'RW', 'FR'] as Lang[]).map(l => (
              <button key={l} onClick={() => switchLang(l)} style={{ padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 800, background: lang === l ? C.green : 'transparent', color: lang === l ? '#0b1220' : C.muted }}>{l}</button>
            ))}
          </div>
        </div>
      </header>

      <div style={{ padding: '12px 20px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12, color: C.muted, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span>{title}</span>
          {sharedOutline && <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 10, fontWeight: 800, background: C.greenSoft, color: C.green, border: `1px solid ${C.green}44` }}>{t.sharedBadge}</span>}
          <span>· {units.length} {t.unitLabel.toLowerCase()}</span>
          <span>· <span style={{ color: C.green, fontWeight: 700 }}>{coveredCount}/{units.length} {t.covered.toLowerCase()}</span></span>
          <span>· <span style={{ color: C.green, fontWeight: 700 }}>{pct}%</span></span>
          {missingCount > 0 && <span>· <span style={{ color: C.amber, fontWeight: 700 }}>{missingCount} {t.showMissing.toLowerCase()}</span></span>}
        </div>
        <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: `linear-gradient(90deg,${C.green},#22c55e)`, transition: 'width 0.3s' }} />
        </div>
      </div>

      {isMobile && (
        <div style={{ padding: '6px 12px 10px', borderBottom: `1px solid ${C.line}`, overflowX: 'auto', display: 'flex', gap: 8 }}>
          {units.map((u, i) => {
            const active = !showFinal && i === unitIdx
            const isCov = !!covered[u.id]
            return (
              <button key={u.id} onClick={() => goToUnit(i)} style={{ flexShrink: 0, minWidth: 150, textAlign: 'left', padding: '8px 12px', borderRadius: 12, background: active ? C.greenSoft : 'rgba(255,255,255,0.03)', border: active ? `1px solid ${C.green}88` : isCov ? `1px solid ${C.green}44` : `1px solid ${C.line}`, color: C.text, cursor: 'pointer' }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 700, color: isCov ? C.green : C.muted }}>{isCov ? <Check size={10} /> : null} {t.unitLabel} {u.number}</div>
                <div style={{ fontSize: 12, fontWeight: active ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.title}</div>
              </button>
            )
          })}
          <button onClick={() => { setShowFinal(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} style={{ flexShrink: 0, minWidth: 130, textAlign: 'left', padding: '8px 12px', borderRadius: 12, background: showFinal ? C.amberSoft : 'rgba(255,255,255,0.03)', border: showFinal ? `1px solid ${C.amber}88` : `1px solid ${C.line}`, color: C.amber, cursor: 'pointer' }}>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 700 }}>{t.finalExam}</div>
            <div style={{ fontSize: 12, fontWeight: 800 }}>🏁</div>
          </button>
        </div>
      )}

      <div style={{ flex: 1, display: 'flex', gap: 20, padding: '16px 20px 28px', maxWidth: 1520, width: '100%', margin: '0 auto', flexWrap: 'wrap' }}>
        {!isMobile && (
          <aside style={{ width: 280, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 12, borderRight: `1px solid ${C.line}` }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 11, color: C.muted, letterSpacing: 1.2, textTransform: 'uppercase' }}>{t.units}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => setOnlyMissing(false)} style={{ padding: '4px 8px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, cursor: 'pointer', border: `1px solid ${C.line}`, background: !onlyMissing ? C.green : 'transparent', color: !onlyMissing ? '#0b1220' : C.muted }}>{t.showAll}</button>
                <button onClick={() => setOnlyMissing(true)} style={{ padding: '4px 8px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, cursor: 'pointer', border: `1px solid ${C.line}`, background: onlyMissing ? C.amber : 'transparent', color: onlyMissing ? '#0b1220' : C.muted }}>{t.showMissing} ({missingCount})</button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', maxHeight: 'calc(100vh - 300px)', paddingRight: 4 }}>
              {visibleUnits.map(({ u, i }) => {
                const active = !showFinal && i === unitIdx
                const isCov = !!covered[u.id]
                const hasSummary = !!(u as any).summary
                return (
                  <button key={u.id} onClick={() => goToUnit(i)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, background: active ? C.greenSoft : 'rgba(255,255,255,0.03)', border: active ? `1px solid ${C.green}88` : isCov ? `1px solid ${C.green}44` : `1px solid ${C.line}`, color: C.text, cursor: 'pointer', textAlign: 'left' }}>
                    <span style={{ width: 26, height: 26, borderRadius: 999, display: 'grid', placeItems: 'center', background: isCov ? C.green : active ? C.green : 'rgba(255,255,255,0.06)', color: isCov || active ? '#0b1220' : C.muted, fontWeight: 800, fontSize: 11, flexShrink: 0, boxShadow: active ? `0 0 0 4px ${C.greenSoft}` : 'none' }}>
                      {isCov ? <Check size={13} /> : u.number}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: active ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 190 }}>{u.title}</div>
                      <div style={{ fontSize: 10, color: C.muted }}>{isCov ? t.covered : active ? t.active : hasSummary ? t.next : t.unitPlaceholder}</div>
                    </div>
                  </button>
                )
              })}

              {!showAddUnit && (
                <button onClick={() => setShowAddUnit(true)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 12, marginTop: 6, background: 'transparent', border: `1px dashed ${C.line}`, color: C.muted, cursor: 'pointer', fontSize: 12.5, fontWeight: 700 }}>
                  <Plus size={14} /> {t.addUnit}
                </button>
              )}
              {showAddUnit && (
                <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}` }}>
                  <div style={{ fontSize: 11.5, color: C.muted, marginBottom: 8 }}>{t.addUnitPrompt}</div>
                  <input value={addUnitPrompt} onChange={e => setAddUnitPrompt(e.target.value)} placeholder={t.addUnitPlaceholder} style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}`, borderRadius: 8, padding: '8px 10px', color: C.text, fontSize: 12.5, outline: 'none', marginBottom: 8 }} />
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button onClick={handleAddUnit} disabled={!addUnitPrompt.trim() || addingUnit} style={{ flex: 1, padding: '8px 10px', borderRadius: 8, background: addingUnit ? 'rgba(74,222,128,0.3)' : C.green, color: '#0b1220', border: 'none', fontWeight: 800, fontSize: 12, cursor: addingUnit ? 'wait' : 'pointer' }}>
                      {addingUnit ? t.addingUnit : t.addUnitConfirm}
                    </button>
                    <button onClick={() => { setShowAddUnit(false); setAddUnitPrompt('') }} style={{ padding: '8px 10px', borderRadius: 8, background: 'transparent', color: C.muted, border: `1px solid ${C.line}`, fontSize: 12, cursor: 'pointer' }}>{t.addUnitCancel}</button>
                  </div>
                </div>
              )}

              <button onClick={() => { setShowFinal(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, marginTop: 6, background: showFinal ? C.amberSoft : 'rgba(255,255,255,0.03)', border: showFinal ? `1px solid ${C.amber}88` : `1px solid ${C.amber}55`, color: C.amber, cursor: 'pointer', fontWeight: 800, fontSize: 12.5, textAlign: 'left' }}>
                <ClipboardCheck size={16} /> {t.finalExam}
              </button>
            </div>
          </aside>
        )}

        <main style={{ flex: 1, minWidth: 0, maxWidth: 900, margin: '0 auto' }}>
          {showFinal ? renderFinalExam() : unit ? renderUnit(unit) : (
            <div style={{ padding: 24, borderRadius: 16, background: C.card, border: `1px solid ${C.line}`, textAlign: 'center' }}>
              <div style={{ color: C.muted }}>{t.allCovered}</div>
            </div>
          )}
        </main>

        {!isMobile && (
          <aside style={{ width: 280, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: 16, borderRadius: 16, background: C.card, border: `1px solid ${C.line}` }}>
              <div style={{ fontSize: 11, color: C.muted, letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 10 }}>{t.progress}</div>
              {units.slice(0, 12).map((u) => (
                <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ width: 16, height: 16, borderRadius: 999, display: 'grid', placeItems: 'center', background: covered[u.id] ? C.green : 'rgba(255,255,255,0.06)', color: covered[u.id] ? '#0b1220' : C.muted, fontSize: 9, fontWeight: 800 }}>{covered[u.id] ? <Check size={10} /> : ''}</span>
                  <span style={{ fontSize: 12, color: covered[u.id] ? '#cbd5e1' : C.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.title}</span>
                </div>
              ))}
            </div>

            {unit && (unit as any).summary && (
              <div style={{ padding: 16, borderRadius: 16, background: C.card, border: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 11, color: C.muted, letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 4 }}>{t.forThisUnit}</div>
                <button onClick={() => addToUnit('test')} disabled={busyForUnit('test')} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 10, background: C.greenSoft, color: C.green, border: `1px solid ${C.green}44`, cursor: busyForUnit('test') ? 'wait' : 'pointer', fontSize: 12.5, fontWeight: 700 }}>
                  {busyForUnit('test') ? <LoaderCircle size={14} className="spin" /> : <ListChecks size={14} />} {t.testMe}
                </button>
                <button onClick={() => addToUnit('hint')} disabled={busyForUnit('hint')} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 10, background: C.amberSoft, color: C.amber, border: `1px solid ${C.amber}44`, cursor: busyForUnit('hint') ? 'wait' : 'pointer', fontSize: 12.5, fontWeight: 700 }}>
                  {busyForUnit('hint') ? <LoaderCircle size={14} className="spin" /> : <Lightbulb size={14} />} {t.hintMe}
                </button>
                <button onClick={() => setChatOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 10, background: C.blueSoft, color: C.blue, border: `1px solid ${C.blue}44`, cursor: 'pointer', fontSize: 12.5, fontWeight: 700 }}>
                  <HelpCircle size={14} /> {t.askMe}
                </button>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Mobile bottom sheet chat (study view) */}
      {chatOpen && isMobile && (
        <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, height: '52vh', zIndex: 60, background: C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTop: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', boxShadow: '0 -12px 40px rgba(0,0,0,0.5)' }}>
          <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0 4px' }}>
            <div style={{ width: 40, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.25)' }} />
          </div>
          <div style={{ padding: '4px 14px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <MessageCircle size={16} color={C.green} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 800 }}>{t.askAI}</div>
                <div style={{ fontSize: 10, color: C.muted, maxWidth: 180, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{path?.title || title}{unit ? ` · ${unit.title}` : ''}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              {(['auto', 'class', 'general'] as ChatMode[]).map(m => (
                <button key={m} onClick={() => setChatMode(m)} style={{ padding: '4px 8px', borderRadius: 8, fontSize: 10.5, fontWeight: 800, cursor: 'pointer', border: `1px solid ${C.line}`, background: chatMode === m ? C.green : 'transparent', color: chatMode === m ? '#0b1220' : C.muted }}>
                  {m === 'auto' ? t.autoMode : m === 'class' ? t.classMode : t.generalMode}
                </button>
              ))}
              <button onClick={() => setChatOpen(false)} style={{ padding: '5px 7px', borderRadius: 8, background: 'transparent', color: C.muted, border: `1px solid ${C.line}`, cursor: 'pointer' }}><X size={14} /></button>
            </div>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 14px 10px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {messages.length === 0 && <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.55 }}>{t.askPlaceholder}</div>}
            {messages.map((m, i) => (
              <div key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', padding: '10px 12px', borderRadius: 12, background: m.role === 'user' ? C.greenSoft : 'rgba(255,255,255,0.05)', border: m.role === 'user' ? `1px solid ${C.green}55` : `1px solid ${C.line}`, fontSize: 13, lineHeight: 1.55, color: C.text, whiteSpace: 'pre-wrap' }}>
                {m.text}
              </div>
            ))}
            {chatBusy && <div style={{ alignSelf: 'flex-start', fontSize: 12, color: C.muted, display: 'flex', alignItems: 'center', gap: 6 }}><LoaderCircle size={13} className="spin" /> {t.thinking}</div>}
          </div>
          <form onSubmit={e => { e.preventDefault(); void sendChat() }} style={{ display: 'flex', gap: 8, padding: 10, borderTop: `1px solid ${C.line}` }}>
            <input value={chatInput} onChange={e => setChatInput(e.target.value)} placeholder={t.askPlaceholder} style={{ flex: 1, border: 'none', outline: 'none', background: 'rgba(255,255,255,0.04)', color: C.text, padding: '10px 12px', borderRadius: 10, fontSize: 13 }} />
            <button type="submit" disabled={!chatInput.trim() || chatBusy} style={{ width: 40, height: 40, borderRadius: 10, background: chatInput.trim() && !chatBusy ? C.green : 'rgba(74,222,128,0.3)', color: '#0b1220', border: 'none', display: 'grid', placeItems: 'center', cursor: chatInput.trim() && !chatBusy ? 'pointer' : 'not-allowed' }}><Send size={15} /></button>
          </form>
        </div>
      )}

      {/* Desktop side chat (study view) */}
      {chatOpen && !isMobile && (
        <div style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 380, background: C.card, borderLeft: `1px solid ${C.line}`, zIndex: 60, display: 'flex', flexDirection: 'column', boxShadow: '0 0 40px rgba(0,0,0,0.5)' }}>
          <div style={{ padding: '12px 14px', borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <MessageCircle size={16} color={C.green} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 800 }}>{t.askAI}</div>
                <div style={{ fontSize: 10.5, color: C.muted }}>{path?.title || title}{unit ? ` · ${unit.title}` : ''}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              {(['auto', 'class', 'general'] as ChatMode[]).map(m => (
                <button key={m} onClick={() => setChatMode(m)} style={{ padding: '5px 9px', borderRadius: 8, fontSize: 10.5, fontWeight: 800, cursor: 'pointer', border: `1px solid ${C.line}`, background: chatMode === m ? C.green : 'transparent', color: chatMode === m ? '#0b1220' : C.muted }}>
                  {m === 'auto' ? t.autoMode : m === 'class' ? t.classMode : t.generalMode}
                </button>
              ))}
              <button onClick={() => setChatOpen(false)} style={{ padding: '6px 8px', borderRadius: 8, background: 'transparent', color: C.muted, border: `1px solid ${C.line}`, cursor: 'pointer' }}><X size={14} /></button>
            </div>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {messages.length === 0 && <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.55 }}>{t.askPlaceholder}</div>}
            {messages.map((m, i) => (
              <div key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', padding: '10px 12px', borderRadius: 12, background: m.role === 'user' ? C.greenSoft : 'rgba(255,255,255,0.05)', border: m.role === 'user' ? `1px solid ${C.green}55` : `1px solid ${C.line}`, fontSize: 13, lineHeight: 1.55, color: C.text, whiteSpace: 'pre-wrap' }}>
                {m.text}
              </div>
            ))}
            {chatBusy && <div style={{ alignSelf: 'flex-start', fontSize: 12, color: C.muted, display: 'flex', alignItems: 'center', gap: 6 }}><LoaderCircle size={13} className="spin" /> {t.thinking}</div>}
          </div>
          <form onSubmit={e => { e.preventDefault(); void sendChat() }} style={{ display: 'flex', gap: 8, padding: 10, borderTop: `1px solid ${C.line}` }}>
            <input value={chatInput} onChange={e => setChatInput(e.target.value)} placeholder={t.askPlaceholder} style={{ flex: 1, border: 'none', outline: 'none', background: 'rgba(255,255,255,0.04)', color: C.text, padding: '10px 12px', borderRadius: 10, fontSize: 13 }} />
            <button type="submit" disabled={!chatInput.trim() || chatBusy} style={{ width: 40, height: 40, borderRadius: 10, background: chatInput.trim() && !chatBusy ? C.green : 'rgba(74,222,128,0.3)', color: '#0b1220', border: 'none', display: 'grid', placeItems: 'center', cursor: chatInput.trim() && !chatBusy ? 'pointer' : 'not-allowed' }}><Send size={15} /></button>
          </form>
        </div>
      )}

      {!chatOpen && (
        <button onClick={() => setChatOpen(true)} style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 40, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderRadius: 999, background: C.green, color: '#0b1220', border: 'none', fontWeight: 800, fontSize: 13, cursor: 'pointer', boxShadow: '0 8px 24px rgba(74,222,128,0.35)' }}>
          <MessageCircle size={16} /> {t.askAI}
        </button>
      )}
    </div>
  )
}