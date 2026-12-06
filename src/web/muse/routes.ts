export const museRoutes: Record<string, string> = {
  '/ideas': 'Ideas',
  '/goals': 'Goals',
  '/library': 'Library',
  '/feed': 'Feed',
  '/search': 'Search',
  '/menu': 'More',
  '/spaces': 'Spaces',
  '/spaces/new': 'Create space',
  '/apps': 'Install app',
  '/settings': 'Settings',
};

export const museExistingRoutes = ['/apps', '/settings'];

export type MuseView =
  | 'chat'
  | 'feed'
  | 'ideas'
  | 'goals'
  | 'library'
  | 'search'
  | 'spaces'
  | 'space-new'
  | 'menu'
  | 'empty'
  | null;

export function museView(path: string): MuseView {
  if (path === '/') return 'chat';
  if (path === '/feed') return 'feed';
  if (path === '/ideas') return 'ideas';
  if (path === '/goals') return 'goals';
  if (path === '/library') return 'library';
  if (path === '/search') return 'search';
  if (path === '/spaces') return 'spaces';
  if (path === '/spaces/new') return 'space-new';
  if (path === '/menu') return 'menu';
  if (museRoutes[path] && !museExistingRoutes.includes(path)) return 'empty';
  return null;
}
