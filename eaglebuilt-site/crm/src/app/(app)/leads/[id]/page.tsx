import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { StatusBadge } from "@/components/StatusBadge";
import { LeadEditForm } from "@/components/LeadEditForm";
import { AddNoteForm } from "@/components/AddNoteForm";
import { FollowUpEmail } from "@/components/FollowUpEmail";
import { DeleteLeadButton } from "@/components/DeleteLeadButton";
import { RewardCredits } from "@/components/RewardCredits";
import { LeadDesigns } from "@/components/LeadDesigns";
import type { LeadStatusValue } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  /* Next 15 hands params to the page as a promise. */
  const { id } = await params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      notes: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { name: true, email: true } } },
      },
      credits: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { name: true, email: true } } },
      },
      designs: { orderBy: { updatedAt: "desc" } },
    },
  });
  if (!lead) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/leads" className="text-sm font-medium text-blue-800 hover:underline">
          â Back to leads
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">
            {lead.name || lead.email}
          </h1>
          <StatusBadge status={lead.status} />
          {/* Up here rather than below the fold: the design summary can run long
              enough to push a footer control off screen entirely. It still asks
              before deleting, so proximity to the title costs nothing. */}
          <div className="ml-auto">
            <DeleteLeadButton
              leadId={lead.id}
              label={lead.name || lead.email || "this lead"}
              noteCount={lead.notes.length}
            />
          </div>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Created {format(lead.createdAt, "MMM d, yyyy h:mm a")} Â· Updated{" "}
          {format(lead.updatedAt, "MMM d, yyyy h:mm a")}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
          <h2 className="mb-4 font-semibold text-slate-900">Lead details</h2>
          <LeadEditForm
            lead={{
              id: lead.id,
              email: lead.email,
              zip: lead.zip,
              name: lead.name,
              phone: lead.phone,
              designSummary: lead.designSummary,
              source: lead.source,
              status: lead.status as LeadStatusValue,
              nextFollowUp: lead.nextFollowUp?.toISOString() ?? null,
            }}
          />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-4 font-semibold text-slate-900">Notes</h2>
          <AddNoteForm leadId={lead.id} />
          <ul className="mt-6 space-y-4">
            {lead.notes.length === 0 ? (
              <li className="text-sm text-slate-500">No notes yet.</li>
            ) : (
              lead.notes.map((note) => (
                <li key={note.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <p className="whitespace-pre-wrap text-sm text-slate-800">{note.body}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {format(note.createdAt, "MMM d, yyyy h:mm a")}
                    {note.author
                      ? ` Â· ${note.author.name || note.author.email}`
                      : ""}
                  </p>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-1 flex items-baseline gap-2">
          <h2 className="font-semibold text-slate-900">Reward credits</h2>
          <span className="text-xs text-slate-500">internal — never shown in the designer</span>
        </div>
        <p className="mb-4 text-sm text-slate-500">
          A discount they did not take, banked against their next job.
        </p>
        <RewardCredits
          leadId={lead.id}
          credits={lead.credits.map((c) => ({
            id: c.id,
            amount: c.amount,
            reason: c.reason,
            createdAt: c.createdAt.toISOString(),
            author: c.author,
          }))}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-1 flex items-baseline justify-between gap-3">
          <h2 className="font-semibold text-slate-900">Designs</h2>
          <span className="text-xs text-slate-500">opens the designer for this client</span>
        </div>
        <p className="mb-4 text-sm text-slate-500">
          The drawings for this job, kept with the client rather than in one browser.
        </p>
        <LeadDesigns
          leadId={lead.id}
          leadName={lead.name || lead.email}
          designs={lead.designs.map((d) => ({
            id: d.id,
            name: d.name,
            summary: d.summary,
            createdAt: d.createdAt.toISOString(),
            updatedAt: d.updatedAt.toISOString(),
          }))}
        />
      </section>

      <FollowUpEmail
        leadId={lead.id}
        lead={{
          name: lead.name,
          email: lead.email,
          zip: lead.zip,
          designSummary: lead.designSummary,
        }}
      />
    </div>
  );
}
