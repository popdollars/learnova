// @ts-nocheck
import type { Dispatch, SetStateAction } from 'react'

export type StudentMetadata = {
  display_name?: string
  phone_number?: string
  phone?: string
  address?: string
  institution?: string
  faculty?: string
  academic_year?: string
  english_level?: string
}

export type AuthUser = {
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

export type AuthResponse = {
  success?: boolean
  message?: string
  session?: { access_token?: string; session_id?: string }
  access_token?: string
  session_id?: string
}

export type AuthFields = {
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

export type DashboardCourse = {
  id: string
  course_id?: string
  title: string
  code?: string | null
  description?: string | null
  total_lessons?: number
  completed_lessons?: number
  progress?: number
  progress_percentage?: number
  progress_percent?: number
  level?: string | null
  category?: string | null
}

export type DocumentRecord = {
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
  extracted_text?: string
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

export type CourseLesson = {
  id: string
  course_id: string
  title: string
  content?: string | null
  position?: number
  completed?: boolean
  document?: DocumentRecord
  documents?: DocumentRecord[]
}

export type AcademicRecord = {
  id: string
  course_id?: string
  assessment_name?: string
  score?: number
  max_score?: number
  feedback?: string | null
  recorded_at?: string
}

export type VibeLesson = {
  summary: string
  key_points: string[]
  analogy: string
  diagram_prompt: string
  mind_blow: string
}

export type TestQuestion = {
  q: string
  options: string[]
  answer: string
}

export type TypedQuestion = {
  q: string
}

export type GeneratedTest = {
  mcqs?: TestQuestion[]
  typed?: TypedQuestion[]
}

export type ProgressStats = {
  minutesLearned: number
  lessonsCompleted: number
  testsPassed: number
  streakDays: number
}

export type ApiResult = {
  success?: boolean
  message?: string
  reply?: string
  lesson?: VibeLesson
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
  test?: GeneratedTest
}

export type Msg = {
  role: 'user' | 'ai'
  text: string
  isJson?: boolean
  jsonData?: GeneratedTest
}

export type Ctx = {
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