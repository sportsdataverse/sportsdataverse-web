import { Toaster } from "@components/ui/sonner";
import { TooltipProvider } from "@components/ui/tooltip";
import type { Metadata } from "next";
import { requireOrgMember } from "@lib/platform/auth";
import { isStaff as staffRole } from "@lib/staff";
import NonMemberGate from "@components/platform/NonMemberGate";
import PlatformSidebar from "@components/platform/PlatformSidebar";
import PlatformTopbar from "@components/platform/PlatformTopbar";
import CommandMenu from "@components/platform/CommandMenu";
import PlatformBeacon from "@components/platform/PlatformBeacon";

export const metadata: Metadata = {
  title: { default: "Platform", template: "%s · SDV Platform" },
  robots: { index: false },
};

// Session-gated on every request.
export const dynamic = "force-dynamic";

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireOrgMember();
  if (!session) return <NonMemberGate />;

  const isAdmin = session.role === "admin";
  const isStaff = staffRole(session);
  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-dvh">
        <PlatformSidebar isAdmin={isAdmin} isStaff={isStaff} />
        <div className="flex min-w-0 flex-1 flex-col">
          <PlatformTopbar login={session.login ?? null} isAdmin={isAdmin} isStaff={isStaff} />
          <main className="min-w-0 flex-1 px-6 py-6">{children}</main>
        </div>
        <CommandMenu isAdmin={isAdmin} isStaff={isStaff} />
        <PlatformBeacon login={session.login ?? null} />
      </div>
      <Toaster richColors position="top-right" />
    </TooltipProvider>
  );
}
