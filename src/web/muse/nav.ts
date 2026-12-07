import {
  Download,
  Ellipsis,
  Flag,
  Folder,
  LayoutGrid,
  Lightbulb,
  List,
  ListChecks,
  MessageCircle,
  Plus,
  Search,
  Settings,
  Users,
  type IconComponent,
} from '../components/icons';

export type MuseNavItem = {
  key: string;
  path: string;
  label: string;
  icon: IconComponent;
  testid: string;
};

function item(key: string, path: string, label: string, icon: IconComponent): MuseNavItem {
  return { key, path, label, icon, testid: `muse-nav-item-${key}` };
}

export const musePrimaryNavItems = [
  item('chat', '/', '聊天', MessageCircle),
  item('search', '/search', '搜尋', Search),
  item('feed', '/feed', '動態', List),
  item('ideas', '/ideas', '想法', Lightbulb),
  item('goals', '/goals', '目標', Flag),
  item('library', '/library', '檔案庫', Folder),
] as const;

export const museSecondaryNavItems = [
  item('spaces', '/spaces', '空間', Users),
  item('create-space', '/spaces/new', '建立空間', Plus),
  item('install-app', '/apps', '安裝應用程式', Download),
  item('settings', '/settings', '設定', Settings),
] as const;

export const museTabItems = [
  item('chat', '/', '聊天', MessageCircle),
  item('feed', '/feed', '動態', List),
  item('ideas', '/ideas', '想法', Lightbulb),
  item('goals', '/goals', '目標', Flag),
  item('library', '/library', '檔案庫', Folder),
] as const;

export const museAppTabItems = [
  item('chat', '/', '聊天', MessageCircle),
  item('feed', '/feed', '動態', List),
  item('ideas', '/ideas', '想法', Lightbulb),
  item('goals', '/goals', '目標', ListChecks),
  item('library', '/library', '檔案庫', LayoutGrid),
  item('menu', '/menu', '更多', Ellipsis),
] as const;
