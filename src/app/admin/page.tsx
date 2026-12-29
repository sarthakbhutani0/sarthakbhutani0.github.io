import type { Metadata } from "next";
import { Admin } from "@/admin/entry-point";
import { release } from "@/lib/content/build";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <Admin release={release} />;
}
