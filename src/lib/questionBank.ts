import type { Question, QuestionType } from '../types'
import { aiChat, parseJSON, type ChatMessage } from './ai'

const CHUNK_SIZE = 6000 // 每次送给模型的资料字符数上限（避免超长/超时）

const SYSTEM_PROMPT = `你是一位严谨的大学期末复习出题老师。根据提供的复习资料，生成高质量练习题。
要求：
1. 题目必须严格基于资料内容，不得编造资料中没有的知识点。
2. 选择题选项必须清晰、无歧义，答案唯一（多选题可有多个正确选项）。
3. 每题必须附带解析：说明为什么选这个答案、考察什么知识点。
4. 判断题的答案只能是"对"或"错"。
5. 填空题、简答题的答案要简洁准确。
6. 严格按照要求的 JSON 格式输出，不要输出 JSON 以外的任何文字。`

const JSON_SCHEMA_DOC = `输出格式（JSON 对象）：
{
  "questions": [
    {
      "type": "single | multiple | judge | fill | short",
      "stem": "题干",
      "options": ["选项内容1", "选项内容2"],  // 仅选择题需要，不含 A/B/C/D 前缀；判断题/填空/简答不要此字段
      "answer": "对于选择题填字母如 'B' 或 'AC'；判断题填 '对' 或 '错'；填空/简答填答案文本",
      "analysis": "解析，1-3 句",
      "knowledgePoint": "考察的知识点名称"
    }
  ]
}`

const TYPE_CN: Record<QuestionType, string> = {
  single: '单选题',
  multiple: '多选题',
  judge: '判断题',
  fill: '填空题',
  short: '简答题'
}

export interface GenerateOptions {
  subjectName: string
  materialText: string
  types: QuestionType[]
  count: number
  onProgress?: (done: number, total: number) => void
}

/** 把题型按数量分配：尽量均匀分配，余数给靠前的题型 */
export function distributeTypes(types: QuestionType[], count: number): { type: QuestionType; n: number }[] {
  if (types.length === 0) types = ['single']
  const base = Math.floor(count / types.length)
  const rest = count % types.length
  return types.map((t, i) => ({ type: t, n: base + (i < rest ? 1 : 0) }))
}

export async function generateQuestions(opts: GenerateOptions): Promise<Question[]> {
  const chunks = splitText(opts.materialText, CHUNK_SIZE)
  if (chunks.length === 0) throw new Error('资料文本为空，无法出题')

  const dist = distributeTypes(opts.types, opts.count).filter((d) => d.n > 0)
  const total = dist.reduce((s, d) => s + d.n, 0)
  const all: Question[] = []
  let done = 0

  for (const item of dist) {
    // 每个题型分组分别生成，避免单次请求过长
    const perGroup = Math.min(item.n, 10)
    let remaining = item.n
    while (remaining > 0) {
      const take = Math.min(perGroup, remaining)
      const qs = await generateBatch(opts.subjectName, opts.materialText, chunks, item.type, take)
      all.push(...qs)
      remaining -= qs.length
      done += qs.length
      opts.onProgress?.(Math.min(done, total), total)
      if (qs.length === 0) break // 模型没返回，防止死循环
    }
  }

  return all.slice(0, opts.count).map((q) => normalizeQuestion(q))
}

async function generateBatch(
  subjectName: string,
  materialText: string,
  chunks: string[],
  type: QuestionType,
  n: number
): Promise<Question[]> {
  // 从资料中挑相关段落：优先全部资料（截断到上限），小资料直接用
  const material = materialText.slice(0, CHUNK_SIZE * 3)

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `科目：${subjectName}
请基于以下复习资料生成 ${n} 道【${TYPE_CN[type]}】。

${JSON_SCHEMA_DOC}

复习资料：
${material}`
    }
  ]

  const raw = await aiChat(messages, { json: true, temperature: 0.6 })
  const parsed = parseJSON<{ questions?: any[] }>(raw)
  const list: any[] = Array.isArray(parsed) ? parsed : parsed.questions || []
  return list
    .map((q) => normalizeQuestion(q))
    .filter((q): q is Question => Boolean(q))
    .slice(0, n)
    .map((q) => ({ ...q, type })) as Question[]
}

function normalizeQuestion(q: any): Question {
  const type: QuestionType = ['single', 'multiple', 'judge', 'fill', 'short'].includes(q.type)
    ? q.type
    : 'single'
  let options: string[] | undefined
  if (type === 'single' || type === 'multiple') {
    if (Array.isArray(q.options) && q.options.length >= 2) {
      options = q.options.map((o: any) => String(o).replace(/^[A-Da-d][.、:：]\s*/, '').trim())
    }
  }
  let answer = String(q.answer ?? '').trim()
  if (type === 'judge') {
    if (['对', '正确', '√', 'T', 'true'].includes(answer)) answer = '对'
    else if (['错', '错误', '×', 'F', 'false'].includes(answer)) answer = '错'
  }
  if (type === 'single' || type === 'multiple') {
    answer = answer.toUpperCase().replace(/[^A-D]/g, '')
  }
  return {
    id: crypto.randomUUID(),
    subjectId: '',
    type,
    stem: String(q.stem ?? '').trim(),
    options,
    answer,
    analysis: String(q.analysis ?? '').trim(),
    knowledgePoint: q.knowledgePoint ? String(q.knowledgePoint).trim() : undefined
  }
}

function splitText(text: string, size: number): string[] {
  const t = text.trim()
  if (!t) return []
  if (t.length <= size) return [t]
  const chunks: string[] = []
  let i = 0
  while (i < t.length) {
    chunks.push(t.slice(i, i + size))
    i += size
  }
  return chunks
}
