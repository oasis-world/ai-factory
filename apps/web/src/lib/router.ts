/** History API routing — URLs stay clean (no `#`). */

export type Route =
  | { page: 'home' }
  | { page: 'manager' }
  | { page: 'studio' }
  | { page: 'comic' }
  | { page: 'soon'; id: string }

export const PATHS = {
  home: '/',
  manager: '/manager',
  studio: '/studio',
} as const

export function pathTo(id: string): string {
  return id === 'home' ? PATHS.home : `/${id}`
}

export function parsePath(pathname: string): Route {
  const id = pathname.replace(/\/+$/, '').split('/').filter(Boolean)[0] ?? ''
  if (!id) return { page: 'home' }
  if (id === 'manager') return { page: 'manager' }
  if (id === 'studio') return { page: 'studio' }
  if (id === 'comic') return { page: 'comic' }
  return { page: 'soon', id }
}

export function navigate(path: string): void {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path)
  }
  window.dispatchEvent(new PopStateEvent('popstate'))
}
