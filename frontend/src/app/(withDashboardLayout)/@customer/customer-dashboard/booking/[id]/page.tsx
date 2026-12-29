import BookingDetailsCustomer from "@/components/module/booking/BookingDetailsCustomer";
import { getBookingByIdAction } from "@/components/services/booking.actions";
import { Roles } from "@/constants/role.type";
import { dataOrNotFound } from "@/lib/api/requireData";

const BookingDetailsPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const booking = dataOrNotFound(await getBookingByIdAction(id));

  return (
    <section className="space-y-4 p-4">
      <BookingDetailsCustomer booking={booking} role={Roles.customer} />
    </section>
  );
};

export default BookingDetailsPage;
