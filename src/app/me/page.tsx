import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function MeRedirectPage() {
  const session = await auth();
  if (!session?.user) redirect("/sign-in?callbackUrl=/me");
  redirect(`/u/${encodeURIComponent(session.user.nickname)}`);
}
