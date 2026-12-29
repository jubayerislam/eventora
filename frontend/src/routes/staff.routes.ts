import { Route } from '@/types/route.type';
import { KeyRound, ScanLine } from 'lucide-react';

/** C5: staff only check guests in and see today's guest list. */
export const staffRoutes: Route[] = [
  {
    title: 'Staff Dashboard',
    items: [
      {
        title: 'Check-in',
        url: '/staff-dashboard',
        icon: ScanLine,
      },
      {
        title: 'Change Password',
        url: '/staff-dashboard/change-password',
        icon: KeyRound,
      },
    ],
  },
];
