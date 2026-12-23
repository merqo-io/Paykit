import { startTransition, type FormEvent } from "react";

/**
 * `onSubmit` for a `useActionState` form. React 19 resets a form once its
 * `action` settles, error or not; dispatching from the submit event does not,
 * so what the user typed survives. A form that must submit before JavaScript
 * loads keeps its `action` too: `preventDefault` stops React running it twice.
 */
export function submitKeepingValues(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
}
