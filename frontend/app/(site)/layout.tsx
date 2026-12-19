import localFont from "next/font/local";
import { Suspense } from "react";
import SiteNav from "@components/site/SiteNav";
import SiteFooter from "@components/site/SiteFooter";
import Ticker from "@components/site/Ticker";
import FeedbackWidget from "@components/site/FeedbackWidget";
import { signupEnabled } from "@lib/accountApi";

// The public headlines use uppercase Barlow Condensed. Preload only those
// glyphs so the home hero doesn't rewrap as the full display font arrives.
const headline = localFont({
  src: "../../public/fonts/BarlowCondensed/SDVHeadline.woff2",
  variable: "--font-sdv-headline",
  adjustFontFallback: false,
  weight: "700",
});

export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${headline.variable} public-site flex min-h-dvh flex-col`}>
      <SiteNav />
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
