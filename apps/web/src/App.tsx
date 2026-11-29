import { useEffect, useState } from 'react'
import ComicPage from './pages/ComicPage'
import ComingSoon from './pages/ComingSoon'
import Home from './pages/Home'
import ManagerPage from './pages/ManagerPage'
import PromptStudioPage from './pages/PromptStudioPage'
import { parsePath, type Route } from './lib/router'

export default function App() {
  const [route, setRoute] = useState<Route>(() => parsePath(window.location.pathname))

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePath(window.location.pathname))
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  if (route.page === 'manager') return <ManagerPage />
  if (route.page === 'studio') return <PromptStudioPage />
  if (route.page === 'comic') return <ComicPage />
  if (route.page === 'soon') return <ComingSoon id={route.id} />
  return <Home />
}
