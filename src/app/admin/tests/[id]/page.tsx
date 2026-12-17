import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/auth";
import TestDetailClient from "./TestDetailClient";

export const dynamic = "force-dynamic";

export default async function AdminTestDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    redirect("/admin");
  }

  const { id } = await params;
  const { tab } = await searchParams;
  const initialTab =
    tab === "results" || tab === "settings" ? tab : "questions";

  return <TestDetailClient quizId={id} initialTab={initialTab} />;
}
