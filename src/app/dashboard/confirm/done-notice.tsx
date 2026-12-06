import { Button } from "@merqo/ui/primitives";

/** Terminal state for a payment, with a manual way back to the app that sent the vendor here. */
export function DoneNotice({
  message,
  backTo,
}: {
  message: string;
  backTo?: string;
}) {
  return (
    <div className="space-y-3 text-center">
      <p role="status" className="text-lg font-medium">
        {message}
      </p>
      {backTo && (
        <Button asChild variant="outline" size="lg" className="h-12 w-full">
          <a href={backTo}>Back</a>
        </Button>
      )}
    </div>
  );
}
