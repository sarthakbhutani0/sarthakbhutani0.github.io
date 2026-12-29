import type { Metadata } from "next";
import { GuestsPage } from "@/components/guests/guests-page";
import { pageMetadata } from "@/lib/content/entries";

export const metadata: Metadata = pageMetadata({
  title: "Guests",
  description: "Put your name on a module, pick a colour, leave a line, and run in production with everybody else.",
  path: "/guests/",
  image: "guests",
});

export default function Guests() {
  return <GuestsPage />;
}
