import BookingDetailsCustomer from "@/components/module/booking/BookingDetailsCustomer";
import { getBookingByIdAction } from "@/components/services/booking.actions";
import { Roles } from "@/constants/role.type";
import { dataOrNotFound } from "@/lib/api/requireData";

const AdminBookingDetailsPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const booking = dataOrNotFound(await getBookingByIdAction(id));

  return (
    <BookingDetailsCustomer booking={booking} basePath="/admin-dashboard/booking" role={Roles.admin} />
  );
};

export default AdminBookingDetailsPage;
