import BookingDetailsCustomer from "@/components/module/booking/BookingDetailsCustomer";
import { getBookingByIdAction } from "@/components/services/booking.actions";
import { Roles } from "@/constants/role.type";
import { dataOrNotFound } from "@/lib/api/requireData";

const OwnerBookingDetailsPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const booking = dataOrNotFound(await getBookingByIdAction(id));

  return (
    <BookingDetailsCustomer booking={booking} basePath="/owner-dashboard/booking" role={Roles.owner} />
  );
};

export default OwnerBookingDetailsPage;
