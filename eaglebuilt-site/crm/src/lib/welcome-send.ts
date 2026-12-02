/**
 * Sends the automatic welcome for a lead that has just been ingested.
 *
 * Off unless WELCOME_EMAIL_ENABLED is "1" and RESEND_API_KEY is set. With
 * either missing this returns before it reads or writes anything, so shipping
 * the code does not send mail.
 *
 * One welcome per address, ever:
 *   - an address that already had a lead before this one is skipped. They
 *     have been in the CRM, possibly mid-conversation with John, and "thanks
 *     for trying the designer" would read as not knowing who they are.
 *   - the WelcomeEmail row is claimed before the send. Its unique email means
 *     two signups landing together cannot both get through.
 *
 * Never throws. Ingest has already stored the lead by the time this runs, and
 * nothing here may turn a stored lead into an error.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isInternal, isOptIn, welcomeEmail } from "@/lib/welcome";

const FROM = "John Simpson <info@eaglebuilt.ai>";
const REPLY_TO = "info@eaglebuilt.ai";

export type WelcomeResult =
  | "off"
  | "not-opt-in"
  | "internal"
  | "returning"
  | "already-welcomed"
  | "sent"
  | "failed";

type IngestedLead = {
  id: string;
  email: string;
  zip: string;
  name: string | null;
  source: string;
  createdAt: Date;
};

const VARIANT_LABEL = { local: "build area", away: "outside build area", unknown: "no ZIP" } as const;

export async function sendWelcome(lead: IngestedLead): Promise<WelcomeResult> {
  try {
    /* Trimmed: a key pasted with a trailing newline corrupts the header and
       reads as "API key is invalid" at Resend's end. */
    const key = String(process.env.RESEND_API_KEY || "").trim();
    if (process.env.WELCOME_EMAIL_ENABLED !== "1" || !key) return "off";

    if (!isOptIn(lead.source)) return "not-opt-in";
    if (isInternal(lead.email)) return "internal";

    /* Strictly earlier, not merely "another row": two signups for a new
       address landing together would otherwise each see the other and both
       stand down. The claim below settles which of them sends. */
    const earlier = await prisma.lead.findFirst({
      where: { email: lead.email, id: { not: lead.id }, createdAt: { lt: lead.createdAt } },
      select: { id: true },
    });
    if (earlier) return "returning";

    const mail = welcomeEmail(lead);

    let claimId: string;
    try {
      const claim = await prisma.welcomeEmail.create({
        data: { email: lead.email, leadId: lead.id, variant: mail.variant },
        select: { id: true },
      });
      claimId = claim.id;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        return "already-welcomed";
      }
      throw e;
    }

    let ok = false;
    let detail = "";
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: FROM,
          to: [lead.email],
          /* John gets a copy, so the thread is in his inbox when they reply
             and he can see exactly what they were sent. */
          bcc: [REPLY_TO],
          reply_to: REPLY_TO,
          subject: mail.subject,
          text: mail.body,
        }),
        signal: AbortSignal.timeout(8000),
      });
      ok = r.ok;
      if (!ok) detail = `Resend ${r.status}`;
    } catch {
      detail = "Resend unreachable";
    }

    await prisma.welcomeEmail.update({
      where: { id: claimId },
      data: { status: ok ? "sent" : "failed" },
    });
    await prisma.note.create({
      data: {
        leadId: lead.id,
        body: ok
          ? `Auto-reply sent: welcome (${VARIANT_LABEL[mail.variant]}).`
          : `Auto-reply FAILED (${detail}). Nothing was sent - reply by hand.`,
      },
    });
    return ok ? "sent" : "failed";
  } catch (e) {
    console.error("welcome: " + (e instanceof Error ? e.message : String(e)));
    return "failed";
  }
}
