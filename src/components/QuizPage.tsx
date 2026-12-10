import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  listQuestions,
  saveSession,
  markWrong,
  toggleFav,
  listFavs,
  listSubjects
} from '../lib/db'
import { useToast } from './Toast'
import { Icon, ProgressRing } from './Icons'
import { TYPE_LABEL, type Question, type QuizConfig, type QuizSession } from '../types'

interface Props {
  subjectId: string
  config: QuizConfig
  onExit: () => void
  onRestart: (config: QuizConfig) => void
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function isCorrectAnswer(q: Question, userAnswer: string): boolean {
  if (!userAnswer) return false
  const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase()
  if (q.type === 'single' || q.type === 'multiple') {
    return norm(userAnswer) === norm(q.answer)
  }
  if (q.type === 'judge') {
    return norm(userAnswer) === norm(q.answer)
  }
  return norm(userAnswer) === norm(q.answer)
}

function fmtTime(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function QuizPage({ subjectId, config, onExit, onRestart }: Props) {
  const toast = useToast()
  const per = config.questionsPerScreen

  const [loading, setLoading] = useState(true)
  const [questions, setQuestions] = useState<Question[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [correct, setCorrect] = useState<Record<string, boolean>>({})
  const [selfGraded, setSelfGraded] = useState<Record<string, boolean>>({})
  const [favs, setFavs] = useState<Record<string, boolean>>({})
  const [pageIndex, setPageIndex] = useState(0)
  const [timeLeft, setTimeLeft] = useState(config.durationMin * 60)
  const [finished, setFinished] = useState(false)
  const [subjectName, setSubjectName] = useState('')

  const startedAt = useRef(Date.now())
  const finishRef = useRef<() => void>(() => {})
  const answeredCount = Object.keys(revealed).length

  // 抽题
  useEffect(() => {
    let alive = true
    ;(async () => {
      const subs = await listSubjects()
      const s = subs.find((x) => x.id === subjectId)
      if (alive && s) setSubjectName(s.name)
      const all = await listQuestions(subjectId)
      const filtered = all.filter((q) => config.types.includes(q.type))
      const picked = shuffle(filtered).slice(0, config.count)
      if (!alive) return
      if (picked.length === 0) {
        toast('题库里没有符合所选题型的题目，请先生成题库')
        onExit()
        return
      }
      setQuestions(picked)
      setLoading(false)
      const favRows = await listFavs()
      const fm: Record<string, boolean> = {}
      for (const f of favRows) fm[f.questionId] = true
      setFavs(fm)
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId])

  const total = questions.length
  const pageCount = Math.max(1, Math.ceil(total / per))

  const pageQuestions = useMemo(
    () => questions.slice(pageIndex * per, pageIndex * per + per),
    [questions, pageIndex, per]
  )

  const activeQ = useMemo(() => pageQuestions.find((q) => !revealed[q.id]), [pageQuestions, revealed])

  const pageAllRevealed = pageQuestions.length > 0 && pageQuestions.every((q) => revealed[q.id])
  const isLastPage = pageIndex >= pageCount - 1

  function setAnswer(qid: string, val: string) {
    setAnswers((prev) => ({ ...prev, [qid]: val }))
  }

  function reveal(q: Question) {
    const ans = answers[q.id] || ''
    setRevealed((prev) => ({ ...prev, [q.id]: true }))
    if (q.type === 'short') return
    const ok = isCorrectAnswer(q, ans)
    setCorrect((prev) => ({ ...prev, [q.id]: ok }))
  }

  function selfGrade(q: Question, ok: boolean) {
    setSelfGraded((prev) => ({ ...prev, [q.id]: true }))
    setCorrect((prev) => ({ ...prev, [q.id]: ok }))
  }

  function nextPage() {
    if (isLastPage) return
    setPageIndex((i) => i + 1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const finish = useCallback(() => {
    setFinished(true)
    const session: QuizSession = {
      id: crypto.randomUUID(),
      subjectId,
      config,
      questionIds: questions.map((q) => q.id),
      answers,
      currentIndex: pageIndex,
      startedAt: startedAt.current,
      finishedAt: Date.now()
    }
    saveSession(session).catch(() => {})
    for (const q of questions) {
      if (answers[q.id] && revealed[q.id] && correct[q.id] === false) {
        markWrong(q.id, subjectId).catch(() => {})
      }
    }
  }, [answers, correct, pageIndex, questions, revealed, subjectId])

  finishRef.current = finish

  // 倒计时
  useEffect(() => {
    if (finished || loading) return
    const timer = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(timer)
          finishRef.current()
          return 0
        }
        return t - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [finished, loading])

  // 键盘操作
  useEffect(() => {
    if (finished || loading) return
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'Enter') {
        e.preventDefault()
        if (activeQ) {
          const ans = answers[activeQ.id] || ''
          if (!ans) return
          reveal(activeQ)
          return
        }
        if (pageAllRevealed) {
          if (isLastPage) doFinish()
          else nextPage()
        }
        return
      }
      if (/^[1-4]$/.test(e.key) && activeQ && (activeQ.type === 'single' || activeQ.type === 'multiple')) {
        const optIdx = Number(e.key) - 1
        if (optIdx >= (activeQ.options?.length || 0)) return
        const letter = String.fromCharCode(65 + optIdx)
        if (activeQ.type === 'single') setAnswer(activeQ.id, letter)
        else {
          const cur = answers[activeQ.id] || ''
          const has = cur.includes(letter)
          setAnswer(
            activeQ.id,
            has ? cur.replace(letter, '') : (cur + letter).split('').sort().join('')
          )
        }
      }
      if (e.key === 'ArrowRight' && pageAllRevealed) {
        if (isLastPage) doFinish()
        else nextPage()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQ, answers, finished, loading, pageAllRevealed, isLastPage, pageIndex])

  function doFinish() {
    const unanswered = questions.filter((q) => !revealed[q.id]).length
    if (unanswered > 0) {
      if (!confirm(`还有 ${unanswered} 道题未作答，确定交卷吗？`)) return
    }
    finish()
  }

  async function handleFav(q: Question) {
    const on = await toggleFav(q.id)
    setFavs((prev) => ({ ...prev, [q.id]: on }))
    toast(on ? '已加入收藏' : '已取消收藏')
  }

  // ---------- 结果页 ----------
  if (finished) {
    const okCount = questions.filter((q) => revealed[q.id] && correct[q.id]).length
    const pct = total ? Math.round((okCount / total) * 100) : 0
    const wrongQs = questions.filter((q) => revealed[q.id] && !correct[q.id])

    let title = '继续加油'
    if (pct >= 85) title = '太强了！基本全对'
    else if (pct >= 60) title = '不错，再巩固一下'

    return (
      <div className="page page-narrow">
        <div className="card result-hero">
          <div className="score-ring" style={{ '--pct': `${pct}%` } as CSSProperties}>
            <div className="score-inner">
              <div className="score-num">{pct}%</div>
              <div className="muted" style={{ fontSize: 12 }}>
                正确率
              </div>
            </div>
          </div>
          <h2 className="result-title">{title}</h2>
          <div className="stat-row">
            <div className="stat">
              <b>{total}</b>
              <span>总题数</span>
            </div>
            <div className="stat">
              <b style={{ color: 'var(--green)' }}>{okCount}</b>
              <span>答对</span>
            </div>
            <div className="stat">
              <b style={{ color: 'var(--red)' }}>{wrongQs.length}</b>
              <span>答错</span>
            </div>
            <div className="stat">
              <b>{fmtTime(config.durationMin * 60 - timeLeft)}</b>
              <span>用时</span>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
            <button className="btn btn-primary" onClick={() => onRestart({ ...config })}>
              <Icon name="flame" size={15} />
              再练一组
            </button>
            <button className="btn btn-ghost" onClick={onExit}>
              返回科目
            </button>
          </div>
        </div>

        {wrongQs.length > 0 && (
          <div className="card" style={{ marginTop: 16 }}>
            <div className="section-title">
              <Icon name="star" size={16} />
              错题（已自动加入错题本）
            </div>
            {wrongQs.map((q) => (
              <div key={q.id} className="wrong-item">
                <div className="q-type-tag">{TYPE_LABEL[q.type]}</div>
                <p style={{ margin: '0 0 6px', fontSize: 14, whiteSpace: 'pre-wrap' }}>{q.stem}</p>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                  正确答案：{q.answer} ｜ 你的答案：{answers[q.id] || '未答'}
                </p>
                {q.analysis && (
                  <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>
                    解析：{q.analysis}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  // ---------- 答题中 ----------
  const pct = (answeredCount / Math.max(1, total)) * 100

  return (
    <div className="quiz-shell">
      <div className="quiz-top">
        <button className="btn btn-ghost btn-sm" onClick={onExit}>
          <Icon name="back" size={15} />
          退出
        </button>
        <span className="quiz-subject">
          <Icon name="book" size={15} />
          {subjectName || '练习'}
        </span>
        <div className="quiz-progress-wrap">
          <ProgressRing pct={pct} size={30} stroke={3.5} />
          <span className="quiz-progress-label">
            {answeredCount}/{total}
          </span>
        </div>
        <span className={`quiz-timer ${timeLeft <= 60 ? 'warn' : ''}`}>
          <Icon name="timer" size={15} />
          {fmtTime(timeLeft)}
        </span>
      </div>

      {loading ? (
        <div className="empty">正在选题…</div>
      ) : (
        <div key={pageIndex} style={{ animation: 'slideIn 0.3s cubic-bezier(0.22,0.8,0.36,1)' }}>
          {pageQuestions.map((q) => {
            const idx = questions.indexOf(q) + 1
            const isRevealed = revealed[q.id]
            const ans = answers[q.id] || ''
            const isShort = q.type === 'short'

            return (
              <div className="quiz-card" key={q.id}>
                <div className="q-type-tag">
                  {TYPE_LABEL[q.type]} · 第 {idx} 题 / 共 {total}
                </div>
                <p className="q-stem">{q.stem}</p>

                {(q.type === 'single' || q.type === 'multiple') && (
                  <div>
                    {q.options?.map((opt, i) => {
                      const letter = String.fromCharCode(65 + i)
                      const selected = q.type === 'single' ? ans === letter : ans.includes(letter)
                      let cls = 'option'
                      if (isRevealed) {
                        const correctSet = q.answer.split('')
                        if (correctSet.includes(letter)) cls += ' correct'
                        else if (selected) cls += ' wrong'
                      } else if (selected) {
                        cls += ' selected'
                      }
                      return (
                        <button
                          key={i}
                          className={cls}
                          disabled={isRevealed}
                          onClick={() => {
                            if (q.type === 'single') setAnswer(q.id, letter)
                            else {
                              const has = ans.includes(letter)
                              const next = has
                                ? ans.replace(letter, '')
                                : (ans + letter).split('').sort().join('')
                              setAnswer(q.id, next)
                            }
                          }}
                        >
                          <span className="key">{letter}</span>
                          <span style={{ whiteSpace: 'pre-wrap' }}>{opt}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {q.type === 'judge' && (
                  <div className="row" style={{ marginTop: 6 }}>
                    {['对', '错'].map((v) => {
                      const selected = ans === v
                      let cls = 'option'
                      if (isRevealed) {
                        if (q.answer === v) cls += ' correct'
                        else if (selected) cls += ' wrong'
                      } else if (selected) {
                        cls += ' selected'
                      }
                      return (
                        <button
                          key={v}
                          className={cls}
                          style={{ justifyContent: 'center' }}
                          disabled={isRevealed}
                          onClick={() => setAnswer(q.id, v)}
                        >
                          {v}
                        </button>
                      )
                    })}
                  </div>
                )}

                {(q.type === 'fill' || isShort) && (
                  <textarea
                    className="textarea"
                    style={{ minHeight: isShort ? 90 : 48 }}
                    placeholder={isShort ? '写出你的答案（可对照解析自评）' : '填写答案'}
                    value={ans}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    disabled={isRevealed}
                  />
                )}

                {!isRevealed ? (
                  <div className="quiz-actions">
                    <button className="btn btn-primary" disabled={!ans.trim()} onClick={() => reveal(q)}>
                      <Icon name="check" size={15} />
                      确认作答
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="analysis">
                      <div
                        className={`verdict ${
                          correct[q.id] ? 'ok' : q.type === 'short' && !selfGraded[q.id] ? '' : 'bad'
                        }`}
                      >
                        {q.type === 'short' && !selfGraded[q.id] ? (
                          '请对照解析自评'
                        ) : correct[q.id] ? (
                          <>
                            <Icon name="check" size={16} /> 回答正确
                          </>
                        ) : (
                          <>✗ 回答错误</>
                        )}
                      </div>
                      <p>
                        <b>正确答案：</b>
                        {q.answer}
                      </p>
                      {q.analysis && (
                        <p>
                          <b>解析：</b>
                          {q.analysis}
                        </p>
                      )}
                      {q.knowledgePoint && <p className="kp">知识点：{q.knowledgePoint}</p>}
                    </div>

                    {q.type === 'short' && !selfGraded[q.id] && (
                      <div className="quiz-actions">
                        <button className="btn btn-primary btn-sm" onClick={() => selfGrade(q, true)}>
                          答对了
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => selfGrade(q, false)}>
                          答错了
                        </button>
                      </div>
                    )}

                    <div className="q-tools">
                      <button className={`icon-btn ${favs[q.id] ? 'on' : ''}`} onClick={() => handleFav(q)}>
                        <Icon name="star" size={15} />
                        {favs[q.id] ? '已收藏' : '收藏'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )
          })}

          {pageAllRevealed && (
            <div className="quiz-actions" style={{ justifyContent: 'flex-end' }}>
              {isLastPage ? (
                <button className="btn btn-primary" onClick={doFinish}>
                  <Icon name="target" size={15} />
                  交卷
                </button>
              ) : (
                <button className="btn btn-primary" onClick={nextPage}>
                  下一组
                  <Icon name="chevron" size={15} />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="kbd-hint">
        {per === 1 ? '键盘：1-4 选项 · Enter 确认/下一题' : '键盘：Enter 确认 · 答完两题后翻页'}
      </div>
    </div>
  )
}
