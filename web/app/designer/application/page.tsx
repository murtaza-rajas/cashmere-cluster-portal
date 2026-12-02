"use client";

import Link from "next/link";
import { CircleX } from "lucide-react";
import { ApplicationSteps } from "@/components/application-steps";
import { useDesigner } from "@/contexts/designer-context";
import { DESIGNER_STEPS, isApprovedDesigner } from "@/lib/designer-api";

// Level 1 – the applicant follows their application here. DCC Admin moves it
// through the steps (Admin → Designers); approval opens Level 2.
export default function DesignerApplicationStatusPage() {
  const designer = useDesigner();
  const declined = designer.status === "DECLINED";
  const approved = isApprovedDesigner(designer);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">
          {approved ? "Your application is approved" : "Your application"}
        </h1>
        <p className="mt-1 text-cashmere-text-muted">
          {approved ? (
            <>
              You are a DCC designer.{" "}
              <Link href="/designer/designs" className="text-cashmere-accent-dark underline underline-offset-2">
                Go to My designs
              </Link>
              . More Designer Workspace features will open in the menu as they are released.
            </>
          ) : declined ? (
            "Thank you for applying to join DCC."
          ) : (
            "Thank you for applying to join DCC. You can follow your application here and keep your profile up to date while we review it."
          )}
        </p>
      </div>

      {declined ? (
        <div className="flex gap-3 rounded-2xl border border-cashmere-border bg-white p-6">
          <CircleX size={22} className="shrink-0 text-red-700" />
          <p className="text-sm text-cashmere-text">
            We are not able to approve your application at this time. If you have questions, please contact the DCC team.
          </p>
        </div>
      ) : (
        <ApplicationSteps steps={DESIGNER_STEPS} status={designer.status} />
      )}

      {!approved && !declined && (
        <p className="text-sm text-cashmere-text-muted">
          Need to change something?{" "}
          <Link href="/designer/profile" className="text-cashmere-accent-dark underline underline-offset-2">
            Update your profile
          </Link>
          .
        </p>
      )}
    </div>
  );
}
