import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getShowrooms } from "@/lib/shop";
import { ShowroomCards } from "@/components/shop/showroom-cards";
import { VisitForm } from "./visit-form";

export const metadata: Metadata = {
  title: "Our showrooms",
  description: "Visit our furniture showrooms — directions, opening hours and booking a visit.",
};

export default function ShowroomsPage({ searchParams }: PageProps<"/showrooms">) {
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">Our showrooms</h1>
        <p className="mt-1 text-muted">See, touch and sit on the furniture before you buy. Our team will help you choose the right size and finish.</p>
      </div>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-brand-soft" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/showrooms">["searchParams"] }) {
  await connection();
  const [showrooms, sp] = await Promise.all([getShowrooms(), searchParams]);
  const wanted = typeof sp.branch === "string" ? sp.branch : "";
  const now = new Date();
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const last = new Date(now.getTime() + 60 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  return (
    <>
      <ShowroomCards showrooms={showrooms} />
      <section id="book" className="scroll-mt-28 rounded-2xl border border-border bg-surface p-5 sm:p-8">
        <h2 className="text-xl font-semibold">Book a showroom visit</h2>
        <p className="mt-1 text-sm text-muted">Tell us when you&apos;re coming and a sales person will be ready for you — no waiting.</p>
        <VisitForm
          showrooms={showrooms.map((s) => ({ id: s.id, name: s.name }))}
          initialBranch={showrooms.some((s) => s.id === wanted) ? wanted : showrooms.length === 1 ? showrooms[0].id : ""}
          minDate={today}
          maxDate={last}
        />
      </section>
    </>
  );
}
