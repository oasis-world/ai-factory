/** History API routing — URLs stay clean (no `#`). */

export type Route =
  | { page: 'home' }
  | { page: 'manager' }
  | { page: 'studio' }
  | { page: 'admin' }
  | { page: 'story-feed' }
  | { page: 'soon'; id: string }

export const PATHS = {
  home: '/',
  manager: '/manager',
  studio: '/studio',
  storyFeed: '/story-feed',
} as const

export function pathTo(id: string): string {
  return id === 'home' ? PATHS.home : `/${id}`
}

export function parsePath(pathname: string): Route {
  const id = pathname.replace(/\/+$/, '').split('/').filter(Boolean)[0] ?? ''
  if (!id) return { page: 'home' }
  if (id === 'manager') return { page: 'manager' }
  if (id === 'studio') return { page: 'studio' }
  // Legacy standalone comic page: the creator now lives on the home page.
  if (id === 'comic') return { page: 'home' }
  if (id === 'admin') return { page: 'admin' }
  // Share links like /s/<code> open the storybook feed directly.
  if (id === 'story-feed' || id === 's') return { page: 'story-feed' }
  return { page: 'soon', id }
}

export function navigate(path: string): void {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path)
  }
  window.dispatchEvent(new PopStateEvent('popstate'))
}
