import UserCommonProfile from "@/components/module/user/UserCommonProfile";
import { getAdminProfileAction } from "@/components/services/user.actions";
import { dataOrNotFound } from "@/lib/api/requireData";

const AdminAccountPage = async () => {
  const admin = dataOrNotFound(await getAdminProfileAction());

  return (
    <section className="p-6">
      <UserCommonProfile user={admin} role="ADMIN" />
    </section>
  );
};

export default AdminAccountPage;
