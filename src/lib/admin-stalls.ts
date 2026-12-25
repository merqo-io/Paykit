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

export function stallProfiles(supabase: ServiceClient) {
  return (supabase as unknown as MerqoProfiles)
    .schema("merqo")
    .from("vendor_profile")
    .select("vendor_id, stall_name");
}

/** Stall names for the given vendors. */
export async function stallNamesFor(
  supabase: ServiceClient,
  ids: string[],
): Promise<Map<string, string>> {
  const { data, error } = await stallProfiles(supabase).in("vendor_id", ids);
  if (error) throw new Error(`stallNames: ${error.message}`);
  return new Map((data ?? []).map((p) => [p.vendor_id, p.stall_name]));
}

export function vendorHref(id: string): string {
  return `/admin/vendors/${id}`;
}
