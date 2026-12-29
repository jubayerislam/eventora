/**
 * Fallback for the implicit `children` slot of the dashboard route group.
 * The layout only renders the @admin / @owner / @customer slots, so this must
 * render nothing (it previously showed a debug box).
 */
export default function DashboardRootDefault() {
  return null;
}
