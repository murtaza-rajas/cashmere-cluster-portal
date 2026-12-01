"use client";

import Link from "next/link";
import { Check, CircleX } from "lucide-react";
import { useProducer } from "@/contexts/producer-context";
import { PRODUCER_STEPS } from "@/lib/producer-api";

// Level 1 – the applicant follows their application here. DCC Admin moves it
// through the steps (Admin → Factories); approval opens Level 2.
export default function ProducerApplicationStatusPage() {
  const { producer } = useProducer();
  const declined = producer.status === "DECLINED";
  const current = PRODUCER_STEPS.findIndex((s) => s.status === producer.status);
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
        <ol className="flex flex-col rounded-2xl border border-cashmere-border bg-white p-6">
          {PRODUCER_STEPS.map((step, i) => {
            const done = i < current || approved;
            const now = i === current && !approved;
            return (
              <li key={step.status} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
                      done
                        ? "bg-cashmere-navy text-white"
                        : now
                          ? "border-2 border-cashmere-navy text-cashmere-navy"
                          : "border border-cashmere-border text-cashmere-text-muted"
                    }`}
                  >
                    {done ? <Check size={16} /> : i + 1}
                  </span>
                  {i < PRODUCER_STEPS.length - 1 && (
                    <span className={`w-px flex-1 ${done ? "bg-cashmere-navy" : "bg-cashmere-border"}`} />
                  )}
                </div>
                <div className={i < PRODUCER_STEPS.length - 1 ? "pb-6" : ""}>
                  <p className={`font-medium ${done || now ? "text-cashmere-text" : "text-cashmere-text-muted"}`}>
                    {step.label}
                    {now && (
                      <span className="ml-2 rounded-full bg-cashmere-accent/15 px-2 py-0.5 text-xs font-semibold text-cashmere-accent-dark">
                        Current step
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-cashmere-text-muted">{step.description}</p>
                </div>
              </li>
            );
          })}
        </ol>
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
