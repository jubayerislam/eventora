import { Skeleton } from "@/components/ui/skeleton";

/** Generic skeletons used by route-level loading.tsx files. */

export function FormPageSkeleton({ fields = 3, label = "Loading form" }: { fields?: number; label?: string }) {
  return (
    <div className="w-full max-w-2xl mx-auto py-6 px-4 md:py-10" role="status" aria-label={label}>
      <div className="space-y-2 mb-8">
        <Skeleton className="h-8 w-56 rounded-lg" />
        <Skeleton className="h-4 w-72 rounded" />
      </div>
      <div className="bg-white rounded-panel border border-slate-100 p-6 md:p-8 shadow-sm space-y-6">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-28 rounded" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        ))}
        <Skeleton className="h-11 w-40 rounded-xl" />
      </div>
    </div>
  );
}

export function ProfilePageSkeleton() {
  return (
    <div className="w-full mx-auto py-6 px-4 md:py-10 md:px-6" role="status" aria-label="Loading profile">
      <div className="mb-8">
        <Skeleton className="h-24 w-full rounded-t-panel" />
        <div className="bg-white rounded-b-panel border border-t-0 border-slate-100 px-4 pb-6 md:px-8">
          <div className="flex flex-col md:flex-row items-center md:items-end gap-4 -mt-12">
            <Skeleton className="h-24 w-24 rounded-panel border-4 border-white" />
            <div className="flex-1 space-y-3 w-full flex flex-col items-center md:items-start">
              <Skeleton className="h-7 w-48 rounded-lg" />
              <Skeleton className="h-4 w-32 rounded" />
            </div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Skeleton className="lg:col-span-7 h-72 rounded-panel" />
        <Skeleton className="lg:col-span-5 h-72 rounded-panel" />
      </div>
    </div>
  );
}

export function PublicPageSkeleton({ label = "Loading page" }: { label?: string }) {
  return (
    <div className="min-h-[100dvh] bg-slate-50" role="status" aria-label={label}>
      <div className="bg-white border-b border-slate-100 py-16">
        <div className="container-max px-6 flex flex-col items-center gap-4">
          <Skeleton className="h-4 w-32 rounded-full" />
          <Skeleton className="h-12 w-[70%] max-w-xl rounded-lg" />
          <Skeleton className="h-4 w-[60%] max-w-md rounded" />
        </div>
      </div>
      <div className="container-max px-6 py-12 max-w-3xl space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export function CenteredCardSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div className="min-h-[100dvh] bg-slate-50 flex items-center justify-center px-4" role="status" aria-label={label}>
      <div className="w-full max-w-xl bg-white rounded-panel border border-slate-100 p-8 md:p-12 space-y-6 flex flex-col items-center">
        <Skeleton className="h-32 w-32 rounded-full" />
        <Skeleton className="h-8 w-64 rounded-lg" />
        <Skeleton className="h-4 w-full rounded" />
        <Skeleton className="h-4 w-4/5 rounded" />
        <Skeleton className="h-12 w-48 rounded-full" />
      </div>
    </div>
  );
}
