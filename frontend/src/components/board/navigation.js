import {
  BadgeCheckIcon,
  BookOpenIcon,
  CalendarClockIcon,
  BellIcon,
  FlagIcon,
  HomeIcon,
  LayoutDashboardIcon,
  MailIcon,
  MessageCircleQuestionIcon,
  MessageSquareIcon,
  MessagesSquareIcon,
  ShieldAlertIcon,
  StarIcon,
  ThumbsUpIcon,
  UserCheckIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react';
import { ROLE_ADMIN, ROLE_LAWYER, hasRole } from '@/app/auth/authLogic';

const profile = { to: '/profil', labelKey: 'nav.profile', Icon: UserIcon };
const favorites = {
  to: '/espace/favoris',
  labelKey: 'board.nav.favorites',
  Icon: StarIcon,
};

const ADMIN = {
  taglineKey: 'board.tagline.admin',
  pages: [
    {
      to: '/admin',
      end: true,
      labelKey: 'admin.nav.dashboard',
      Icon: LayoutDashboardIcon,
    },
    {
      to: '/admin/moderation',
      labelKey: 'admin.nav.moderation',
      Icon: FlagIcon,
    },
    { to: '/admin/avis', labelKey: 'admin.nav.reviews', Icon: ThumbsUpIcon },
    {
      to: '/admin/avocats',
      labelKey: 'admin.nav.lawyers',
      Icon: UserCheckIcon,
    },
    { to: '/admin/utilisateurs', labelKey: 'admin.nav.users', Icon: UsersIcon },
    { to: '/admin/lettre', labelKey: 'admin.nav.letter', Icon: MailIcon },
    profile,
  ],
  promo: { to: '/admin/lettre', key: 'board.promo.admin' },
  bells: (n) => [
    {
      key: 'reports',
      to: '/admin/moderation',
      count: n.reports,
      tone: 'red',
      Icon: FlagIcon,
    },
    {
      key: 'pending',
      to: '/admin/avocats',
      count: n.pending,
      tone: 'blue',
      Icon: UserCheckIcon,
    },
    {
      key: 'toRenew',
      to: '/admin/avocats',
      count: n.toRenew,
      tone: 'slate',
      Icon: CalendarClockIcon,
    },
  ],
};

const LAWYER = {
  taglineKey: 'board.tagline.lawyer',
  pages: [
    {
      to: '/espace',
      end: true,
      labelKey: 'admin.nav.dashboard',
      Icon: LayoutDashboardIcon,
    },
    {
      to: '/espace/questions',
      labelKey: 'board.nav.toAnswer',
      Icon: MessageCircleQuestionIcon,
    },
    {
      to: '/espace/reponses',
      labelKey: 'board.nav.myAnswers',
      Icon: MessagesSquareIcon,
    },
    favorites,
    {
      to: '/avocat/verification',
      labelKey: 'nav.myVerification',
      Icon: BadgeCheckIcon,
    },
    profile,
  ],
  promo: { to: '/espace/questions', key: 'board.promo.lawyer' },
  bells: (n) => [
    {
      key: 'unanswered',
      to: '/espace/questions',
      count: n.unanswered,
      tone: 'blue',
      Icon: BellIcon,
    },
    n.verification &&
      n.verification !== 'verified' && {
        key: 'verification',
        to: '/avocat/verification',
        count: 1,
        tone: 'red',
        Icon: ShieldAlertIcon,
      },
  ],
};

const CITIZEN = {
  taglineKey: 'board.tagline.citizen',
  pages: [
    {
      to: '/espace',
      end: true,
      labelKey: 'admin.nav.dashboard',
      Icon: LayoutDashboardIcon,
    },
    {
      to: '/espace/questions',
      labelKey: 'account.myQuestions',
      Icon: MessageCircleQuestionIcon,
    },
    favorites,
    profile,
  ],
  promo: { to: '/forum/nouvelle', key: 'board.promo.citizen' },
  bells: (n) => [
    {
      key: 'newAnswers',
      to: '/espace/questions',
      count: n.newAnswers,
      tone: 'blue',
      Icon: BellIcon,
    },
  ],
};

export const SITE_LINKS = [
  { to: '/', labelKey: 'nav.home', Icon: HomeIcon },
  { to: '/chat', labelKey: 'nav.chat', Icon: MessageSquareIcon },
  { to: '/codes', labelKey: 'nav.codes', Icon: BookOpenIcon },
  { to: '/forum', labelKey: 'nav.forum', Icon: MessagesSquareIcon },
];

/** Menu, encart et pastilles du tableau de bord selon le profil. */
export function boardFor(user) {
  if (hasRole(user, ROLE_ADMIN)) return ADMIN;
  return hasRole(user, ROLE_LAWYER) ? LAWYER : CITIZEN;
}
