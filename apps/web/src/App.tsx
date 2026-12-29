import { useEffect, useState } from 'react'
import ComingSoon from './pages/ComingSoon'
import ConnectorAdminPage from './pages/ConnectorAdminPage'
import Home from './pages/Home'
import ManagerPage from './pages/ManagerPage'
import StoryFeedPage from './pages/StoryFeedPage'
import PromptStudioPage from './pages/PromptStudioPage'
import { parsePath, type Route } from './lib/router'
import { hydrateStoryStore } from './lib/storyStore'

export default function App() {
  const [route, setRoute] = useState<Route>(() => parsePath(window.location.pathname))

  useEffect(() => {
    void hydrateStoryStore()
    // Clean the legacy /comic URL up to / without a navigation.
    if (window.location.pathname === '/comic') {
      window.history.replaceState({}, '', '/')
    }
    const onPopState = () => {
      setRoute(parsePath(window.location.pathname))
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  if (route.page === 'manager') return <ManagerPage />
  if (route.page === 'studio') return <PromptStudioPage />
  if (route.page === 'admin') return <ConnectorAdminPage />
  if (route.page === 'story-feed') return <StoryFeedPage />
  if (route.page === 'soon') return <ComingSoon id={route.id} />
  return <Home />
}
