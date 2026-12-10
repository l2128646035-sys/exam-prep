import { useEffect, useState } from 'react'
import { listSubjects, savePlan, listPlans } from '../lib/db'
import { buildPlan, todaySlots } from '../lib/studyPlan'
import { useToast } from './Toast'
import { Icon } from './Icons'
import type { ScheduleSlot, StudyPlan, Subject } from '../types'

interface ItemRow {
  name: string
  examDate: string
  fromSubject?: string
}

export default function PlanPage() {
  const toast = useToast()
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [items, setItems] = useState<ItemRow[]>([{ name: '', examDate: '' }])
  const [dailyMinutes, setDailyMinutes] = useState(60)
  const [plan, setPlan] = useState<StudyPlan | null>(null)
  const [saved, setSaved] = useState<StudyPlan[]>([])
  const [notifOn, setNotifOn] = useState(false)

  useEffect(() => {
    ;(async () => {
      setSubjects(await listSubjects())
      setSaved(await listPlans())
      setNotifOn(typeof Notification !== 'undefined' && Notification.permission === 'granted')
    })()
  }, [])

  function updateItem(i: number, patch: Partial<ItemRow>) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)))
  }

  function addRow() {
    setItems((prev) => [...prev, { name: '', examDate: '' }])
  }

  function pickSubject(i: number, sid: string) {
    const s = subjects.find((x) => x.id === sid)
    if (s) updateItem(i, { name: s.name, examDate: s.examDate || '', fromSubject: sid })
  }

  function handleGenerate() {
    const valid = items.filter((it) => it.name.trim())
    if (valid.length === 0) {
      toast('请至少填写一个科目')
      return
    }
    try {
      const p = buildPlan({
        items: valid.map((it) => ({
          subjectId: it.fromSubject || '',
          name: it.name.trim(),
          examDate: it.examDate || undefined
        })),
        dailyMinutes
      })
      setPlan(p)
      toast('规划已生成')
    } catch (e: any) {
      toast(e?.message || '生成失败')
    }
  }

  async function handleSave() {
    if (!plan) return
    await savePlan(plan)
    setSaved(await listPlans())
    toast('规划已保存')
  }

  // 今天的任务
  const today = todaySlots(plan || saved[0] || ({ schedule: [] } as unknown as StudyPlan))

  // 桌面通知
  async function enableNotify() {
    if (typeof Notification === 'undefined') {
      toast('当前浏览器不支持桌面通知')
      return
    }
    const perm = await Notification.requestPermission()
    setNotifOn(perm === 'granted')
    if (perm === 'granted') {
      toast('已开启通知（注意：页面关闭后通知不会触发，这是浏览器限制）')
    } else {
      toast('未获得通知权限')
    }
  }

  const days = new Map<string, ScheduleSlot[]>()
  if (plan) {
    for (const slot of plan.schedule) {
      if (!days.has(slot.date)) days.set(slot.date, [])
      days.get(slot.date)!.push(slot)
    }
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="subject-icon" style={{ width: 40, height: 40 }}>
          <Icon name="calendar" size={20} />
        </span>
        复习计划
      </h1>
      <p className="page-sub">
        填上几门课和考试日期，生成每天的任务安排。考试越近的科目排得越靠前。
      </p>

      {/* 今天提醒 */}
      {today.length > 0 && (
        <div className="card" style={{ marginBottom: 16, background: 'var(--amber-weak)', borderColor: '#f4d7aa' }}>
          <b style={{ color: 'var(--amber)' }}>📌 今天（{new Date().toLocaleDateString('zh-CN')}）的安排</b>
          <div className="plan-slots" style={{ marginTop: 8 }}>
            {today.map((s, i) => (
              <div className="slot" key={i} style={{ background: '#fff' }}>
                <span>{s.note || '复习'}</span>
                <span className="time">{s.minutes} 分钟</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 10px' }}>要复习的科目</h3>

        {items.map((it, i) => (
          <div className="row" style={{ marginBottom: 8 }} key={i}>
            <input
              className="input"
              placeholder="科目名称（如：计算机网络）"
              value={it.name}
              onChange={(e) => updateItem(i, { name: e.target.value })}
              style={{ flex: 2 }}
            />
            <input
              className="input"
              type="date"
              value={it.examDate}
              onChange={(e) => updateItem(i, { examDate: e.target.value })}
              style={{ flex: 1.2 }}
            />
            {subjects.length > 0 && (
              <select
                className="select"
                style={{ flex: 1 }}
                value={it.fromSubject || ''}
                onChange={(e) => pickSubject(i, e.target.value)}
              >
                <option value="">从科目导入</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}
              disabled={items.length === 1}
            >
              ✕
            </button>
          </div>
        ))}
        <button className="btn btn-ghost btn-sm" onClick={addRow}>
          ＋ 加一门
        </button>

        <label className="label">每天可复习（分钟）</label>
        <div className="row">
          {[30, 60, 90, 120, 180].map((m) => (
            <button
              key={m}
              className={`btn btn-sm ${dailyMinutes === m ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setDailyMinutes(m)}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="row" style={{ marginTop: 18 }}>
          <button className="btn btn-primary" onClick={handleGenerate}>
            <Icon name="calendar" size={15} />
            生成规划
          </button>
          <button className="btn btn-ghost" onClick={enableNotify}>
            {notifOn ? <Icon name="check" size={15} /> : <Icon name="timer" size={15} />}
            {notifOn ? '通知已开启' : '开启桌面通知'}
          </button>
        </div>
      </div>

      {plan && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="row" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>规划结果</h3>
            <div style={{ flex: 1 }} />
            <button className="btn btn-primary btn-sm" onClick={handleSave}>
              <Icon name="check" size={14} />
              保存规划
            </button>
          </div>
          <p className="muted" style={{ fontSize: 13, margin: '0 0 12px' }}>
            从今天排到 {plan.examDate}，每天 {plan.dailyMinutes} 分钟，共 {plan.schedule.length} 个任务。
          </p>
          {[...days.entries()].map(([date, slots]) => (
            <div className="plan-day" key={date}>
              <h4>
                {date}
                {date === new Date().toISOString().slice(0, 10) && (
                  <span className="chip" style={{ marginLeft: 8 }}>今天</span>
                )}
              </h4>
              <div className="plan-slots">
                {slots!.map((s, i) => (
                  <div className="slot" key={i}>
                    <b>{s.note || '复习'}</b>
                    <div className="spacer" />
                    <span className="time">{s.minutes} 分钟</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {saved.length > 0 && (
        <div className="card">
          <h3 style={{ margin: '0 0 10px' }}>已保存的规划</h3>
          {saved.map((p) => (
            <div className="list-item" key={p.id}>
              <div className="grow">
                <h4>{new Date(p.createdAt).toLocaleString('zh-CN')}</h4>
                <p>
                  {p.items.map((i) => i.name).join('、')} · 到 {p.examDate}
                </p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setPlan(p)}>
                查看
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
