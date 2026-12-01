import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionCookie } from "@/lib/session";
import AdminLogin from "./AdminLogin";
import AdminPanel from "./AdminPanel";

export const metadata = { title: "Admin — Chat Overlay" };
// Admin area is fully dynamic (session cookie) — opt out of prerendering.
export const instant = false;

export default async function AdminPage({
  searchParams,
}: PageProps<"/admin">) {
  const sp = await searchParams;
  const store = await cookies();
  const session = await verifySessionCookie(store.get(SESSION_COOKIE)?.value);

  if (!session) return <AdminLogin />;
  return (
    <AdminPanel
      email={session.email ?? session.uid}
      youtube={typeof sp.youtube === "string" ? sp.youtube : undefined}
      reason={typeof sp.reason === "string" ? sp.reason : undefined}
    />
  );
}
