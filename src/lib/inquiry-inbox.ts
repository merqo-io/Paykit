import { createServerClient } from "@/lib/supabase/server";
import type { Inquiry, InquiryForm, InquiryStatus } from "@/lib/types";
import { INQUIRY_COLUMNS, INQUIRY_FORM_COLUMNS } from "@/lib/columns";

export async function getInquiryForm(
  vendorId: string,
): Promise<InquiryForm | null> {
  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("inquiry_forms")
    .select(INQUIRY_FORM_COLUMNS)
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (error) {
    console.error("getInquiryForm failed", error.message);
    return null;
  }
  return data;
}

const INQUIRY_LIST_CAP = 200;

/**
 * Every inquiry not yet converted (a converted one lives on as its booking),
 * newest first, or null when a read failed. Declined ones are listed so they
 * stay reachable; they are read apart from the open ones so that their share of
 * the row cap can never push an open inquiry off the list.
 */
export async function listOpenInquiries(
  vendorId: string,
): Promise<Inquiry[] | null> {
  const supabase = await createServerClient();
  const read = (statuses: InquiryStatus[]) =>
    supabase
      .from("inquiries")
      .select(INQUIRY_COLUMNS)
      .eq("vendor_id", vendorId)
      .in("status", statuses)
      .order("created_at", { ascending: false })
      .limit(INQUIRY_LIST_CAP);
  const [open, declined] = await Promise.all([
    read(["new", "contacted"]),
    read(["declined"]),
  ]);
  const error = open.error ?? declined.error;
  if (error) {
    console.error("listOpenInquiries failed", error.message);
    return null;
  }
  return [...(open.data ?? []), ...(declined.data ?? [])].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
}

export async function getInquiry(
  vendorId: string,
  inquiryId: string,
): Promise<Inquiry | null> {
  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select(INQUIRY_COLUMNS)
    .eq("vendor_id", vendorId)
    .eq("id", inquiryId)
    .maybeSingle();
  if (error) {
    console.error("getInquiry failed", error.message);
    return null;
  }
  return data;
}

export async function getInquiryForBooking(
  vendorId: string,
  bookingId: string,
): Promise<Inquiry | null> {
  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select(INQUIRY_COLUMNS)
    .eq("vendor_id", vendorId)
    .eq("booking_id", bookingId)
    .maybeSingle();
  if (error) {
    console.error("getInquiryForBooking failed", error.message);
    return null;
  }
  return data;
}
