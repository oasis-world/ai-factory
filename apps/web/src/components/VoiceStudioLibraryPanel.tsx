import { deleteCloudVoice, deleteCloudVoices } from '../lib/cloudVoiceDelete'
import { renameCloudVoice } from '../lib/cloudVoiceRename'
import { clearStudioVoices, deleteStudioVoice } from '../lib/studioVoiceIdb'
import type { StudioVoice } from '../lib/voiceStudio'
import type { useVoiceStudioLibrary } from '../lib/useVoiceStudioLibrary'
import { VoiceLibrary, type VoiceFilter } from './VoiceLibrary'

interface Props {
  library: ReturnType<typeof useVoiceStudioLibrary>
  filter: VoiceFilter
  onFilter: (filter: VoiceFilter) => void
  onReuse: (voice: StudioVoice) => void
  reusingId: string
}

/** Library sidebar plus rename / delete sync actions. */
export function VoiceStudioLibraryPanel({
  library, filter, onFilter, onReuse, reusingId,
}: Props) {
  const renameVoice = (id: string, title: string) => {
    const next = library.rename(id, title)
    if (next) void renameCloudVoice(id, next)
  }

  const shuffleVoiceTitle = (id: string) => {
    const next = library.shuffleTitle(id)
    if (next) void renameCloudVoice(id, next)
  }

  const removeVoice = (id: string) => {
    library.remove(id); void deleteStudioVoice(id).catch(() => {}); void deleteCloudVoice(id)
  }

  const clearAllVoices = () => {
    const ids = library.voices.map((item) => item.id)
    library.clearAll(); void clearStudioVoices().catch(() => {}); void deleteCloudVoices(ids)
  }

  return (
    <VoiceLibrary
      voices={library.voices}
      onDelete={removeVoice}
      onDeleteAll={clearAllVoices}
      onRename={renameVoice}
      onShuffleTitle={shuffleVoiceTitle}
      onReuse={onReuse}
      reusingId={reusingId}
      filter={filter}
      onFilter={onFilter}
    />
  )
}
