/** S6 output contract: one short video generated from the card-05 page image. */

export interface ComicVideoRef {
  filename: string
  subfolder: string
  type: string
  /** Locally uploaded replacement clip: IndexedDB key in videoBlobStore. */
  blobKey?: string
}

/** One S6 result: a local ComfyUI image-to-video run. Latest per page wins. */
export interface ComicVideo {
  id: string
  /** ComicPage id this video belongs to. */
  pageId: string
  /** Card-05 ComicRenderImage id used as the first-frame reference. */
  sourceImageId: string
  promptId: string
  workflowName: string
  /** Motion prompt actually submitted; '' when the workflow had no prompt slot. */
  prompt: string
  /** Output size/duration chosen in card 06; absent on saves from before. */
  width?: number
  height?: number
  durationSec?: number
  /** Card-07 voiceover muxed into this clip; absent on plain card-06 videos. */
  voiceoverId?: string
  videos: ComicVideoRef[]
  version: number
  createdAt: number
  durationMs: number
}
