import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Section } from "@merqo/ui";
import { PageShell } from "@/components/page-shell";
import { getVendorSession } from "@/lib/vendor-session";
import { pathWithSearch } from "@/lib/return-to";
import { searchBookings } from "@/lib/bookings";
import { getInquiryForm, listOpenInquiries } from "@/lib/inquiry-inbox";
import { ListError } from "@/components/list/list-error";
import { UrlPager } from "@/components/list/url-pager";
import { BookingFilters } from "./booking-filters";
import { BookingTable } from "./booking-table";
import { NewBookingDialog } from "./new-booking-dialog";
import { InquiryFormSettings } from "./inquiry-form-settings";
import { InquiryTable } from "./inquiry-table";
import {
  BOOKING_PAGE_SIZE,
  bookingListHref,
  hasActiveFilters,
  parseBookingListParams,
} from "./list-params";

export const metadata: Metadata = {
  title: "Bookings",
};

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const params = parseBookingListParams(rawParams);
  const { user } = await getVendorSession(
    pathWithSearch("/dashboard/bookings", rawParams),
  );
  const [result, inquiries, inquiryForm] = await Promise.all([
    searchBookings(user.id, { ...params, pageSize: BOOKING_PAGE_SIZE }),
    listOpenInquiries(user.id),
    getInquiryForm(user.id),
  ]);
  const total = result.ok ? result.total : 0;
  const pageCount = Math.max(1, Math.ceil(total / BOOKING_PAGE_SIZE));
  if (result.ok && params.page > pageCount) {
    redirect(bookingListHref({ ...params, page: pageCount }));
  }
  const filtered = hasActiveFilters(params);

  return (
    <PageShell
      title="Bookings"
      description="Deposit now, balance later, for events booked ahead."
      action={<NewBookingDialog />}
    >
      <Section
        title={
          inquiries
            ? `Inquiries (${inquiries.filter((i) => i.status !== "declined").length})`
            : "Inquiries"
        }
      >
        <div className="flex justify-end">
          <InquiryFormSettings form={inquiryForm} />
        </div>
        {inquiries ? (
          <InquiryTable inquiries={inquiries} />
        ) : (
          <ListError
            retryHref={bookingListHref(params)}
            message="Couldn’t load inquiries"
          />
        )}
        <p className="text-xs text-muted-foreground">
          Inquiries that don’t become a booking are deleted 12 months after they
          were sent.
        </p>
      </Section>

      <Section
        className="mt-10"
        title={result.ok ? `Your bookings (${total})` : "Your bookings"}
      >
        <BookingFilters params={params} />
        {result.ok ? (
          <BookingTable bookings={result.rows} filtered={filtered} />
        ) : (
          <ListError
            retryHref={bookingListHref(params)}
            message="Couldn’t load bookings"
          />
        )}
        {result.ok && (
          <UrlPager
            label="Bookings pages"
            page={params.page}
            pageCount={pageCount}
            href={(next) => bookingListHref({ ...params, page: next })}
          />
        )}
      </Section>
    </PageShell>
  );
}
