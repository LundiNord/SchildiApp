import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

import type { Strings } from '@/i18n/de';

export type TabDef = {
  /** Route file name relative to the tab layout, e.g. "index" or "tasks" */
  name: string;
  /** Full URL path, used by the web tab bar */
  href: string;
  /** Key of the tab's name in the strings (t.tabs) */
  label: keyof Strings['tabs'];
  /** iOS icon (SF Symbols) */
  sf: SFSymbol;
  /** Android icon (Material Symbols, https://fonts.google.com/icons) */
  md: AndroidSymbol;
};

const plan = { sf: 'calendar', md: 'calendar_month' } as const;
const tickets = { sf: 'ticket', md: 'confirmation_number' } as const;
const chat = { sf: 'bubble.left.and.bubble.right', md: 'forum' } as const;

export const TUTOR_TABS: TabDef[] = [
  { name: 'index', href: '/tutor', label: 'plan', ...plan },
  { name: 'tasks', href: '/tutor/tasks', label: 'tasks', sf: 'checklist', md: 'checklist' },
  { name: 'tickets', href: '/tutor/tickets', label: 'tickets', ...tickets },
  { name: 'chat', href: '/tutor/chat', label: 'chat', ...chat },
  { name: 'more', href: '/tutor/more', label: 'more', sf: 'ellipsis.circle', md: 'more_horiz' },
];

export const ERSTI_TABS: TabDef[] = [
  { name: 'index', href: '/ersti', label: 'plan', ...plan },
  { name: 'news', href: '/ersti/news', label: 'news', sf: 'megaphone', md: 'campaign' },
  { name: 'tickets', href: '/ersti/tickets', label: 'tickets', ...tickets },
  { name: 'chat', href: '/ersti/chat', label: 'chat', ...chat },
  { name: 'info', href: '/ersti/info', label: 'help', sf: 'questionmark.circle', md: 'help' },
];
