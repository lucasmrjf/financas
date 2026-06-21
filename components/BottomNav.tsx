"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "./ui";
import { HomeIcon, TransactionsIcon, WalletIcon, TagIcon } from "./icons";

const tabs = [
  { href: "/", label: "Início", Icon: HomeIcon },
  { href: "/transactions", label: "Transações", Icon: TransactionsIcon },
  { href: "/accounts", label: "Contas", Icon: WalletIcon },
  { href: "/categories", label: "Categorias", Icon: TagIcon },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur border-t border-border pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-md flex">
        {tabs.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex-1 flex flex-col items-center gap-1 py-2.5 min-h-14 transition-colors",
                active ? "text-accent" : "text-faint hover:text-muted",
              )}
            >
              <Icon size={22} />
              <span className="text-[11px] font-medium">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
