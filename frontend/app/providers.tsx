"use client";

import { usePathname } from "next/navigation";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import PlausibleProvider from "next-plausible";
import NextTopLoader from "nextjs-toploader";
import { Toaster } from "@components/ui/sonner";
import { TooltipProvider } from "@components/ui/tooltip";

// Pages an emailed link opens with ?token= in the address: the analytics
// script must not load there and report the URL before the page drops it.
const TOKEN_PAGES = ["/signin/email", "/verify-email", "/reset-password"];

export function Providers({ children }: { children: React.ReactNode }) {
  const tokenPage = TOKEN_PAGES.includes(usePathname() ?? "");
  return (
    // polls /api/auth/session every 5 minutes while signed in: the jwt callback
    // rewrites the cookie there, keeping a customer's session check current
    <SessionProvider refetchInterval={300}>
      <PlausibleProvider src="https://plausible.io/js/pa-br2X7r1bxfJS5Uyxoz8Ol.js" enabled={tokenPage ? false : undefined}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <TooltipProvider delayDuration={200}>
            <NextTopLoader color="var(--primary)" showSpinner={false} height={3} />
            {children}
            <Toaster richColors position="top-right" />
          </TooltipProvider>
        </ThemeProvider>
      </PlausibleProvider>
    </SessionProvider>
  );
}
