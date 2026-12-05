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
  item('chat', '/', 'Chat', MessageCircle),
  item('search', '/search', 'Search', Search),
  item('feed', '/feed', 'Feed', List),
  item('ideas', '/ideas', 'Ideas', Lightbulb),
  item('goals', '/goals', 'Goals', Flag),
  item('library', '/library', 'Library', Folder),
] as const;

export const museSecondaryNavItems = [
  item('spaces', '/spaces', 'Spaces', Users),
  item('create-space', '/spaces/new', 'Create space', Plus),
  item('install-app', '/apps', 'Install app', Download),
  item('settings', '/settings', 'Settings', Settings),
] as const;

export const museTabItems = [
  item('chat', '/', 'Chat', MessageCircle),
  item('feed', '/feed', 'Feed', List),
  item('ideas', '/ideas', 'Ideas', Lightbulb),
  item('goals', '/goals', 'Goals', Flag),
  item('library', '/library', 'Library', Folder),
  item('menu', '/menu', 'More', Ellipsis),
] as const;

export const museAppTabItems = [
  item('chat', '/', 'Chat', MessageCircle),
  item('feed', '/feed', 'Feed', List),
  item('ideas', '/ideas', 'Ideas', Lightbulb),
  item('goals', '/goals', 'Goals', ListChecks),
  item('library', '/library', 'Library', LayoutGrid),
] as const;
