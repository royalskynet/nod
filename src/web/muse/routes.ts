export const museRoutes: Record<string, string> = {
  '/ideas': '想法',
  '/goals': '目標',
  '/library': '檔案庫',
  '/feed': '動態',
  '/search': '搜尋',
  '/menu': '更多',
  '/spaces': '空間',
  '/spaces/new': '建立空間',
  '/apps': '安裝應用程式',
  '/settings': '設定',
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
