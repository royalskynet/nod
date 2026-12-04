export const museRoutes: Record<string, string> = {
  '/ideas': 'Ideas',
  '/goals': 'Goals',
  '/library': 'Library',
  '/feed': 'Feed',
  '/search': 'Search',
  '/menu': 'Menu',
  '/spaces': 'Spaces',
  '/spaces/new': 'Create space',
  '/apps': 'Install app',
  '/settings': 'Settings',
};

export const museExistingRoutes = ['/apps', '/settings'];

export function museView(path: string): 'chat' | 'empty' | null {
  if (path === '/') return 'chat';
  if (museRoutes[path] && !museExistingRoutes.includes(path)) return 'empty';
  return null;
}
