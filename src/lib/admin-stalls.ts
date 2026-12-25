import { readAllRows } from "@/lib/read-all-rows";
import type { createServiceClient } from "@/lib/supabase/server";

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

type ReadResult<T> = PromiseLike<{
  data: T | null;
  error: { message: string } | null;
}>;
type StallRow = { vendor_id: string; stall_name: string };

// merqo owns this table, so it is outside paykit's generated types. A plain
// select: merqo's profile RPC would create a row for a vendor that has none.
type MerqoProfiles = {
  schema(name: "merqo"): {
    from(table: "vendor_profile"): {
      select(columns: string): {
        order(column: string): {
          range(from: number, to: number): ReadResult<StallRow[]>;
        };
        in(column: string, values: string[]): ReadResult<StallRow[]>;
      };
    };
  };
};

export type StallNames = {
  names: Map<string, string>;
  /** The read failed, so a missing name says nothing about the vendor. */
  failed: boolean;
};

export const STALL_NAMES_NOTICE = "Stall names could not be loaded.";

/**
 * Stall names for `ids`, or for every vendor. They are display names from a
 * table outside paykit, so a failed read is logged and reported, never thrown.
 */
export async function readStallNames(
  supabase: ServiceClient,
  ids?: string[],
): Promise<StallNames> {
  const profiles = () =>
    (supabase as unknown as MerqoProfiles)
      .schema("merqo")
      .from("vendor_profile")
      .select("vendor_id, stall_name");
  const logged = async (read: ReadResult<StallRow[]>) => {
    const res = await read;
    if (res.error) {
      console.error("stall names read failed", res.error.message);
    }
    return res;
  };
  const unread = { names: new Map<string, string>(), failed: true };
  const byVendor = (rows: StallRow[]) => ({
    names: new Map(rows.map((p) => [p.vendor_id, p.stall_name])),
    failed: false,
  });
  if (ids) {
    const { data, error } = await logged(profiles().in("vendor_id", ids));
    return error || !data ? unread : byVendor(data);
  }
  try {
    const rows = await readAllRows((from, to) =>
      logged(profiles().order("vendor_id").range(from, to)),
    );
    return byVendor(rows);
  } catch {
    return unread;
  }
}

export function vendorHref(id: string): string {
  return `/admin/vendors/${id}`;
}
