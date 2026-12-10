import { useEffect, useState } from 'react'
import { listSubjects, addSubject, deleteSubject, listQuestions } from '../lib/db'
import { useToast } from './Toast'
import { Icon } from './Icons'
import type { Subject } from '../types'

function EmptyArt() {
  return (
    <svg className="hero-art" viewBox="0 0 220 150" fill="none">
      <defs>
        <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b5bd6" stopOpacity="0.18" />
          <stop offset="1" stopColor="#8b5cf6" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      <rect x="30" y="22" width="160" height="106" rx="14" fill="url(#g1)" />
      <path d="M66 42h88M66 58h88M66 74h54" stroke="#5b5bd6" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
      <path d="M66 96h70" stroke="#8b5cf6" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
      <path
        d="M110 26l3.4 6.9 7.6 1.1-5.5 5.3 1.3 7.6-6.8-3.6-6.8 3.6 1.3-7.6-5.5-5.3 7.6-1.1z"
        fill="#f59e0b"
        opacity="0.85"
      />
      <circle cx="176" cy="40" r="5" fill="#5b5bd6" opacity="0.25" />
      <circle cx="188" cy="66" r="3" fill="#8b5cf6" opacity="0.3" />
      <circle cx="48" cy="112" r="4" fill="#5b5bd6" opacity="0.2" />
    </svg>
  )
}

const STEPS = [
  { icon: 'upload', title: '上传资料', desc: 'PDF / Word / PPT 或直接粘贴文本，知识点、题库都行' },
  { icon: 'sparkles', title: 'AI 出题', desc: '选好题型和数量，生成带解析的专属题库' },
  { icon: 'target', title: '开始练习', desc: '一次一两道题，丝滑切换，答完看解析，错题自动收录' }
] as const

export default function SubjectsPage({ onOpen }: { onOpen: (id: string) => void }) {
  const toast = useToast()
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [examDate, setExamDate] = useState('')

  async function refresh() {
    const list = await listSubjects()
    setSubjects(list)
    const c: Record<string, number> = {}
    for (const s of list) {
      const qs = await listQuestions(s.id)
      c[s.id] = qs.length
    }
    setCounts(c)
  }

  useEffect(() => {
    refresh()
  }, [])

  async function handleCreate() {
    const n = name.trim()
    if (!n) {
      toast('请输入科目名')
      return
    }
    const s: Subject = {
      id: crypto.randomUUID(),
      name: n,
      examDate: examDate || undefined,
      createdAt: Date.now()
    }
    await addSubject(s)
    setName('')
    setExamDate('')
    setCreating(false)
    await refresh()
    toast('科目已创建')
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`删除「${name}」？该科目的题目和资料会一并删除。`)) return
    await deleteSubject(id)
    await refresh()
    toast('已删除')
  }

  const daysToExam = (d?: string) => {
    if (!d) return null
    const diff = Math.ceil((new Date(d).getTime() - Date.now()) / 86400000)
    return diff
  }

  return (
    <div className="page">
      <div className="row" style={{ marginBottom: 6 }}>
        <div>
          <h1 className="page-title">
            你好，<span className="grad">开始复习</span>吧
          </h1>
          <p className="page-sub" style={{ marginBottom: 0 }}>
            {subjects.length > 0
              ? `共 ${subjects.length} 门科目，挑一门开练`
              : '上传资料 → AI 出题 → 简短练习，期末考试稳一点'}
          </p>
        </div>
        <div style={{ flex: 1 }} />
        {!creating && (
          <button className="btn btn-primary" onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} />
            新建科目
          </button>
        )}
      </div>

      {creating && (
        <div className="card" style={{ marginBottom: 18 }}>
          <label className="label">科目名称</label>
          <input
            className="input"
            placeholder="例如：数据结构"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
          />
          <label className="label">考试日期（可留空）</label>
          <input
            className="input"
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
          />
          <div className="row" style={{ marginTop: 18 }}>
            <button className="btn btn-primary" onClick={handleCreate}>
              创建
            </button>
            <button className="btn btn-ghost" onClick={() => setCreating(false)}>
              取消
            </button>
          </div>
        </div>
      )}

      {subjects.length === 0 ? (
        <>
          <div className="hero">
            <EmptyArt />
            <div className="guided-steps">
              {STEPS.map((s, i) => (
                <div className="step-card" key={i}>
                  <div className="num">{i + 1}</div>
                  <h4 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Icon name={s.icon} size={15} className="muted" />
                    {s.title}
                  </h4>
                  <p>{s.desc}</p>
                </div>
              ))}
            </div>
            <p className="hero-hint">先建一个科目，把资料传进去试试</p>
          </div>
        </>
      ) : (
        <div className="grid">
          {subjects.map((s) => {
            const d = daysToExam(s.examDate)
            return (
              <div key={s.id} className="subject-card" onClick={() => onOpen(s.id)}>
                <div className="subject-top">
                  <div className="subject-icon">
                    <Icon name="book" size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3>{s.name}</h3>
                    <div className="subject-count">
                      <b>{counts[s.id] ?? 0}</b> 道题
                    </div>
                  </div>
                </div>
                <div className="subject-meta">
                  {s.examDate && (
                    <span className="chip ghost">
                      <Icon name="calendar" size={13} />
                      考试 {s.examDate}
                      {d !== null && d >= 0 && <b style={{ color: 'var(--amber)' }}>剩 {d} 天</b>}
                    </span>
                  )}
                  {!s.examDate && <span className="chip ghost">未设考试日期</span>}
                </div>
                <div className="subject-actions">
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDelete(s.id, s.name)
                    }}
                  >
                    删除
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
