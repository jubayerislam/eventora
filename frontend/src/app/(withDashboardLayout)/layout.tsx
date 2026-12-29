import { AppSidebar } from '@/components/DashboardCommonFile/AppSidebar';
import { SidebarCloser } from '@/components/DashboardCommonFile/SidebarCloser';
import { UserNav } from '@/components/DashboardCommonFile/UserNav';
import { NotificationBell } from '@/components/module/notification/NotificationBell';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { Roles } from '@/constants/role.type';
import { getVerifiedTokenPayload } from '@/lib/auth/session';
import { redirect } from 'next/navigation';
import LanguageToggle from '@/components/Common/LanguageToggle';
import { getDictionary } from '@/i18n/server';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  admin,
  owner,
  customer,
  staff,
}: {
  admin: React.ReactNode;
  owner: React.ReactNode;
  customer: React.ReactNode;
  staff: React.ReactNode;
}) {
  // Verified (not just decoded) access token. proxy.ts already refreshed it if needed.
  const userInfo = await getVerifiedTokenPayload();

  if (!userInfo) redirect('/login');

  const slots = {
    [Roles.admin]: admin,
    [Roles.customer]: customer,
    [Roles.owner]: owner,
    [Roles.staff]: staff,
  } as const;

  // Unknown roles are rejected by getVerifiedTokenPayload, so this is exhaustive.
  const content = slots[userInfo.role];
  const { t } = await getDictionary();

  return (
    <SidebarProvider>
      <SidebarCloser />
      <AppSidebar user={userInfo} />
      <SidebarInset>
        <header className="flex h-16 shrink-0 items-center justify-between border-b px-6 transition-[width,height] ease-linear group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1" aria-label={t('dash.toggleSidebar')} />
            <div className="h-4 w-[1px] bg-border mx-2" aria-hidden="true" />
            <h1 className="text-sm font-medium text-muted-foreground">
              {t(`dash.title.${userInfo.role}`)}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <LanguageToggle />
            <NotificationBell role={userInfo.role} />
            <UserNav user={userInfo} />
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-4 p-2 md:p-6 bg-slate-100">
          {content}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
