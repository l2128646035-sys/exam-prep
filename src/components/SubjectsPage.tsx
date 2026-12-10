import { useEffect, useState } from 'react'
import { listSubjects, addSubject, deleteSubject, listQuestions } from '../lib/db'
import { useToast } from './Toast'
import type { Subject } from '../types'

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

  return (
    <div className="page">
      <h1 className="page-title">我的科目</h1>
      <p className="page-sub">
        每个科目上传一份复习资料，生成题库后就可以随时练习。
      </p>

      {creating ? (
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
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn btn-primary" onClick={handleCreate}>
              创建
            </button>
            <button className="btn btn-ghost" onClick={() => setCreating(false)}>
              取消
            </button>
          </div>
        </div>
      ) : (
        <button className="btn btn-primary" onClick={() => setCreating(true)} style={{ marginBottom: 18 }}>
          ＋ 新建科目
        </button>
      )}

      {subjects.length === 0 ? (
        <div className="empty">还没有科目，先点「新建科目」开始吧</div>
      ) : (
        <div className="grid">
          {subjects.map((s) => (
            <div key={s.id} className="subject-card" onClick={() => onOpen(s.id)}>
              <h3>{s.name}</h3>
              <div className="subject-meta">
                <span className="chip ghost">{counts[s.id] ?? 0} 道题</span>
                {s.examDate && <span className="chip ghost">考试 {s.examDate}</span>}
              </div>
              <div style={{ marginTop: 12, textAlign: 'right' }}>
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
          ))}
        </div>
      )}
    </div>
  )
}
