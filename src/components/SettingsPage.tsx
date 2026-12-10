import { useEffect, useState } from 'react'
import { exportAll, importAll } from '../lib/db'
import { useToast } from './Toast'
import { Icon } from './Icons'

export default function SettingsPage() {
  const toast = useToast()
  const [userKey, setUserKey] = useState(() => localStorage.getItem('exam-prep:user-key') || '')
  const [showKey, setShowKey] = useState(false)
  const [health, setHealth] = useState<{ hasKey: boolean; model: string } | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth(null))
  }, [])

  function saveKey() {
    localStorage.setItem('exam-prep:user-key', userKey.trim())
    toast(userKey.trim() ? '已保存自己的 API key' : '已清除，将使用服务端公共 key')
  }

  async function handleExport() {
    const data = await exportAll()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    const name = `期末冲刺备份-${new Date().toISOString().slice(0, 10)}.json`
    a.download = name
    a.click()
    URL.revokeObjectURL(a.href)
    toast('已导出备份文件')
  }

  async function handleImport(file: File) {
    if (!confirm('导入会覆盖/合并现有数据，确定继续？')) return
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      await importAll(data)
      toast('导入完成，请刷新页面')
    } catch (e: any) {
      toast('导入失败：' + (e?.message || e))
    }
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="subject-icon" style={{ width: 40, height: 40 }}>
          <Icon name="settings" size={20} />
        </span>
        设置
      </h1>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 className="section-title" style={{ margin: '0 0 4px' }}>
          <Icon name="wand" size={17} />
          AI 服务
        </h3>
        <p className="muted" style={{ fontSize: 13 }}>
          默认使用站点配置的公共 key。也可以填自己的 DeepSeek key（只存在本机浏览器，请求时发给后端
          转发，不经过任何第三方）。
        </p>
        {health && (
          <p className="muted" style={{ fontSize: 13 }}>
            服务端状态：{health.hasKey ? `公共 key 已配置（模型 ${health.model}）` : '公共 key 未配置，请填自己的 key'}
          </p>
        )}
        <label className="label">自己的 API key（可选）</label>
        <div className="row">
          <input
            className="input"
            type={showKey ? 'text' : 'password'}
            placeholder="sk-...（留空则用公共 key）"
            value={userKey}
            onChange={(e) => setUserKey(e.target.value)}
            style={{ flex: 1 }}
          />
          <button className="btn btn-ghost btn-sm" onClick={() => setShowKey((v) => !v)}>
            {showKey ? '隐藏' : '显示'}
          </button>
          <button className="btn btn-primary btn-sm" onClick={saveKey}>
            保存
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 className="section-title" style={{ margin: '0 0 4px' }}>
          <Icon name="file" size={17} />
          数据管理
        </h3>
        <p className="muted" style={{ fontSize: 13 }}>
          所有数据（科目、资料、题库、错题、计划）都存在本机浏览器里，不上传服务器。换电脑或清缓存前请先导出备份。
        </p>
        <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-ghost" onClick={handleExport}>
            导出全部数据
          </button>
          <label className="btn btn-ghost" style={{ display: 'inline-flex', alignItems: 'center' }}>
            导入备份
            <input
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handleImport(f)
                e.target.value = ''
              }}
            />
          </label>
          <button
            className="btn btn-danger"
            onClick={async () => {
              if (!confirm('确定清空所有本地数据？此操作不可恢复！')) return
              const req = indexedDB.deleteDatabase('exam-prep')
              req.onsuccess = () => location.reload()
              req.onerror = () => toast('清空失败')
            }}
          >
            清空全部数据
          </button>
        </div>
      </div>

      <div className="card">
        <h3 className="section-title" style={{ margin: '0 0 4px' }}>
          <Icon name="book" size={17} />
          关于
        </h3>
        <p className="muted" style={{ fontSize: 13, lineHeight: 1.8 }}>
          期末冲刺 v0.2 · 上传资料 → AI 生成题库 → 答题练习 → 错题本/收藏 → 复习规划。
          <br />
          键盘操作：数字键选选项，Enter 确认/翻页，答完可收藏题目、错题自动进错题本。
          <br />
          浏览器限制：页面关闭后桌面通知无法触发，复习提醒以页面内提示为准。
        </p>
      </div>
    </div>
  )
}
