'use client';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LogOut, User, Settings } from 'lucide-react';
import Link from 'next/link';
import { ROLE_HOME, isUserRole } from '@/constants/role.type';
import { DecodedToken } from '@/types/auth.types';
import { useLogout } from '@/hooks/useLogout';
import { useT } from '@/i18n/I18nProvider';

export function UserNav({ user }: { user: DecodedToken }) {
  const { logout } = useLogout();
  const t = useT();
  const handleSignOut = () => {
    void logout();
  };
  const dashboardBase = isUserRole(user?.role) ? ROLE_HOME[user.role] : '/customer-dashboard';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-10 w-10 rounded-full outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={t('user.openMenu')}
        >
          <Avatar className="h-10 w-10 border-2 border-primary/10">
            {/* <AvatarImage src={user?.image || ''} alt={user?.name || 'User'} /> */}
            <AvatarFallback className="bg-primary/5 text-primary font-bold">
              {user?.name?.substring(0, 2).toUpperCase() || '?'}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end" forceMount>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-semibold leading-none">
              {user?.name || t('user.myAccount')}
            </p>
            {user?.email && (
              <p className="text-xs leading-none text-muted-foreground break-all">{user.email}</p>
            )}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild className="cursor-pointer">
            <Link href={`${dashboardBase}/account`}>
              <User className="mr-2 h-4 w-4" aria-hidden="true" />
              <span>{t('side.My Profile')}</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="cursor-pointer">
            <Link href={`${dashboardBase}/change-password`}>
              <Settings className="mr-2 h-4 w-4" aria-hidden="true" />
              <span>{t('side.Change Password')}</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleSignOut}
          className="text-red-600 cursor-pointer focus:bg-red-50 focus:text-red-600"
        >
          <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
          <span>{t('user.logout')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
