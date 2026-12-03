import { useId, type ReactNode } from "react";

type ControlProps = { id: string; className: string; "aria-invalid": true | undefined; "aria-describedby": string | undefined };

type Props = { label: string; hint?: ReactNode; error?: string; className?: string; children: (props: ControlProps) => ReactNode };

/** A labelled control with its hint and error wired up for screen readers. */
export function Field({ label, hint, error, className = "", children }: Props) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className={`field content-start ${className}`}>
      <label className="label" htmlFor={id}>{label}</label>
      {children({ id, className: "input", "aria-invalid": error ? true : undefined, "aria-describedby": described || undefined })}
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="error-text" data-error>{error}</p>}
    </div>
  );
}
