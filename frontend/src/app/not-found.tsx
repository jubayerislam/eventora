import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found",
};

const links = [
  { href: "/", label: "Home" },
  { href: "/event", label: "Explore events" },
  { href: "/about", label: "About Eventora" },
  { href: "/contact", label: "Contact us" },
];

const NotFoundPage = () => {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-16">
      <div className="flex w-full max-w-2xl flex-col items-center text-center">
        <Image src="/not-found.svg" alt="" width={360} height={360} priority className="h-auto w-64 md:w-80" />
        <h1 className="mt-8 text-3xl font-bold text-slate-900 md:text-5xl">Page not found</h1>
        <p className="mt-4 max-w-md text-slate-600">
          The page you&apos;re looking for doesn&apos;t exist or may have moved. Try one of these instead:
        </p>
        <nav aria-label="Helpful links" className="mt-8 flex flex-wrap justify-center gap-3">
          {links.map((link, i) => (
            <Link
              key={link.href}
              href={link.href}
              className={
                i === 0
                  ? "rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  : "rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              }
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
};

export default NotFoundPage;
