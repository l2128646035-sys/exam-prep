import { useState } from 'react'
import { ToastProvider } from './components/Toast'
import { Icon } from './components/Icons'
import SubjectsPage from './components/SubjectsPage'
import SubjectDetailPage from './components/SubjectDetailPage'
import QuizPage from './components/QuizPage'
import WrongBookPage from './components/WrongBookPage'
import PlanPage from './components/PlanPage'
import SettingsPage from './components/SettingsPage'
import type { QuizConfig } from './types'

export type Route =
  | { page: 'subjects' }
  | { page: 'subject'; subjectId: string }
  | { page: 'quiz'; subjectId: string; config: QuizConfig }
  | { page: 'wrong' }
  | { page: 'plan' }
  | { page: 'settings' }

const NAV = [
  { key: 'subjects', label: '科目', icon: 'book' },
  { key: 'wrong', label: '错题本', icon: 'star' },
  { key: 'plan', label: '复习计划', icon: 'calendar' },
  { key: 'settings', label: '设置', icon: 'settings' }
] as const

export default function App() {
  const [route, setRoute] = useState<Route>({ page: 'subjects' })

  const activeNav =
    route.page === 'subject' || route.page === 'quiz' ? 'subjects' : route.page

  return (
    <ToastProvider>
      <div className="app">
        <nav className="nav">
          <span className="logo">
            <span className="logo-mark">
              <Icon name="sparkles" size={17} />
            </span>
            期末冲刺
          </span>
          <div className="spacer" />
          {NAV.map((n) => (
            <button
              key={n.key}
              className={`nav-btn ${activeNav === n.key ? 'active' : ''}`}
              onClick={() => setRoute({ page: n.key } as Route)}
            >
              <Icon name={n.icon} />
              {n.label}
            </button>
          ))}
        </nav>

        {route.page === 'subjects' && (
          <SubjectsPage
            onOpen={(id) => setRoute({ page: 'subject', subjectId: id })}
          />
        )}
        {route.page === 'subject' && (
          <SubjectDetailPage
            subjectId={route.subjectId}
            onBack={() => setRoute({ page: 'subjects' })}
            onStartQuiz={(config) => setRoute({ page: 'quiz', subjectId: route.subjectId, config })}
            onGoPlan={() => setRoute({ page: 'plan' })}
          />
        )}
        {route.page === 'quiz' && (
          <QuizPage
            subjectId={route.subjectId}
            config={route.config}
            onExit={() => setRoute({ page: 'subject', subjectId: route.subjectId })}
            onRestart={(config) =>
              setRoute({ page: 'quiz', subjectId: route.subjectId, config })
            }
          />
        )}
        {route.page === 'wrong' && <WrongBookPage />}
        {route.page === 'plan' && <PlanPage />}
        {route.page === 'settings' && <SettingsPage />}
      </div>
    </ToastProvider>
  )
}
