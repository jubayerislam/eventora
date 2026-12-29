import UserCommonProfile from "@/components/module/user/UserCommonProfile";
import { getCustomerProfileAction } from "@/components/services/user.actions";
import { dataOrNotFound } from "@/lib/api/requireData";

const CustomerAccountPage = async () => {
  const customer = dataOrNotFound(await getCustomerProfileAction());

  return <UserCommonProfile user={customer} role="CUSTOMER" />;
};

export default CustomerAccountPage;
