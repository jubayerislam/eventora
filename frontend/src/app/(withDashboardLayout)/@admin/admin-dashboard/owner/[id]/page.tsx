import AdminOwnerDetails from "@/components/module/owner/AdminOwnerDetails";
import { getOwnerByIdAction } from "@/components/services/owner.actions";
import { dataOrNotFound } from "@/lib/api/requireData";

const AdminOwnerDetailsPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const owner = dataOrNotFound(await getOwnerByIdAction(id));

  return <AdminOwnerDetails owner={owner} />;
};

export default AdminOwnerDetailsPage;
