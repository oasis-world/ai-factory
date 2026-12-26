import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import StoryFeedPage from './pages/StoryFeedPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoryFeedPage standalone />
  </StrictMode>,
)
