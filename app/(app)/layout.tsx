"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        router.replace("/login");
        return;
      }

      const { data: mem } = await supabase
        .from("family_members")
        .select("family_id")
        .eq("user_id", data.user.id)
        .maybeSingle();

      if (!mem) {
        const { data: fam, error } = await supabase
          .from("families")
          .insert({ name: "Minha família" })
          .select("id")
          .single();
        if (!error && fam) {
          await supabase.from("family_members").insert({
            family_id: fam.id,
            user_id: data.user.id,
            role: "owner",
          });
        }
      }

      setReady(true);
    })();
  }, [router]);

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (!ready) return <div className="min-h-screen bg-black text-white p-6">Carregando...</div>;

  const tabs = [
    { href: "/", label: "Início" },
    { href: "/transactions", label: "Transações" },
    { href: "/accounts", label: "Contas" },
    { href: "/categories", label: "Categorias" },
  ];

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <header className="flex items-center justify-between p-4 border-b border-zinc-800">
        <h1 className="font-bold">Finanças</h1>
        <button onClick={logout} className="text-sm text-zinc-400">Sair</button>
      </header>
      <main className="flex-1 p-4 pb-24">{children}</main>
      <nav className="fixed bottom-0 left-0 right-0 bg-zinc-950 border-t border-zinc-800 flex">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={`flex-1 text-center py-3 text-sm ${
              pathname === t.href ? "text-white font-semibold" : "text-zinc-500"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
