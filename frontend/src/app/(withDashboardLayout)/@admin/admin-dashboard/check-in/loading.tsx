const Loading = () => (
  <section className="space-y-6 p-4 md:p-8" role="status" aria-label="Loading">
    <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="h-[420px] animate-pulse rounded-2xl bg-slate-100 lg:col-span-5" />
      <div className="h-[420px] animate-pulse rounded-2xl bg-slate-100 lg:col-span-7" />
    </div>
  </section>
);

export default Loading;
