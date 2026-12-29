import { Route } from '@/types/route.type';
import { Bell, CalendarDays, LayoutDashboard, LayoutGrid, LifeBuoy, MessageSquare, ReceiptText, ScanLine, ScrollText, ShieldCheck, Ticket, Undo2, Wallet, Waves, HandCoins, Settings2, ShieldAlert } from 'lucide-react';

export const adminRoutes: Route[] = [
  {
    title: 'Admin Dashboard',
    items: [
      {
        // My Profile and Change Password live in the avatar menu (UserNav)
        title: 'Dashboard',
        url: '/admin-dashboard',
        icon: LayoutDashboard,
      },
      {
        title: 'Bookings',
        url: '/admin-dashboard/booking',
        icon: Ticket,
      },
      {
        title: 'Reviews',
        url: '/admin-dashboard/review',
        icon: MessageSquare,
      },
      {
        title: 'Owners',
        url: '/admin-dashboard/owner',
        icon: ShieldCheck,
      },
       {
        title: 'Events',
        url: '/admin-dashboard/event',
        icon: CalendarDays,
      },
      {
        title: 'Categories & recommendations',
        url: '/admin-dashboard/categories',
        icon: LayoutGrid,
      },
      {
        title: 'Check-in',
        url: '/admin-dashboard/check-in',
        icon: ScanLine,
      },
      {
        title: 'Payments to verify',
        url: '/admin-dashboard/payments',
        icon: ReceiptText,
      },
      {
        title: 'Refunds',
        url: '/admin-dashboard/refunds',
        icon: Undo2,
      },
      {
        title: 'Payment options',
        url: '/admin-dashboard/settings/payments',
        icon: Wallet,
      },
      {
        title: 'Sea safety',
        url: '/admin-dashboard/safety',
        icon: LifeBuoy,
      },
      {
        title: 'Sea-safety settings',
        url: '/admin-dashboard/settings/weather',
        icon: Waves,
      },
      {
        title: 'Audit log',
        url: '/admin-dashboard/audit-log',
        icon: ScrollText,
      },
      {
        title: 'Notifications',
        url: '/admin-dashboard/notifications',
        icon: Bell,
      },
      // C4 / C2
      {
        title: 'Payouts',
        url: '/admin-dashboard/payouts',
        icon: HandCoins,
      },
      {
        title: 'Site settings',
        url: '/admin-dashboard/settings/site',
        icon: Settings2,
      },
      {
        title: 'Risk flags',
        url: '/admin-dashboard/risk',
        icon: ShieldAlert,
      },
    ],
  },
];
