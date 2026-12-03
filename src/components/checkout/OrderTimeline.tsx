import { formatWhen, type Step } from "./order-copy";

const STATE_WORDS: Record<Step["state"], string> = {
  done: "done", current: "current step", upcoming: "not yet", cancelled: "current step",
};

const DOT: Record<Step["state"], string> = {
  done: "border-velvet bg-velvet",
  current: "border-gold bg-champagne ring-4 ring-champagne/45",
  upcoming: "border-line bg-porcelain",
  cancelled: "border-hibiscus bg-hibiscus",
};

export function OrderTimeline({ steps }: { steps: Step[] }) {
  return (
    <ol aria-label="Order progress">
      {steps.map((step, i) => (
        <li
          key={step.label}
          aria-current={step.state === "current" || step.state === "cancelled" ? "step" : undefined}
          className="relative grid grid-cols-[1rem_1fr] gap-4 pb-6 last:pb-0"
        >
          {i < steps.length - 1 && (
            <span aria-hidden="true" className={`absolute top-5 bottom-0 left-[calc(0.5rem-0.5px)] w-px ${step.state === "done" ? "bg-gold" : "bg-line"}`} />
          )}
          <span aria-hidden="true" className={`mt-1.5 size-4 rounded-full border ${DOT[step.state]}`} />
          <div>
            <p className={step.state === "upcoming" ? "text-muted" : step.state === "cancelled" ? "font-semibold text-hibiscus" : "font-semibold"}>
              {step.label}
              <span className="sr-only">, {STATE_WORDS[step.state]}</span>
            </p>
            {step.note && <p className="hint">{step.note}</p>}
            {step.at && <p className="hint">{formatWhen(step.at)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
