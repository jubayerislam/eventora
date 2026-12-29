import UpdateCommonProfile from "@/components/module/user/UpdateProfile";
import { getCustomerProfileAction } from "@/components/services/user.actions";
import { dataOrNotFound } from "@/lib/api/requireData";

const CustomerUpdateProfilePage = async () => {
  const customer = dataOrNotFound(await getCustomerProfileAction());

  return <UpdateCommonProfile user={customer} role="CUSTOMER" />;
};

export default CustomerUpdateProfilePage;
