"use client";

import { useRouter } from "next/navigation";

/** Choosing a date in the calendar opens that date's report straight away. */
export function DatePicker({ date, period, branch }: { date: string; period: string; branch: string }) {
  const router = useRouter();

  return (
    <input key={date} type="date" defaultValue={date} aria-label="Date"
      className="rounded border border-gray-400 bg-transparent p-2"
      onChange={(e) => {
        if (e.target.value >= "2000") router.push(`/reports?${new URLSearchParams({ branch, period, date: e.target.value })}`);
      }} />
  );
}
