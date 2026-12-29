const Loading = () => (
  <section className="mx-auto max-w-3xl space-y-6 p-4 md:p-8" role="status" aria-label="Loading">
    <div className="h-10 w-56 animate-pulse rounded-xl bg-slate-200" />
    <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
    <div className="h-[360px] animate-pulse rounded-3xl bg-slate-100" />
  </section>
);

export default Loading;
