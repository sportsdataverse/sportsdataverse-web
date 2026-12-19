"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import PlausibleProvider from "next-plausible";
import NextTopLoader from "nextjs-toploader";

// Pages an emailed link opens with ?token= in the address: the analytics
// script must not load there and report the URL before the page drops it.
const TOKEN_PAGES = ["/signin/email", "/verify-email", "/reset-password"];

// The analytics script otherwise gets a high-priority cross-origin preload
// from next/script. Mount it with the first hydrated render, before idle time.
const subscribe = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

export function Providers({ children }: { children: React.ReactNode }) {
  const hydrated = useSyncExternalStore(subscribe, inBrowser, onServer);
  const tokenPage = TOKEN_PAGES.includes(usePathname() ?? "");
  return (
    // polls /api/auth/session every 5 minutes while signed in: the jwt callback
    // rewrites the cookie there, keeping a customer's session check current
    <SessionProvider refetchInterval={300}>
      <PlausibleProvider src="https://plausible.io/js/pa-br2X7r1bxfJS5Uyxoz8Ol.js" enabled={!hydrated || tokenPage ? false : undefined}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <NextTopLoader color="var(--primary)" showSpinner={false} height={3} />
          {children}
        </ThemeProvider>
      </PlausibleProvider>
    </SessionProvider>
  );
}
