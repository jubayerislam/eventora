import { OwnerEventUpdate } from "@/components/module/event/OwnerEventUpdate";
import { getOwnerEventByIdAction } from "@/components/services/event.actions";
import { dataOrNotFound } from "@/lib/api/requireData";

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = dataOrNotFound(await getOwnerEventByIdAction(id));

  return <OwnerEventUpdate event={event} />;
}
