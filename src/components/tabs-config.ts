import type { ImageSourcePropType } from 'react-native';

export type TabDef = {
  /** Route file name relative to the tab layout, e.g. "index" or "tasks" */
  name: string;
  /** Full URL path, used by the web tab bar */
  href: string;
  label: string;
  icon: ImageSourcePropType;
};

const homeIcon = require('@/assets/images/tabIcons/home.png');
const listIcon = require('@/assets/images/tabIcons/explore.png');

export const TUTOR_TABS: TabDef[] = [
  { name: 'index', href: '/tutor', label: 'Plan', icon: homeIcon },
  { name: 'tasks', href: '/tutor/tasks', label: 'Aufgaben', icon: listIcon },
  { name: 'tickets', href: '/tutor/tickets', label: 'Tickets', icon: listIcon },
  { name: 'chat', href: '/tutor/chat', label: 'Chat', icon: listIcon },
  { name: 'more', href: '/tutor/more', label: 'Mehr', icon: listIcon },
];

export const ERSTI_TABS: TabDef[] = [
  { name: 'index', href: '/ersti', label: 'Plan', icon: homeIcon },
  { name: 'news', href: '/ersti/news', label: 'News', icon: listIcon },
  { name: 'tickets', href: '/ersti/tickets', label: 'Tickets', icon: listIcon },
  { name: 'chat', href: '/ersti/chat', label: 'Chat', icon: listIcon },
  { name: 'info', href: '/ersti/info', label: 'Hilfe', icon: listIcon },
];
