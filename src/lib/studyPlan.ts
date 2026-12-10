import type { PlanItem, ScheduleSlot, StudyPlan } from '../types'

export interface PlanInput {
  items: PlanItem[]
  dailyMinutes: number
  startDate?: string // YYYY-MM-DD，默认今天
}

function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * 简单贪心排期：
 * - 按考试日期从近到远排序，越近的科目越优先
 * - 每天按可用分钟数分配；同一科目按"剩余天数"轮换
 * - 考试当天之后不再安排该科目
 */
export function buildPlan(input: PlanInput): StudyPlan {
  const start = input.startDate ? parseDate(input.startDate) : new Date()
  start.setHours(0, 0, 0, 0)

  const items = input.items
    .filter((i) => i.name.trim())
    .map((i) => ({ ...i, exam: i.examDate ? parseDate(i.examDate) : undefined }))
    .sort((a, b) => {
      const da = a.exam?.getTime() ?? Infinity
      const db = b.exam?.getTime() ?? Infinity
      return da - db
    })

  if (items.length === 0) throw new Error('没有可安排的科目')

  const lastExam = Math.max(...items.map((i) => (i.exam ? i.exam.getTime() : start.getTime())))
  const lastDate = new Date(lastExam)
  lastDate.setHours(0, 0, 0, 0)

  const schedule: ScheduleSlot[] = []
  let remaining = items.map((i) => ({
    name: i.name,
    subjectId: i.subjectId,
    exam: i.exam,
    weight: 1
  }))

  const cursor = new Date(start)
  let guard = 0
  while (cursor.getTime() <= lastDate.getTime() && guard < 365) {
    guard++
    const day = fmtDate(cursor)
    const active = remaining.filter(
      (r) => !r.exam || cursor.getTime() <= r.exam.getTime()
    )
    if (active.length === 0) break

    let budget = input.dailyMinutes
    // 按剩余天数少的科目优先，再均分
    const activeSorted = [...active].sort((a, b) => {
      const ra = a.exam ? a.exam.getTime() - cursor.getTime() : Infinity
      const rb = b.exam ? b.exam.getTime() - cursor.getTime() : Infinity
      return ra - rb
    })
    const per = Math.max(30, Math.floor(budget / activeSorted.length))
    for (const r of activeSorted) {
      const minutes = Math.min(per, budget)
      if (minutes <= 0) break
      schedule.push({ date: day, subjectId: r.subjectId, minutes, note: r.name })
      budget -= minutes
    }
    cursor.setDate(cursor.getDate() + 1)
  }

  return {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    examDate: fmtDate(lastDate),
    items: input.items,
    dailyMinutes: input.dailyMinutes,
    schedule
  }
}

/** 找出今天的安排 */
export function todaySlots(plan: StudyPlan): ScheduleSlot[] {
  const today = fmtDate(new Date())
  return plan.schedule.filter((s) => s.date === today)
}
