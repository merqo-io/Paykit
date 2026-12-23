import { CircleCheck } from "lucide-react";
import { Button, cn } from "@merqo/ui/primitives";

/** Terminal state for a payment, with a manual way back to the app that sent the vendor here. */
export function DoneNotice({
  message,
  backTo,
  backLabel = "Back",
  tone = "success",
}: {
  message: string;
  backTo?: string;
  backLabel?: string;
  /** `success` for money taken in, `neutral` for a decline. */
  tone?: "success" | "neutral";
}) {
  return (
    <div className="w-full space-y-3 text-center">
      <p
        role="status"
        className={cn(
          "flex items-center justify-center gap-2 text-lg font-medium",
          tone === "success" && "font-semibold text-success",
        )}
      >
        {tone === "success" && (
          <CircleCheck className="size-6 shrink-0" aria-hidden />
        )}
        {message}
      </p>
      {backTo && (
        <Button asChild variant="outline" size="lg" className="h-12 w-full">
          <a href={backTo}>{backLabel}</a>
        </Button>
      )}
    </div>
  );
}
