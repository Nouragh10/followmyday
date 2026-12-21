import { Suspense } from "react";
import { CalendarView } from "@/components/app/CalendarView";

export const metadata = { title: "Calendar" };
export default function CalendarPage() {
  return <Suspense><CalendarView /></Suspense>;
}
