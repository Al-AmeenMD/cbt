import { isAdminAuthenticated } from "@/lib/auth";
import AdminLogin from "./AdminLogin";
import AdminDashboardClient from "./AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return <AdminLogin />;
  }
  return <AdminDashboardClient />;
}
