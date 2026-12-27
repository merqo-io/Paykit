import { defineAdmin, type AdminLegacyAction } from "@merqo/ui/admin";

/** What PayKit adds to the staff portal: no sections of its own and no staff actions. */
export const admin = defineAdmin({
  kit: "paykit",
  sections: [],
  capabilities: {},
});

/**
 * Names for the audit rows the log holds: what vendors and merqo write, and the
 * retired plan and pricing actions that historical rows still carry. A new
 * `recordAudit` action needs an entry here to be filterable by name.
 */
export const LEGACY_ACTIONS: AdminLegacyAction[] = [
  { name: "set_vendor_plan", label: "Set vendor plan" },
  { name: "merqo_vendor_provision", label: "Provisioned vendor" },
  { name: "set_pricing", label: "Set pricing" },
  { name: "record_refund", label: "Recorded refund" },
  { name: "create_booking", label: "Created booking" },
  { name: "create_balance_checkout", label: "Created balance payment" },
  { name: "cancel_booking", label: "Cancelled booking" },
  { name: "reschedule_booking", label: "Rescheduled booking" },
];
