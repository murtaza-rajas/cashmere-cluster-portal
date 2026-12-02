import { Check } from "lucide-react";

export interface ApplicationStep<S extends string = string> {
  status: S;
  label: string;
  description: string;
}

// Level 1 application progress, shared by the DCC portals: the steps in
// order, done ones ticked, the current one marked. The last step is approval.
export function ApplicationSteps<S extends string>({ steps, status }: { steps: ApplicationStep<S>[]; status: S }) {
  const current = steps.findIndex((s) => s.status === status);
  const approved = current === steps.length - 1;
  return (
    <ol className="flex flex-col rounded-2xl border border-cashmere-border bg-white p-6">
      {steps.map((step, i) => {
        const done = i < current || approved;
        const now = i === current && !approved;
        const last = i === steps.length - 1;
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
              {!last && <span className={`w-px flex-1 ${done ? "bg-cashmere-navy" : "bg-cashmere-border"}`} />}
            </div>
            <div className={last ? "" : "pb-6"}>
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
  );
}
