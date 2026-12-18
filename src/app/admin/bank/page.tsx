import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/auth";
import QuestionBankClient from "./QuestionBankClient";

export const dynamic = "force-dynamic";

export default async function AdminQuestionBankPage() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    redirect("/admin");
  }
  return <QuestionBankClient />;
}
