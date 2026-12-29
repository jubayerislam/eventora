import { Route } from '@/types/route.type';
import { Bell, Compass, LayoutDashboard, Ticket } from 'lucide-react';

// My Profile and Change Password live in the avatar menu (UserNav)
export const customerRoutes: Route[] = [
  {
    title: 'My trips',
    items: [
      {
        title: 'Dashboard',
        url: '/customer-dashboard',
        icon: LayoutDashboard,
      },
      {
        title: 'My Bookings',
        url: '/customer-dashboard/booking',
        icon: Ticket,
      },
      {
        title: 'Notifications',
        url: '/customer-dashboard/notifications',
        icon: Bell,
      },
    ],
  },
  {
    title: 'Discover',
    items: [
      {
        title: 'Browse experiences',
        url: '/event',
        icon: Compass,
      },
    ],
  },
];
