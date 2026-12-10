import { useEffect, useRef, useState } from 'react'
import {
  listQuestions,
  listMaterials,
  addQuestions,
  addMaterial,
  deleteMaterial,
  listSubjects
} from '../lib/db'
import { parseFile, isSupported } from '../lib/parsers'
import { generateQuestions, distributeTypes } from '../lib/questionBank'
import { useToast } from './Toast'
import { TYPE_LABEL, type MaterialChunk, type Question, type QuestionType, type QuizConfig, type Subject } from '../types'

const ALL_TYPES: QuestionType[] = ['single', 'multiple', 'judge', 'fill', 'short']

export default function SubjectDetailPage({
  subjectId,
  onBack,
  onStartQuiz,
  onGoPlan
}: {
  subjectId: string
  onBack: () => void
  onStartQuiz: (config: QuizConfig) => void
  onGoPlan: () => void
}) {
  const toast = useToast()
  const [subject, setSubject] = useState<Subject | null>(null)
  const [materials, setMaterials] = useState<MaterialChunk[]>([])
  const [questions, setQuestions] = useState<Question[]>([])

  const [parsing, setParsing] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // 生成题库
  const [genTypes, setGenTypes] = useState<QuestionType[]>(['single', 'multiple', 'judge'])
  const [genCount, setGenCount] = useState(20)
  const [generating, setGenerating] = useState(false)
  const [genProgress, setGenProgress] = useState<{ done: number; total: number } | null>(null)

  // 开始练习配置
  const [showQuizConfig, setShowQuizConfig] = useState(false)

  async function refresh() {
    const subs = await listSubjects()
    setSubject(subs.find((s) => s.id === subjectId) || null)
    setMaterials(await listMaterials(subjectId))
    setQuestions(await listQuestions(subjectId))
  }

  useEffect(() => {
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId])

  async function handleFiles(files: FileList | File[]) {
    const list = Array.from(files)
    if (list.length === 0) return
    setParsing(true)
    let ok = 0
    for (const f of list) {
      if (!isSupported(f.name)) {
        toast(`跳过不支持的文件：${f.name}`)
        continue
      }
      try {
        const parsed = await parseFile(f)
        if (parsed.warning) toast(parsed.warning)
        if (!parsed.text.trim()) {
          toast(`「${f.name}」没有提取到文字，请改用粘贴文本`)
          continue
        }
        await addMaterial({
          id: crypto.randomUUID(),
          subjectId,
          fileName: parsed.fileName,
          text: parsed.text,
          createdAt: Date.now()
        })
        ok++
      } catch (e: any) {
        toast(`解析失败：${f.name} - ${e?.message || e}`)
      }
    }
    setParsing(false)
    if (ok > 0) {
      await refresh()
      toast(`已添加 ${ok} 份资料`)
    }
  }

  async function handlePaste() {
    const t = pasteText.trim()
    if (!t) return
    await addMaterial({
      id: crypto.randomUUID(),
      subjectId,
      fileName: '粘贴文本',
      text: t,
      createdAt: Date.now()
    })
    setPasteText('')
    await refresh()
    toast('已添加文本资料')
  }

  function toggleGenType(t: QuestionType) {
    setGenTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))
  }

  async function handleGenerate() {
    if (genTypes.length === 0) {
      toast('至少选一种题型')
      return
    }
    const materialText = materials.map((m) => m.text).join('\n\n')
    if (!materialText.trim()) {
      toast('请先上传或粘贴复习资料')
      return
    }
    setGenerating(true)
    setGenProgress({ done: 0, total: genCount })
    try {
      const qs = await generateQuestions({
        subjectName: subject?.name || '本科目',
        materialText,
        types: genTypes,
        count: genCount,
        onProgress: (done, total) => setGenProgress({ done, total })
      })
      if (qs.length === 0) {
        toast('AI 没有产出题目，请检查资料内容或稍后重试')
      } else {
        await addQuestions(qs.map((q) => ({ ...q, subjectId })))
        await refresh()
        toast(`成功生成 ${qs.length} 道题`)
      }
    } catch (e: any) {
      toast(`生成失败：${e?.message || e}`)
    } finally {
      setGenerating(false)
      setGenProgress(null)
    }
  }

  const typeCounts = typeCountMap(questions)
  const hasQuestions = questions.length > 0

  return (
    <div className="page">
      <div className="row" style={{ marginBottom: 6 }}>
        <button className="btn btn-ghost btn-sm" onClick={onBack}>
          ← 返回
        </button>
        <div className="spacer" style={{ flex: 1 }} />
        {subject?.examDate && <span className="chip ghost">考试 {subject.examDate}</span>}
        <button className="btn btn-ghost btn-sm" onClick={onGoPlan}>
          安排复习
        </button>
      </div>
      <h1 className="page-title">{subject?.name || '科目'}</h1>
      <p className="page-sub">上传资料 → 生成题库 → 开始练习。生成一次后可反复练习，不用每次等 AI。</p>

      {/* 上传区 */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div
          className={`dropzone ${drag ? 'drag' : ''}`}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            handleFiles(e.dataTransfer.files)
          }}
        >
          {parsing ? (
            '正在解析…'
          ) : (
            <>
              <div style={{ fontSize: 28, marginBottom: 8 }}>⬆</div>
              <div>
                点击或拖入资料文件，<b>支持 PDF / Word(.docx) / PPT(.pptx) / txt / md</b>
              </div>
              <div style={{ fontSize: 12, marginTop: 6 }}>
                扫描版 PDF 和手写笔记请用下面的「粘贴文本」
              </div>
            </>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept=".pdf,.docx,.pptx,.txt,.md,.markdown"
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files)
            e.target.value = ''
          }}
        />

        <label className="label" style={{ marginTop: 18 }}>
          或者直接粘贴文字（扫描件、手写笔记、网上资料都行）
        </label>
        <textarea
          className="textarea"
          placeholder="把要复习的文字粘贴到这里…"
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
        />
        <div style={{ marginTop: 10 }}>
          <button className="btn btn-ghost btn-sm" onClick={handlePaste} disabled={!pasteText.trim()}>
            添加为资料
          </button>
        </div>

        {materials.length > 0 && (
          <div style={{ marginTop: 14 }}>
            {materials.map((m) => (
              <div className="list-item" key={m.id}>
                <div className="grow">
                  <h4>{m.fileName}</h4>
                  <p>{m.text.length} 字符</p>
                </div>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    await deleteMaterial(m.id)
                    await refresh()
                  }}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 生成题库 */}
      <div className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ margin: '0 0 4px' }}>生成题库</h3>
        <p className="muted" style={{ fontSize: 13, margin: '0 0 12px' }}>
          选择题型和数量，AI 会基于资料出题并附解析。题量越大耗时越长。
        </p>

        <label className="label">题型</label>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {ALL_TYPES.map((t) => (
            <button
              key={t}
              className={`btn btn-sm ${genTypes.includes(t) ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => toggleGenType(t)}
            >
              {TYPE_LABEL[t]}
            </button>
          ))}
        </div>

        <label className="label">数量</label>
        <div className="row">
          {[10, 20, 30, 50].map((n) => (
            <button
              key={n}
              className={`btn btn-sm ${genCount === n ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setGenCount(n)}
            >
              {n} 道
            </button>
          ))}
        </div>

        <div style={{ marginTop: 16 }} className="row">
          <button className="btn btn-primary" onClick={handleGenerate} disabled={generating || parsing}>
            {generating ? '生成中…' : '开始生成'}
          </button>
          {genProgress && (
            <span className="muted" style={{ fontSize: 13 }}>
              {genProgress.done}/{genProgress.total}
            </span>
          )}
        </div>
        {genProgress && (
          <div className="progress-bar" style={{ marginTop: 12 }}>
            <div style={{ width: `${(genProgress.done / Math.max(1, genProgress.total)) * 100}%` }} />
          </div>
        )}
      </div>

      {/* 题库 */}
      <div className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ margin: '0 0 4px' }}>题库</h3>
        {hasQuestions ? (
          <>
            <p className="muted" style={{ fontSize: 13, margin: '0 0 10px' }}>
              共 {questions.length} 道：
              {ALL_TYPES.filter((t) => typeCounts[t])
                .map((t) => `${TYPE_LABEL[t]} ${typeCounts[t]}`)
                .join(' / ')}
            </p>
            <button className="btn btn-primary" onClick={() => setShowQuizConfig(true)}>
              开始练习 →
            </button>
          </>
        ) : (
          <div className="empty" style={{ padding: '20px 0' }}>
            题库还是空的，先上传资料并生成题库
          </div>
        )}
      </div>

      {/* 练习配置弹窗 */}
      {showQuizConfig && (
        <QuizConfigModal
          available={typeCounts}
          total={questions.length}
          onClose={() => setShowQuizConfig(false)}
          onStart={(config) => {
            setShowQuizConfig(false)
            onStartQuiz(config)
          }}
        />
      )}
    </div>
  )
}

function typeCountMap(qs: Question[]): Partial<Record<QuestionType, number>> {
  const m: Partial<Record<QuestionType, number>> = {}
  for (const q of qs) m[q.type] = (m[q.type] || 0) + 1
  return m
}

function QuizConfigModal({
  available,
  total,
  onClose,
  onStart
}: {
  available: Partial<Record<QuestionType, number>>
  total: number
  onClose: () => void
  onStart: (config: QuizConfig) => void
}) {
  const typesWithData = ALL_TYPES.filter((t) => (available[t] || 0) > 0)
  const [types, setTypes] = useState<QuestionType[]>(typesWithData)
  const [count, setCount] = useState(Math.min(20, total))
  const [duration, setDuration] = useState(10)
  const [perScreen, setPerScreen] = useState<1 | 2>(1)

  const pool = types.reduce((s, t) => s + (available[t] || 0), 0)

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>练习设置</h3>
        <label className="label">题型（只显示题库里有的）</label>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {typesWithData.map((t) => (
            <button
              key={t}
              className={`btn btn-sm ${types.includes(t) ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))}
            >
              {TYPE_LABEL[t]} ({available[t]})
            </button>
          ))}
        </div>

        <label className="label">题量（可用 {pool} 道）</label>
        <input
          className="input"
          type="number"
          min={1}
          max={pool}
          value={count}
          onChange={(e) => setCount(Math.max(1, Math.min(pool, Number(e.target.value) || 1)))}
        />

        <label className="label">限时（分钟）</label>
        <div className="row">
          {[5, 10, 15, 30].map((m) => (
            <button
              key={m}
              className={`btn btn-sm ${duration === m ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setDuration(m)}
            >
              {m} 分钟
            </button>
          ))}
        </div>

        <label className="label">每屏题数</label>
        <div className="row">
          {[1, 2].map((n) => (
            <button
              key={n}
              className={`btn btn-sm ${perScreen === n ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setPerScreen(n as 1 | 2)}
            >
              {n} 题
            </button>
          ))}
        </div>

        <div className="row" style={{ marginTop: 22 }}>
          <button className="btn btn-primary" onClick={() => onStart({ subjectId: '', types, count, durationMin: duration, questionsPerScreen: perScreen })}>
            开始答题
          </button>
          <button className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
        </div>
      </div>
    </div>
  )
}
