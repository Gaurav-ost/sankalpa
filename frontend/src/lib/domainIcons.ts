import {
  Activity,
  Award,
  BookOpen,
  Briefcase,
  Code2,
  Compass,
  Cpu,
  Dumbbell,
  FlaskConical,
  FolderKanban,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  Languages,
  Layers,
  Music,
  Palette,
  PenTool,
  Rocket,
  Shield,
  Target,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface DomainIconOption {
  readonly name: string;
  readonly label: string;
  readonly icon: LucideIcon;
}

export const DOMAIN_ICON_OPTIONS: readonly DomainIconOption[] = [
  { name: 'layers', label: 'Layers', icon: Layers },
  { name: 'graduation-cap', label: 'Academics', icon: GraduationCap },
  { name: 'code-2', label: 'Code', icon: Code2 },
  { name: 'briefcase', label: 'Career', icon: Briefcase },
  { name: 'heart-pulse', label: 'Health', icon: HeartPulse },
  { name: 'users', label: 'Social', icon: Users },
  { name: 'book-open', label: 'Reading', icon: BookOpen },
  { name: 'dumbbell', label: 'Fitness', icon: Dumbbell },
  { name: 'target', label: 'Target', icon: Target },
  { name: 'rocket', label: 'Launch', icon: Rocket },
  { name: 'award', label: 'Award', icon: Award },
  { name: 'compass', label: 'Compass', icon: Compass },
  { name: 'cpu', label: 'Systems', icon: Cpu },
  { name: 'flask-conical', label: 'Research', icon: FlaskConical },
  { name: 'folder-kanban', label: 'Projects', icon: FolderKanban },
  { name: 'globe', label: 'World', icon: Globe },
  { name: 'home', label: 'Home', icon: Home },
  { name: 'languages', label: 'Languages', icon: Languages },
  { name: 'music', label: 'Music', icon: Music },
  { name: 'palette', label: 'Design', icon: Palette },
  { name: 'pen-tool', label: 'Writing', icon: PenTool },
  { name: 'activity', label: 'Activity', icon: Activity },
  { name: 'shield', label: 'Finance', icon: Shield },
  { name: 'wallet', label: 'Wallet', icon: Wallet },
];

export const DOMAIN_COLOR_SWATCHES: readonly { readonly hex: string; readonly label: string }[] = [
  { hex: '#5B84B1', label: 'Slate Blue' },
  { hex: '#4E9A7A', label: 'Sage Green' },
  { hex: '#C47A53', label: 'Terracotta' },
  { hex: '#7E9A54', label: 'Olive' },
  { hex: '#C49B4B', label: 'Ochre' },
  { hex: '#6B8FA3', label: 'Steel Blue' },
  { hex: '#5C8D73', label: 'Moss Green' },
  { hex: '#A96B6B', label: 'Dusty Clay' },
];

export function getDomainIcon(name: string): LucideIcon {
  return DOMAIN_ICON_OPTIONS.find((item) => item.name === name)?.icon ?? Layers;
}
