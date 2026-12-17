import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/auth";
import StudentsDirectoryClient from "./StudentsDirectoryClient";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    redirect("/admin");
  }
  return <StudentsDirectoryClient />;
}
