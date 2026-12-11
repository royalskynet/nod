import {
  Bell,
  Brain,
  KeyRound,
  ListChecks,
  Mic,
  Monitor,
  Settings,
  ShieldCheck,
} from '../components/icons';

export const settingsSections = [
  { id: 'general', label: 'General', display: '一般', path: '/settings', icon: Settings },
  {
    id: 'notifications',
    label: 'Notifications',
    display: '通知',
    path: '/settings/notifications',
    icon: Bell,
  },
  { id: 'models', label: 'Models', display: '模型', path: '/settings/models', icon: KeyRound },
  {
    id: 'voice',
    label: 'Voice & audio',
    display: '語音與音訊',
    path: '/settings/voice',
    icon: Mic,
  },
  { id: 'memory', label: 'Memory', display: '記憶', path: '/settings/memory', icon: Brain },
  { id: 'skills', label: 'Skills', display: '技能', path: '/settings/skills', icon: ListChecks },
  {
    id: 'computer',
    label: 'Computer use',
    display: '電腦操作',
    path: '/settings/computer-use',
    icon: Monitor,
  },
  {
    id: 'privacy',
    label: 'Privacy & data',
    display: '隱私權與資料',
    path: '/settings/privacy',
    icon: ShieldCheck,
  },
] as const;

export function isSettingsPage(path: string) {
  return settingsSections.some((section) => section.path === path);
}
