import type { Metadata } from "next";
import Link from "next/link";
import { Ticket } from "lucide-react";
import CustomerTicket from "@/components/module/ticket/CustomerTicket";
import { getTicketAction } from "@/components/services/ticket.actions";
import { Button } from "@/components/ui/button";
import { dataOrNotFound } from "@/lib/api/requireData";

export const metadata: Metadata = { title: "E-ticket", robots: { index: false } };

const TicketPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const result = await getTicketAction(id);
  const backHref = `/customer-dashboard/booking/${id}`;

  // 400 = no ticket yet (unpaid / cancelled): explain instead of a 404
  if (!result.success && result.statusCode === 400) {
    return (
      <section className="p-4 md:p-8">
        <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Ticket size={22} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">No ticket yet</h1>
            <p className="mt-1 text-sm text-slate-500">{result.message}</p>
          </div>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href={backHref}>Back to booking</Link>
          </Button>
        </div>
      </section>
    );
  }

  const ticket = dataOrNotFound(result);
  return (
    <section className="p-4 md:p-8">
      <CustomerTicket ticket={ticket} backHref={backHref} />
    </section>
  );
};

export default TicketPage;
