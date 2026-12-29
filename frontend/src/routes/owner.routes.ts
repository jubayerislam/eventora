import { Route } from '@/types/route.type';
import { Bell, CalendarDays, HandCoins, LayoutDashboard, LifeBuoy, Lightbulb, ReceiptText, ScanLine, Ticket, Undo2, Users, Wallet } from 'lucide-react';

// My Profile and Change Password live in the avatar menu (UserNav)
export const ownerRoutes: Route[] = [
  {
    title: 'Overview',
    items: [
      {
        title: 'Dashboard',
        url: '/owner-dashboard',
        icon: LayoutDashboard,
      },
      {
        title: 'Insights',
        url: '/owner-dashboard/insights',
        icon: Lightbulb,
      },
      {
        title: 'Notifications',
        url: '/owner-dashboard/notifications',
        icon: Bell,
      },
    ],
  },
  {
    title: 'Trips & bookings',
    items: [
      {
        title: 'Bookings',
        url: '/owner-dashboard/booking',
        icon: Ticket,
      },
      {
        title: 'Check-in',
        url: '/owner-dashboard/check-in',
        icon: ScanLine,
      },
      {
        title: 'Events',
        url: '/owner-dashboard/event',
        icon: CalendarDays,
      },
      {
        title: 'Sea safety',
        url: '/owner-dashboard/safety',
        icon: LifeBuoy,
      },
      {
        title: 'Staff',
        url: '/owner-dashboard/staff',
        icon: Users,
      },
    ],
  },
  {
    title: 'Money',
    items: [
      {
        title: 'Earnings',
        url: '/owner-dashboard/earnings',
        icon: HandCoins,
      },
      {
        title: 'Payments to verify',
        url: '/owner-dashboard/payments',
        icon: ReceiptText,
      },
      {
        title: 'Refunds',
        url: '/owner-dashboard/refunds',
        icon: Undo2,
      },
      {
        title: 'Payment accounts',
        url: '/owner-dashboard/payment-accounts',
        icon: Wallet,
      },
    ],
  },
];
