import { redirect } from "next/navigation";
import { haySesion } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  if (!(await haySesion())) redirect("/login");
  return <>{children}</>;
}
