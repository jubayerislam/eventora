import DashboardEventDetails from "@/components/module/event/DashboardEventDetails";

const OwnerEventDetailsPage = async ({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) => {
  const { id } = await params;
  const { slots } = await searchParams;

  return <DashboardEventDetails id={id} basePath="/owner-dashboard/event" openSlotSetup={slots === "new"} />;
};

export default OwnerEventDetailsPage;
