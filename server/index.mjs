/**
 * AI 代理后端：
 * - 持有 DeepSeek/OpenAI 兼容 key（来自服务端环境变量，前端永远拿不到）
 * - 提供 /api/ai/chat 流式代理
 * - 简单按 IP 限流
 * - 生产模式下托管前端 dist/ 静态文件
 */
import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import fastifyStatic from '@fastify/static'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const PORT = Number(process.env.PORT || 8787)
const AI_BASE = process.env.AI_BASE_URL || 'https://api.deepseek.com/v1'
const AI_KEY = process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY || ''
const AI_MODEL = process.env.AI_MODEL || 'deepseek-chat'

// 限流：每 IP 每天最多 N 次 AI 请求（默认 200，可通过环境变量调整）
const DAILY_LIMIT = Number(process.env.DAILY_LIMIT || 200)
const usage = new Map() // ip -> { date: 'YYYY-MM-DD', count: number }

function today() {
  return new Date().toISOString().slice(0, 10)
}

function checkLimit(ip) {
  const rec = usage.get(ip)
  const t = today()
  if (!rec || rec.date !== t) {
    usage.set(ip, { date: t, count: 0 })
    return { allowed: true, remaining: DAILY_LIMIT }
  }
  if (rec.count >= DAILY_LIMIT) return { allowed: false, remaining: 0 }
  rec.count++
  return { allowed: true, remaining: DAILY_LIMIT - rec.count }
}

const app = Fastify({ logger: false, bodyLimit: 32 * 1024 * 1024 })

await app.register(cors, { origin: true })

app.get('/api/health', async () => ({
  ok: true,
  hasKey: Boolean(AI_KEY),
  model: AI_MODEL
}))

app.post('/api/ai/chat', async (req, reply) => {
  const body = req.body || {}
  const { messages, json = false, temperature = 0.7, stream = false } = body

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip

  // 用户自带的 key（设置页填的）优先，用他们的额度；没有才走服务端公共 key 并限流
  const userKey = String(req.headers['x-user-api-key'] || '').trim()
  let key = userKey || AI_KEY
  if (!userKey) {
    const limit = checkLimit(ip)
    if (!limit.allowed) {
      return reply.code(429).send({ error: `今日 AI 次数已用完（${DAILY_LIMIT} 次/天），请明天再试` })
    }
  }

  if (!key) {
    return reply.code(503).send({ error: '服务端未配置公共 AI key，请在「设置」页填写你自己的 API key（DeepSeek 官方领取）' })
  }
  if (!Array.isArray(messages) || messages.length === 0) {
    return reply.code(400).send({ error: 'messages 不能为空' })
  }

  const payload = {
    model: AI_MODEL,
    messages,
    temperature,
    stream
  }
  if (json) payload.response_format = { type: 'json_object' }

  let upstream
  try {
    upstream = await fetch(`${AI_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(180_000)
    })
  } catch (e) {
    return reply.code(502).send({ error: '请求 AI 服务失败：' + (e?.message || String(e)) })
  }

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => '')
    return reply.code(502).send({ error: `AI 服务返回 ${upstream.status}：${text.slice(0, 500)}` })
  }

  if (!stream) {
    const data = await upstream.json().catch(() => ({}))
    const content = data?.choices?.[0]?.message?.content ?? ''
    return reply.send({ content })
  }

  // 流式：把 upstream SSE 原样转给前端
  reply.raw.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  })
  reply.hijack()

  const reader = upstream.body.getReader()
  const decoder = new TextDecoder()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      reply.raw.write(decoder.decode(value, { stream: true }))
    }
  } catch {
    // 客户端断连等，忽略
  } finally {
    reply.raw.end()
  }
})

// 生产模式：托管前端构建产物
const distDir = path.join(ROOT, 'dist')
if (process.env.NODE_ENV !== 'development') {
  try {
    await app.register(fastifyStatic, { root: distDir, wildcard: false })
    app.setNotFoundHandler((req, reply) => {
      if (req.raw.url?.startsWith('/api')) {
        return reply.code(404).send({ error: 'not found' })
      }
      return reply.sendFile('index.html')
    })
  } catch {
    /* dist 不存在时跳过（开发阶段） */
  }
}

await app.listen({ port: PORT, host: '0.0.0.0' })
console.log(`API server on http://0.0.0.0:${PORT} (key: ${AI_KEY ? '已配置' : '未配置'})`)
