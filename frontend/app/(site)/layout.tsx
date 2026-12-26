import { Suspense } from "react";
import SiteNav from "@components/site/SiteNav";
import SiteFooter from "@components/site/SiteFooter";
import Ticker from "@components/site/Ticker";
import FeedbackWidget from "@components/site/FeedbackWidget";
import { signupEnabled } from "@lib/accountApi";
import { audience } from "@lib/flags";

export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="public-site flex min-h-dvh flex-col">
      <link rel="preload" href="/fonts/BarlowCondensed/SDVHeadline.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <SiteNav pricing={audience("pricing").everyone} />
      {/* Keep the ticker's line height, padding and border while its optional reads run. */}
      <Suspense fallback={
        <div aria-hidden="true" className="border-b border-border bg-card py-1.5 text-[11px] leading-[1.5]">
          &nbsp;
        </div>
      }>
        <Ticker />
      </Suspense>
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">{children}</main>
      <SiteFooter />
      {/* part of the paid launch: hidden until customer accounts are on */}
      {signupEnabled() && <FeedbackWidget />}
    </div>
  );
}
