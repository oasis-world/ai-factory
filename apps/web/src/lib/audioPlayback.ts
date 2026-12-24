/** Only one HTML audio element may play at a time across Voice Studio. */
let activeAudio: HTMLAudioElement | null = null

export function claimAudioPlayback(element: HTMLAudioElement): void {
  if (activeAudio && activeAudio !== element && !activeAudio.paused) activeAudio.pause()
  activeAudio = element
}

export function releaseAudioPlayback(element: HTMLAudioElement): void {
  if (activeAudio === element) activeAudio = null
}
