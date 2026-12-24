export function normalizePageUrl(raw: string): URL
export function handleStoryPage(rawUrl: string | null, fetchImpl?: typeof fetch): Promise<Response>
export function handleStoryImage(rawUrl: string | null, fetchImpl?: typeof fetch): Promise<Response>
