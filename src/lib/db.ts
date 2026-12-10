import { openDB, type IDBPDatabase } from 'idb'
import type {
  Subject,
  Question,
  MaterialChunk,
  QuizSession,
  WrongEntry,
  StudyPlan,
  Settings
} from '../types'

let dbPromise: Promise<IDBPDatabase> | null = null

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB('exam-prep', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('subjects')) {
          db.createObjectStore('subjects', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('questions')) {
          const s = db.createObjectStore('questions', { keyPath: 'id' })
          s.createIndex('subjectId', 'subjectId')
          s.createIndex('knowledgePoint', 'knowledgePoint')
        }
        if (!db.objectStoreNames.contains('materials')) {
          const s = db.createObjectStore('materials', { keyPath: 'id' })
          s.createIndex('subjectId', 'subjectId')
        }
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('wrong')) {
          db.createObjectStore('wrong', { keyPath: 'questionId' })
        }
        if (!db.objectStoreNames.contains('fav')) {
          db.createObjectStore('fav', { keyPath: 'questionId' })
        }
        if (!db.objectStoreNames.contains('plans')) {
          db.createObjectStore('plans', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' })
        }
      }
    })
  }
  return dbPromise
}

// ---------- Subjects ----------
export async function listSubjects(): Promise<Subject[]> {
  const db = await getDB()
  const all = await db.getAll('subjects')
  return all.sort((a, b) => a.createdAt - b.createdAt)
}
export async function addSubject(s: Subject) {
  const db = await getDB()
  await db.put('subjects', s)
}
export async function deleteSubject(id: string) {
  const db = await getDB()
  await db.delete('subjects', id)
  // 级联删除该科目的题目和资料
  const qs = await db.getAllFromIndex('questions', 'subjectId', id)
  for (const q of qs) await db.delete('questions', q.id)
  const ms = await db.getAllFromIndex('materials', 'subjectId', id)
  for (const m of ms) await db.delete('materials', m.id)
}

// ---------- Materials ----------
export async function addMaterial(m: MaterialChunk) {
  const db = await getDB()
  await db.put('materials', m)
}
export async function listMaterials(subjectId: string): Promise<MaterialChunk[]> {
  const db = await getDB()
  return db.getAllFromIndex('materials', 'subjectId', subjectId)
}
export async function deleteMaterial(id: string) {
  const db = await getDB()
  await db.delete('materials', id)
}

// ---------- Questions ----------
export async function addQuestions(questions: Question[]) {
  const db = await getDB()
  const tx = db.transaction('questions', 'readwrite')
  for (const q of questions) await tx.store.put(q)
  await tx.done
}
export async function listQuestions(subjectId: string): Promise<Question[]> {
  const db = await getDB()
  return db.getAllFromIndex('questions', 'subjectId', subjectId)
}
export async function getQuestion(id: string): Promise<Question | undefined> {
  const db = await getDB()
  return db.get('questions', id)
}
export async function deleteQuestions(ids: string[]) {
  const db = await getDB()
  for (const id of ids) await db.delete('questions', id)
}

// ---------- Sessions ----------
export async function saveSession(s: QuizSession) {
  const db = await getDB()
  await db.put('sessions', s)
}
export async function listSessions(): Promise<QuizSession[]> {
  const db = await getDB()
  const all = await db.getAll('sessions')
  return all.sort((a, b) => b.startedAt - a.startedAt)
}

// ---------- Wrong book ----------
export async function markWrong(questionId: string, subjectId: string) {
  const db = await getDB()
  const cur = await db.get('wrong', questionId)
  const entry: WrongEntry = cur
    ? { ...cur, wrongCount: cur.wrongCount + 1, lastWrongAt: Date.now() }
    : { questionId, subjectId, wrongCount: 1, lastWrongAt: Date.now() }
  await db.put('wrong', entry)
}
export async function unmarkWrong(questionId: string) {
  const db = await getDB()
  await db.delete('wrong', questionId)
}
export async function listWrong(): Promise<WrongEntry[]> {
  const db = await getDB()
  const all = await db.getAll('wrong')
  return all.sort((a, b) => b.lastWrongAt - a.lastWrongAt)
}

// ---------- Plans ----------
export async function savePlan(p: StudyPlan) {
  const db = await getDB()
  await db.put('plans', p)
}
export async function listPlans(): Promise<StudyPlan[]> {
  const db = await getDB()
  const all = await db.getAll('plans')
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

// ---------- Settings ----------
export async function getSettings(): Promise<Settings> {
  const db = await getDB()
  const row = await db.get('settings', 'main')
  if (!row?.value) return { questionsPerScreen: 1 }
  return { questionsPerScreen: 1, ...row.value }
}
export async function saveSettings(s: Settings) {
  const db = await getDB()
  await db.put('settings', { key: 'main', value: s })
}

// ---------- Favs ----------
export async function toggleFav(questionId: string): Promise<boolean> {
  const db = await getDB()
  const cur = await db.get('fav', questionId)
  if (cur) {
    await db.delete('fav', questionId)
    return false
  }
  await db.put('fav', { questionId, at: Date.now() })
  return true
}
export async function listFavs(): Promise<{ questionId: string; at: number }[]> {
  const db = await getDB()
  return db.getAll('fav')
}
export async function isFav(questionId: string): Promise<boolean> {
  const db = await getDB()
  return Boolean(await db.get('fav', questionId))
}

// ---------- 导出/导入 ----------
export async function exportAll() {
  const db = await getDB()
  const data: Record<string, unknown> = {}
  for (const store of ['subjects', 'questions', 'materials', 'sessions', 'wrong', 'plans', 'settings']) {
    data[store] = await db.getAll(store)
  }
  return data
}

export async function importAll(data: Record<string, any>) {
  const db = await getDB()
  for (const store of Object.keys(data)) {
    if (!db.objectStoreNames.contains(store)) continue
    const tx = db.transaction(store, 'readwrite')
    for (const row of data[store] || []) {
      if (store === 'settings') await tx.store.put({ key: 'main', value: row.value })
      else await tx.store.put(row)
    }
    await tx.done
  }
}
