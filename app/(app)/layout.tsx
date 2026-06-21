"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { BottomNav } from "@/components/BottomNav";
import { Spinner, IconButton } from "@/components/ui";
import { LogOutIcon } from "@/components/icons";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api.auth
      .me()
      .then(() => setReady(true))
      .catch(() => router.replace("/login"));
  }, [router]);

  async function logout() {
    await api.auth.logout().catch(() => {});
    router.replace("/login");
  }

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-accent">
        <Spinner size={28} />
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between h-14 px-4 bg-bg/90 backdrop-blur border-b border-border">
        <h1 className="font-bold tracking-tight">Finanças</h1>
        <IconButton label="Sair" onClick={logout} className="-mr-2">
          <LogOutIcon size={20} />
        </IconButton>
      </header>
      <main className="flex-1 w-full max-w-md mx-auto p-4 pb-28">{children}</main>
      <BottomNav />
    </div>
  );
}
