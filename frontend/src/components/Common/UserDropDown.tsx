'use client';

import Image from 'next/image';
import Link from 'next/link';
import { BookIcon, HelpCircle, LayoutDashboard, LogOut, User } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ROLE_HOME, Roles } from '@/constants/role.type';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useLogout } from '@/hooks/useLogout';
import { useT } from '@/i18n/I18nProvider';

const truncate = (value: string, max = 8) => (value.length > max ? `${value.slice(0, max)}…` : value);

const itemClass =
  'flex cursor-pointer items-center gap-3 px-3 py-2 text-sm text-neutral-700 focus:bg-primary/5 focus:text-primary';

const authButtonClass = 'w-full cursor-pointer justify-center rounded-full px-4 py-2 font-semibold';

/**
 * Header account menu. Auth state comes from `useCurrentUser()` (server
 * verified httpOnly cookie) — nothing is read from localStorage.
 */
export default function UserDropdown() {
  const { user, isLoggedIn, isLoading } = useCurrentUser();
  const { logout, isLoggingOut } = useLogout();
  const t = useT();

  const triggerLabel = isLoggedIn && user ? truncate(user.name || user.email) : t('user.signInShort');

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={isLoggedIn && user ? t('user.accountMenuFor', { name: user.name }) : t('user.signInOrCreate')}
        title={isLoggedIn && user ? user.name : undefined}
        className="flex items-center gap-1.5 rounded-full px-2 py-1 text-neutral-900 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 data-[state=open]:text-primary"
      >
        {user?.image ? (
          <Image src={user.image} alt="" width={24} height={24} unoptimized className="h-6 w-6 rounded-full object-cover" />
        ) : (
          <Image src="/i.svg" alt="" width={24} height={24} aria-hidden="true" />
        )}
        <span className="hidden text-sm font-medium sm:inline">
          {isLoading ? <span className="inline-block h-4 w-14 animate-pulse rounded bg-neutral-200 align-middle" /> : triggerLabel}
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={8} className="z-50 w-64 rounded-lg border border-neutral-200 bg-white p-0 shadow-lg">
        {isLoggedIn && user ? (
          <>
            <DropdownMenuLabel className="border-b border-neutral-200 px-4 py-3">
              <p className="truncate font-medium text-neutral-900">Welcome, {user.name}!</p>
              <p className="truncate text-xs font-normal text-neutral-500">{user.email}</p>
            </DropdownMenuLabel>

            <div className="py-1">
              <DropdownMenuItem asChild className={itemClass}>
                <Link href={ROLE_HOME[user.role]}>
                  {user.role === Roles.customer ? (
                    <User className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span>{user.role === Roles.customer ? t('user.myAccountTitle') : t('dash.dashboard')}</span>
                </Link>
              </DropdownMenuItem>

              {user.role === Roles.customer && (
                <DropdownMenuItem asChild className={itemClass}>
                  <Link href="/customer-dashboard/booking">
                    <BookIcon className="h-5 w-5" aria-hidden="true" />
                    <span>{t('side.My Bookings')}</span>
                  </Link>
                </DropdownMenuItem>
              )}

              {user.role === Roles.owner && (
                <DropdownMenuItem asChild className={itemClass}>
                  <Link href="/owner-dashboard/booking">
                    <BookIcon className="h-5 w-5" aria-hidden="true" />
                    <span>{t('side.Bookings')}</span>
                  </Link>
                </DropdownMenuItem>
              )}

              {user.role === Roles.customer && (
                <DropdownMenuItem asChild className={itemClass}>
                  <Link href="/contact">
                    <HelpCircle className="h-5 w-5" aria-hidden="true" />
                    <span>{t('footer.contactUs')}</span>
                  </Link>
                </DropdownMenuItem>
              )}
            </div>

            <DropdownMenuSeparator className="m-0 bg-neutral-200" />
            <DropdownMenuItem
              className={`${itemClass} py-2.5`}
              disabled={isLoggingOut}
              onSelect={() => {
                void logout();
              }}
            >
              <LogOut className="h-5 w-5" aria-hidden="true" />
              <span>{isLoggingOut ? t('user.signingOut') : t('user.signOut')}</span>
            </DropdownMenuItem>
          </>
        ) : (
          <div className="space-y-3 p-4">
            {/* Classes go on the item (not the Link) so they override its default focus/hover colours */}
            <DropdownMenuItem
              asChild
              className={`${authButtonClass} bg-primary text-white focus:bg-primary-dark focus:text-white`}
            >
              <Link href="/login">{t('auth.signIn')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              asChild
              className={`${authButtonClass} border border-neutral-300 text-neutral-700 focus:border-primary focus:bg-primary/5 focus:text-primary`}
            >
              <Link href="/register">{t('auth.createAccount')}</Link>
            </DropdownMenuItem>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
