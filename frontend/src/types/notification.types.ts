/** A5: in-app notification (bell icon) */
export interface INotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  data: Record<string, unknown> | null;
  read_at: string | null;
  createdAt: string;
}

export interface INotificationList {
  meta: { page: number; limit: number; total: number; unread: number };
  data: INotification[];
}

export interface IUnreadCount {
  unread: number;
}
