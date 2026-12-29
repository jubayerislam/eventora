const Loading = () => (
  <section className="space-y-6 p-4 md:p-8" role="status" aria-label="Loading">
    <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
    <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
    <div className="h-72 animate-pulse rounded-2xl bg-slate-100" />
  </section>
);

export default Loading;
