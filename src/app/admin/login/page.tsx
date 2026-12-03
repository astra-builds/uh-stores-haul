import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { Mark } from "@/components/site/Mark";
import { adminConfig } from "@/lib/admin/auth";
import { isAdmin } from "@/lib/admin/session";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  const config = adminConfig();
  return (
    <main className="adm-login">
      <div className="adm-login-card">
        <Mark className="size-12" />
        <h1 className="t-2">Shop dashboard</h1>
        <p className="hint">{SITE.name}</p>
        {config.ok ? (
          <LoginForm />
        ) : (
          <div className="adm-alert" data-tone="warn" role="alert">
            <p className="font-semibold">The dashboard is locked.</p>
            <ul className="list-disc pl-5">
              {config.problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
            <p>Add these to the environment settings of your hosting (or to .env.local on your own computer), then restart the site.</p>
          </div>
        )}
      </div>
    </main>
  );
}
