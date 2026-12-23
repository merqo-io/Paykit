import { startTransition, type FormEvent } from "react";

/**
 * `onSubmit` for a `useActionState` form. React 19 resets a form once its
 * `action` settles, error or not; dispatching from the submit event does not,
 * so what the user typed survives.
 *
 * Keep `action` as well on any form that is in the server-rendered HTML (in
 * practice, anything not inside a dialog opened by a click). Without it, a
 * submit before hydration is a plain GET: the values are lost and end up in the
 * URL and server logs. `preventDefault` stops React running the action twice.
 */
export function submitKeepingValues(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
}
