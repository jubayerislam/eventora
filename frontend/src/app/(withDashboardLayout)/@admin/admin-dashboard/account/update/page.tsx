import UpdateCommonProfile from "@/components/module/user/UpdateProfile";
import { getAdminProfileAction } from "@/components/services/user.actions";
import { dataOrNotFound } from "@/lib/api/requireData";

const UpdateAdminPage = async () => {
  const admin = dataOrNotFound(await getAdminProfileAction());

  return <UpdateCommonProfile user={admin} role="ADMIN" />;
};

export default UpdateAdminPage;
