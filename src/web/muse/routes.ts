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

export type MuseView = 'chat' | 'feed' | 'ideas' | 'goals' | 'library' | 'empty' | null;

export function museView(path: string): MuseView {
  if (path === '/') return 'chat';
  if (path === '/feed') return 'feed';
  if (path === '/ideas') return 'ideas';
  if (path === '/goals') return 'goals';
  if (path === '/library') return 'library';
  if (museRoutes[path] && !museExistingRoutes.includes(path)) return 'empty';
  return null;
}
