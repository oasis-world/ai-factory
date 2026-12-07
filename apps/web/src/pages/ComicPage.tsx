import { ComicCreator } from '../components/ComicCreator'
import { useComicS1 } from '../lib/useComicS1'
import '../styles/comic.css'

export default function ComicPage() {
  const s1 = useComicS1()
  return (
    <main className="page-shell comic-shell">
      <ComicCreator s1={s1} standalone />
    </main>
  )
}
