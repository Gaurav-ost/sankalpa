import {
  Activity,
  Calendar,
  CheckCircle2,
  Layers,
  Settings,
  Trash2,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly end?: boolean;
}

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { path: '/pulse', label: 'Pulse', icon: Activity },
  { path: '/today', label: 'Today', icon: CheckCircle2 },
  { path: '/domains', label: 'Domains', icon: Layers },
  { path: '/schedule', label: 'Schedule', icon: Calendar },
];

export const FOOTER_NAV_ITEMS: readonly NavItem[] = [
  { path: '/settings', label: 'Settings', icon: Settings, end: true },
  { path: '/settings/trash', label: 'Trash', icon: Trash2, end: true },
];

export function getPageTitle(pathname: string): string {
  if (pathname === '/pulse') return 'Pulse';
  if (pathname === '/today') return 'Today';
  if (pathname === '/domains') return 'Domains';
  if (pathname.startsWith('/domains/')) return 'Domain';
  if (pathname === '/schedule') return 'Schedule';
  if (pathname === '/settings/trash') return 'Trash';
  if (pathname === '/settings') return 'Settings';
  return 'Pulse';
}
