'use client';
import type { ComponentProps } from 'react';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Roles } from '@/constants/role.type';
    
import { Route } from '@/types/route.type';
import { adminRoutes } from '@/routes/admin.routes';
import { ownerRoutes } from '@/routes/owner.routes';
import { customerRoutes } from '@/routes/customer.routes';
import { staffRoutes } from '@/routes/staff.routes';
import Image from 'next/image';
import type { DecodedToken } from '@/types/auth.types';
import { lookup } from '@/i18n';
import { useLocale, useT } from '@/i18n/I18nProvider';



// Friendlier labels for route entries (routes/*.ts are shared config).
const displayTitle = (item: { title: string; url: string }) =>
  item.url.endsWith('/account') ? 'My Profile' : item.title;

// A dashboard root ("/admin-dashboard") is a prefix of every other page, so it only matches exactly.
const isRouteActive = (pathname: string, url: string) =>
  pathname === url || (url.lastIndexOf('/') > 0 && pathname.startsWith(`${url}/`));

type AppSidebarProps = ComponentProps<typeof Sidebar> & { user: DecodedToken };

export function AppSidebar({ user, ...props }: AppSidebarProps) {
  const pathname = usePathname();
  const t = useT();
  const { locale } = useLocale();

  const routesMap: Record<string, Route[]> = {
    [Roles.admin]: adminRoutes,
    [Roles.customer]: customerRoutes,
    [Roles.owner]: ownerRoutes,
    [Roles.staff]: staffRoutes,
  };

  const activeRoutes = routesMap[user?.role] || [];

  return (
    <Sidebar collapsible="icon" className="border-r border-border" {...props}>
      {/* Sidebar Header: Logo Section */}
      <SidebarHeader className="py-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              asChild
              className="hover:bg-transparent focus:bg-transparent"
            >
              <Link href="/" className="flex items-center gap-3" aria-label="Eventora home">
                <div className="flex aspect-square size-9 items-center justify-center rounded-xl shadow-lg shadow-primary/20 text-primary-foreground">
                  <Image src="/eventora-icon.png" alt="" width={36} height={36} />
                </div>
                <div className="flex flex-col gap-0.5 leading-none group-data-[collapsible=icon]:hidden">
                  <span className="font-bold text-lg tracking-tight text-primary">
                    Eventora
                  </span>
                  <span className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                    {t('dash.dashboard')}
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-0 py-2">
        {activeRoutes.map((group, index) => (
          <SidebarGroup key={group.title + index} className={activeRoutes.length > 1 ? 'py-1.5' : 'py-0'}>
            {/* Section headings only make sense when a role has more than one section */}
            {activeRoutes.length > 1 && (
              <SidebarGroupLabel className="px-3 text-muted-foreground">
                {lookup(locale, `side.group.${group.title}`, group.title)}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(item => {
                  const isActive = isRouteActive(pathname, item.url);
                  const englishTitle = displayTitle(item);
                  const title = lookup(locale, `side.${englishTitle}`, englishTitle);
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        tooltip={title}
                        isActive={isActive}
                        className={`
                          relative flex h-11 items-center gap-3 px-3 transition-all duration-200
                          ${
                            isActive
                              ? 'bg-primary/10 text-primary font-semibold before:absolute before:left-0 before:top-1/4 before:h-1/2 before:w-1 before:rounded-r-full before:bg-primary'
                              : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                          }
                        `}
                      >
                        <Link href={item.url} aria-current={isActive ? 'page' : undefined}>
                          {item.icon && (
                            <item.icon
                              aria-hidden="true"
                              className={`size-5 shrink-0 transition-transform ${isActive ? 'scale-110' : 'opacity-70'}`}
                            />
                          )}
                          <span className="truncate group-data-[collapsible=icon]:hidden">
                            {title}
                          </span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}
