import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

export type TabDef = {
  /** Route file name relative to the tab layout, e.g. "index" or "tasks" */
  name: string;
  /** Full URL path, used by the web tab bar */
  href: string;
  label: string;
  /** iOS icon (SF Symbols) */
  sf: SFSymbol;
  /** Android icon (Material Symbols, https://fonts.google.com/icons) */
  md: AndroidSymbol;
};

const plan = { sf: 'calendar', md: 'calendar_month' } as const;
const tickets = { sf: 'ticket', md: 'confirmation_number' } as const;
const chat = { sf: 'bubble.left.and.bubble.right', md: 'forum' } as const;

export const TUTOR_TABS: TabDef[] = [
  { name: 'index', href: '/tutor', label: 'Plan', ...plan },
  { name: 'tasks', href: '/tutor/tasks', label: 'Aufgaben', sf: 'checklist', md: 'checklist' },
  { name: 'tickets', href: '/tutor/tickets', label: 'Tickets', ...tickets },
  { name: 'chat', href: '/tutor/chat', label: 'Chat', ...chat },
  { name: 'more', href: '/tutor/more', label: 'Mehr', sf: 'ellipsis.circle', md: 'more_horiz' },
];

export const ERSTI_TABS: TabDef[] = [
  { name: 'index', href: '/ersti', label: 'Plan', ...plan },
  { name: 'news', href: '/ersti/news', label: 'News', sf: 'megaphone', md: 'campaign' },
  { name: 'tickets', href: '/ersti/tickets', label: 'Tickets', ...tickets },
  { name: 'chat', href: '/ersti/chat', label: 'Chat', ...chat },
  { name: 'info', href: '/ersti/info', label: 'Hilfe', sf: 'questionmark.circle', md: 'help' },
];
