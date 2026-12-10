export type QuestionType = 'single' | 'multiple' | 'judge' | 'fill' | 'short'

export interface Question {
  id: string
  subjectId: string
  type: QuestionType
  stem: string
  options?: string[] // 选择题选项，不含 A/B/C/D 前缀
  answer: string // 选择题存选项字母如 "B" / "AC"；判断题存 "对"/"错"；填空简答存文本
  analysis: string
  knowledgePoint?: string
}

export interface Subject {
  id: string
  name: string
  examDate?: string // YYYY-MM-DD
  createdAt: number
}

export interface MaterialChunk {
  id: string
  subjectId: string
  fileName: string
  text: string
  createdAt: number
}

export interface QuizConfig {
  subjectId: string
  types: QuestionType[]
  count: number
  durationMin: number
  questionsPerScreen: 1 | 2
}

export interface QuizSession {
  id: string
  subjectId: string
  config: QuizConfig
  questionIds: string[]
  answers: Record<string, string> // questionId -> 用户答案
  currentIndex: number
  startedAt: number
  finishedAt?: number
}

export interface WrongEntry {
  questionId: string
  subjectId: string
  wrongCount: number
  lastWrongAt: number
}

export interface PlanItem {
  subjectId: string
  name: string
  examDate?: string
}

export interface StudyPlan {
  id: string
  createdAt: number
  examDate: string // 最终规划覆盖到最后一场考试
  items: PlanItem[]
  dailyMinutes: number
  schedule: ScheduleSlot[]
}

export interface ScheduleSlot {
  date: string
  subjectId: string
  minutes: number
  note?: string
}

export interface Settings {
  apiKey?: string // 用户自己的 key（存浏览器），留空用服务端公共 key
  questionsPerScreen: 1 | 2
}

export const TYPE_LABEL: Record<QuestionType, string> = {
  single: '单选题',
  multiple: '多选题',
  judge: '判断题',
  fill: '填空题',
  short: '简答题'
}
