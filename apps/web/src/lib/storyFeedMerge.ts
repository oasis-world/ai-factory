import type { StoryAudioVersion } from './storyTypes'
import type { StoryFeedBook } from './storyFeedTypes'

/** Local versions take precedence; cloud-only versions are appended. */
function mergeVersions(local: StoryAudioVersion[], cloud: StoryAudioVersion[]): StoryAudioVersion[] {
  const seen = new Set<string>()
  const merged: StoryAudioVersion[] = []
  for (const version of [...local, ...cloud]) {
    if (seen.has(version.id)) continue
    seen.add(version.id)
    merged.push(version)
  }
  return merged
}

/**
 * Merge local edits (e.g. a freshly generated voice version) with the cloud
 * copy of the same storybook instead of letting the cloud row overwrite it.
 */
export function mergeFeedBooks(
  local: StoryFeedBook[], cloud: StoryFeedBook[],
): StoryFeedBook[] {
  const byId = new Map<string, StoryFeedBook>()
  for (const item of cloud) byId.set(item.id, item)
  for (const item of local) {
    const remote = byId.get(item.id)
    if (!remote) { byId.set(item.id, item); continue }
    const versions = mergeVersions(item.versions, remote.versions)
    const activeVersionId = versions.some((v) => v.id === item.activeVersionId)
      ? item.activeVersionId
      : versions.some((v) => v.id === remote.activeVersionId)
        ? remote.activeVersionId
        : (versions[0]?.id ?? '')
    byId.set(item.id, {
      ...remote, ...item,
      title: item.title || remote.title,
      url: item.url || remote.url,
      siteName: item.siteName || remote.siteName,
      cover: item.cover ?? remote.cover,
      versions,
      activeVersionId,
      createdAt: Math.max(item.createdAt, remote.createdAt),
    })
  }
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt)
}
