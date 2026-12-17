import type { Metadata } from "next";
import PageLayout from "@/components/PageLayout";

export const metadata: Metadata = {
  title: "Page Not Found",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return (
    <PageLayout title="Page not found">
      <p>The page you are looking for does not exist.</p>
    </PageLayout>
  );
}
