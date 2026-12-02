"use client";

import Link from "next/link";
import { CircleX } from "lucide-react";
import { ApplicationSteps } from "@/components/application-steps";
import { useProducer } from "@/contexts/producer-context";
import { PRODUCER_STEPS } from "@/lib/producer-api";

// Level 1 – the applicant follows their application here. DCC Admin moves it
// through the steps (Admin → Factories); approval opens Level 2.
export default function ProducerApplicationStatusPage() {
  const { producer } = useProducer();
  const declined = producer.status === "DECLINED";
  const approved = producer.status === "ACTIVE";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="font-serif text-3xl tracking-tight text-cashmere-text">
          {approved ? "Welcome to DCC" : "Your application"}
        </h1>
        <p className="mt-1 text-cashmere-text-muted">
          {approved
            ? `${producer.companyName} is a DCC Approved Producer. The Producer Workspace features in the menu will open here as they are released.`
            : declined
              ? "Thank you for applying to join DCC."
              : `Thank you for applying to join DCC. You can follow your application here and keep your company profile up to date while we review it.`}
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
        <ApplicationSteps steps={PRODUCER_STEPS} status={producer.status} />
      )}

      {!approved && !declined && (
        <p className="text-sm text-cashmere-text-muted">
          Need to change something?{" "}
          <Link href="/producer/profile" className="text-cashmere-accent-dark underline underline-offset-2">
            Update your company profile
          </Link>
          .
        </p>
      )}
    </div>
  );
}
