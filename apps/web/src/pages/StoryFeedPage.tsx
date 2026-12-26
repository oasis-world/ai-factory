import { StoryFeed } from '../components/StoryFeed'
import '../styles/story-book.css'
import '../styles/story-button.css'
import '../styles/story-feed.css'
import '../styles/story-feed-mobile.css'
import '../styles/story-feed-touch.css'
import '../styles/story-language.css'

/** Standalone storybook feed; creator actions show a placeholder toast. */
export default function StoryFeedPage({ standalone }: { standalone?: boolean }) {
  return <StoryFeed standalone={standalone} />
}
