import { useEffect, useState } from 'react'
import { listWrong, unmarkWrong, getQuestion, listSubjects } from '../lib/db'
import { TYPE_LABEL, type Question, type Subject } from '../types'
import { Icon } from './Icons'

interface WrongRow {
  q: Question
  wrongCount: number
  lastWrongAt: number
}

export default function WrongBookPage() {
  const [rows, setRows] = useState<WrongRow[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  async function refresh() {
    const [wrongs, subs] = await Promise.all([listWrong(), listSubjects()])
    const out: WrongRow[] = []
    for (const w of wrongs) {
      const q = await getQuestion(w.questionId)
      if (q) out.push({ q, wrongCount: w.wrongCount, lastWrongAt: w.lastWrongAt })
    }
    setRows(out)
    setSubjects(subs)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [])

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const subjName = (id: string) => subjects.find((s) => s.id === id)?.name || '未知科目'

  // 按科目分组
  const groups = new Map<string, WrongRow[]>()
  for (const r of rows) {
    const key = r.q.subjectId
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(r)
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="subject-icon" style={{ width: 40, height: 40 }}>
          <Icon name="star" size={20} />
        </span>
        错题本
      </h1>
      <p className="page-sub">
        答错的题会自动收进来。点开可以看正确答案和解析，掌握后可移除。
      </p>

      {loading ? (
        <div className="empty">加载中…</div>
      ) : rows.length === 0 ? (
        <div className="empty">
          <Icon name="empty" size={34} />
          <p>还没有错题。答错的题会自动出现在这里。</p>
        </div>
      ) : (
        [...groups.entries()].map(([sid, list]) => (
          <div className="card" style={{ marginBottom: 16 }} key={sid}>
            <h3 style={{ margin: '0 0 10px' }}>
              {subjName(sid)} <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>{list.length} 道</span>
            </h3>
            {list.map(({ q, wrongCount }) => (
              <div key={q.id} style={{ borderTop: '1px solid var(--line)', padding: '12px 0' }}>
                <div
                  className="row"
                  style={{ cursor: 'pointer', justifyContent: 'space-between' }}
                  onClick={() => toggle(q.id)}
                >
                  <div style={{ flex: 1 }}>
                    <div className="q-type-tag">{TYPE_LABEL[q.type]} · 错 {wrongCount} 次</div>
                    <p style={{ margin: '6px 0 0', fontSize: 14, whiteSpace: 'pre-wrap' }}>{q.stem}</p>
                  </div>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {expanded.has(q.id) ? '收起' : '展开'}
                  </span>
                </div>
                {expanded.has(q.id) && (
                  <div className="analysis" style={{ marginTop: 10 }}>
                    <p>
                      <b>正确答案：</b>
                      {q.answer}
                    </p>
                    {q.options && (
                      <p className="muted" style={{ fontSize: 13 }}>
                        {q.options
                          .map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`)
                          .join('　')}
                      </p>
                    )}
                    {q.analysis && (
                      <p>
                        <b>解析：</b>
                        {q.analysis}
                      </p>
                    )}
                    {q.knowledgePoint && <p className="kp">知识点：{q.knowledgePoint}</p>}
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ marginTop: 8 }}
                      onClick={async () => {
                        await unmarkWrong(q.id)
                        await refresh()
                      }}
                    >
                      已掌握，移出错题本
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))
      )}
    </div>
  )
}
