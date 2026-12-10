/**
 * 浏览器端资料解析：
 * - PDF（文字版）→ pdfjs-dist
 * - Word .docx → mammoth
 * - PPT .pptx → jszip 提取幻灯片 XML 文本
 * - 文本类 → 直接读
 * 扫描版 PDF / 图片 OCR 后续可加（一期先提示用户粘贴文本）
 */

export interface ParsedFile {
  fileName: string
  text: string
  pages?: number
  warning?: string
}

export function isSupported(fileName: string): boolean {
  const ext = fileName.toLowerCase().split('.').pop() || ''
  return ['pdf', 'docx', 'txt', 'md', 'markdown', 'pptx'].includes(ext)
}

export async function parseFile(file: File): Promise<ParsedFile> {
  const name = file.name
  const ext = name.toLowerCase().split('.').pop() || ''

  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    return { fileName: name, text: await file.text() }
  }
  if (ext === 'pdf') return parsePdf(file)
  if (ext === 'docx') return parseDocx(file)
  if (ext === 'pptx') return parsePptx(file)
  throw new Error(`不支持的格式：.${ext}（支持 pdf/docx/pptx/txt/md）`)
}

async function parsePdf(file: File): Promise<ParsedFile> {
  const pdfjs = await import('pdfjs-dist')
  const workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString()
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

  const buf = await file.arrayBuffer()
  const doc = await pdfjs.getDocument({ data: buf }).promise
  let text = ''
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const line = content.items.map((it: any) => it.str || '').join('')
    pages.push(line)
    text += `\n[第${i}页]\n` + line
  }
  if (!text.trim()) {
    return {
      fileName: file.name,
      text: '',
      pages: doc.numPages,
      warning: 'PDF 中没有提取到文字（可能是扫描版），请改用粘贴文本或拍照后手动录入'
    }
  }
  return { fileName: file.name, text: text.trim(), pages: doc.numPages }
}

async function parseDocx(file: File): Promise<ParsedFile> {
  const mammoth = await import('mammoth')
  const buf = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer: buf })
  return { fileName: file.name, text: result.value.trim() }
}

async function parsePptx(file: File): Promise<ParsedFile> {
  const JSZip = (await import('jszip')).default
  const buf = await file.arrayBuffer()
  const zip = await JSZip.loadAsync(buf)
  const slideFiles = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/)?.[1] || 0)
      const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] || 0)
      return na - nb
    })
  const parts: string[] = []
  for (const name of slideFiles) {
    const xml = await zip.files[name].async('string')
    const texts = [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) =>
      m[1]
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .trim()
    )
    const joined = texts.filter(Boolean).join(' | ')
    if (joined) parts.push(joined)
  }
  return {
    fileName: file.name,
    text: parts.map((p, i) => `[第${i + 1}页/幻灯片]\n${p}`).join('\n\n').trim(),
    pages: parts.length
  }
}
