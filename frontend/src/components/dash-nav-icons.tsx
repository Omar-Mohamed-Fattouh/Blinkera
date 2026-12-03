'use client';

import type { ComponentType, SVGProps } from 'react';
import {
  ArchiveBoxIcon,
  BanknotesIcon,
  BellIcon,
  BuildingOffice2Icon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  CheckBadgeIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  FolderIcon,
  HomeIcon,
  InboxIcon,
  MagnifyingGlassIcon,
  QuestionMarkCircleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Squares2X2Icon,
  UserGroupIcon
} from '@heroicons/react/24/outline';

export type DashNavIconName =
  | 'home'
  | 'overview'
  | 'projects'
  | 'newProject'
  | 'decisions'
  | 'clarifications'
  | 'recommendations'
  | 'negotiations'
  | 'agreements'
  | 'support'
  | 'finance'
  | 'messages'
  | 'notifications'
  | 'marketplace'
  | 'opportunities'
  | 'aiOpportunities'
  | 'proposals'
  | 'company'
  | 'onboarding'
  | 'portfolio'
  | 'documents'
  | 'opsHome'
  | 'opsInbox'
  | 'commerce'
  | 'platform'
  | 'verification'
  | 'ceo'
  | 'createCompany'
  | 'guided'
  | 'audit'
  | 'users';

type HeroIcon = ComponentType<SVGProps<SVGSVGElement>>;

const ICONS: Record<DashNavIconName, HeroIcon> = {
  home: HomeIcon,
  overview: HomeIcon,
  projects: FolderIcon,
  newProject: ClipboardDocumentListIcon,
  decisions: ClipboardDocumentCheckIcon,
  clarifications: ChatBubbleLeftRightIcon,
  recommendations: ClipboardDocumentCheckIcon,
  negotiations: UserGroupIcon,
  agreements: DocumentTextIcon,
  support: QuestionMarkCircleIcon,
  finance: BanknotesIcon,
  messages: InboxIcon,
  notifications: BellIcon,
  marketplace: MagnifyingGlassIcon,
  opportunities: MagnifyingGlassIcon,
  aiOpportunities: SparklesIcon,
  proposals: DocumentTextIcon,
  company: BuildingOffice2Icon,
  onboarding: CheckBadgeIcon,
  portfolio: ArchiveBoxIcon,
  documents: ShieldCheckIcon,
  opsHome: Squares2X2Icon,
  opsInbox: InboxIcon,
  commerce: BanknotesIcon,
  platform: Cog6ToothIcon,
  verification: ShieldCheckIcon,
  ceo: ChartBarIcon,
  createCompany: BuildingOffice2Icon,
  guided: QuestionMarkCircleIcon,
  audit: ClipboardDocumentListIcon,
  users: UserGroupIcon
};

export function DashNavIcon({
  name,
  className = 'dash-nav-icon'
}: {
  name: DashNavIconName;
  className?: string;
}) {
  const Icon = ICONS[name];
  return <Icon className={className} aria-hidden />;
}
