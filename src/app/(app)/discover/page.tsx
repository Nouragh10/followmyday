import { Suspense } from "react";
import { DiscoverView } from "@/components/app/DiscoverView";

export const metadata = { title: "Discover" };
export default function Page() { return <Suspense><DiscoverView /></Suspense>; }
