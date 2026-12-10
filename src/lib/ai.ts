/**
 * 前端 AI 调用封装：只调用自家后端 /api/ai/chat，key 在服务端。
 * 用户可在设置里填自己的 key（存浏览器），随请求头 X-User-Api-Key 传给后端覆盖。
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

function userKeyHeader(): Record<string, string> {
  const key = localStorage.getItem('exam-prep:user-key') || ''
  return key ? { 'X-User-Api-Key': key } : {}
}

export async function aiChat(
  messages: ChatMessage[],
  opts: { json?: boolean; temperature?: number } = {}
): Promise<string> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...userKeyHeader() },
    body: JSON.stringify({ messages, json: opts.json ?? false, temperature: opts.temperature ?? 0.7 })
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
    throw new Error(err.error || `请求失败 ${res.status}`)
  }
  const data = await res.json()
  return data.content || ''
}

export async function aiChatStream(
  messages: ChatMessage[],
  onDelta: (text: string) => void
): Promise<void> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...userKeyHeader() },
    body: JSON.stringify({ messages, stream: true })
  })
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
    throw new Error(err.error || `请求失败 ${res.status}`)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop() || ''
    for (const line of lines) {
      const t = line.trim()
      if (!t.startsWith('data:')) continue
      const payload = t.slice(5).trim()
      if (payload === '[DONE]') continue
      try {
        const j = JSON.parse(payload)
        const delta = j?.choices?.[0]?.delta?.content
        if (delta) onDelta(delta)
      } catch {
        /* 忽略不完整 JSON */
      }
    }
  }
}

/** 把模型输出的 JSON 文本解析成对象（容忍 ```json 包裹） */
export function parseJSON<T>(raw: string): T {
  let t = raw.trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence) t = fence[1].trim()
  const start = t.indexOf('{')
  const arrStart = t.indexOf('[')
  let from = start
  if (from === -1 || (arrStart !== -1 && arrStart < from)) from = arrStart
  if (from === -1) throw new Error('模型输出中没有 JSON')
  t = t.slice(from)
  try {
    return JSON.parse(t) as T
  } catch {
    // 尝试从尾部截断位置再解析
    for (let end = t.length; end > 0; end -= 50) {
      try {
        return JSON.parse(t.slice(0, end)) as T
      } catch {
        /* keep trying */
      }
    }
    throw new Error('JSON 解析失败')
  }
}
