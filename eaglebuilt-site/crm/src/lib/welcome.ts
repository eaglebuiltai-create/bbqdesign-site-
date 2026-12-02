/**
 * The automatic welcome: the one email a new opt-in gets without John
 * touching anything.
 *
 * It does three things and stops. Thanks them for trying the designer, asks
 * what they are planning, and offers to send a layout back. It does not
 * quote a price or sell; the follow-ups in follow-up.ts do that, by hand.
 *
 * What it offers depends on where they are:
 *   local    inside the build area - a layout, then a site visit
 *   away     anywhere else - a design and a budget to take to a local
 *            builder, and a plain statement that we do not install there
 *   unknown  no readable ZIP - asks what city, and promises nothing either way
 *
 * This file is text and rules only, with no database or network in it, so it
 * can be tested and previewed without either. welcome-send.ts does the work.
 */

import { firstName, SIGNATURE } from "./follow-up";
import { areaFromZip } from "./service-area";

export type WelcomeVariant = "local" | "away" | "unknown";

export type WelcomeLead = {
  email: string;
  zip?: string | null;
  name?: string | null;
  source?: string | null;
};

export type Welcome = { variant: WelcomeVariant; subject: string; body: string };

export function variantFromZip(zip?: string | null): WelcomeVariant {
  const area = areaFromZip(zip);
  if (area === "build") return "local";
  if (area === "unknown") return "unknown";
  return "away";
}

/** The Worker files a lead as "service area / Kitchen designer". This is the part after the tag. */
export function funnel(source?: string | null): string {
  return String(source || "")
    .replace(/^(service area|design only|out of area)\s*\/\s*/i, "")
    .trim();
}

/**
 * Is this lead an opt-in - someone who gave an email to open a tool or asked
 * to be contacted, and has heard nothing personal yet?
 *
 * Everything else that reaches ingest is a later step by someone who already
 * opted in (a quote, a quick build, a design sent to their computer) or a
 * direct request that wants a real answer rather than a form letter (the
 * chat, Design Eagle, the ads landing form). Those are left to John.
 */
export function isOptIn(source?: string | null): boolean {
  const f = funnel(source).toLowerCase();
  if (!f) return false;
  return f === "designer" || f.endsWith(" designer") || f === "design-landing" || f.startsWith("bbqdesign");
}

/** Addresses that must never be mailed: ours, and anything that is plainly a test. */
export function isInternal(email: string): boolean {
  const e = email.toLowerCase().trim();
  return (
    e.endsWith("@eaglebuilt.ai") ||
    e === "eaglebuiltai@gmail.com" ||
    e.endsWith("@example.com") ||
    e.endsWith(".test") ||
    e.endsWith(".invalid")
  );
}

/* Which tool they opened, so the first line is true. The gate sends
   "Kitchen designer", "Fire pit designer", "Fireplace designer" or
   "Backyard designer". */
type Tool = "kitchen" | "firepit" | "fireplace" | "backyard";

function toolFrom(source?: string | null): Tool {
  const f = funnel(source).toLowerCase();
  if (f.startsWith("fire pit")) return "firepit";
  if (f.startsWith("fireplace")) return "fireplace";
  if (f.startsWith("backyard")) return "backyard";
  return "kitchen";
}

const TOOL_NAME: Record<Tool, string> = {
  kitchen: "outdoor kitchen designer",
  firepit: "fire pit designer",
  fireplace: "fireplace designer",
  backyard: "backyard designer",
};

/* What to reply with. Specific enough that answering takes one line. */
const ASK: Record<Tool, string> = {
  kitchen:
    "roughly how long you want the island and what you want in it (grill, fridge, sink, bar seating)",
  firepit: "the size and shape you have in mind and whether it is gas or wood",
  fireplace: "roughly how wide and tall you want it and whether it is gas or wood",
  backyard: "what you want out there and roughly how much space you have",
};

export function welcomeEmail(lead: WelcomeLead): Welcome {
  const variant = variantFromZip(lead.zip);
  const tool = toolFrom(lead.source);
  const hi = firstName(lead);

  /* bbqdesign.ai's "design it for me" form never opened a designer. */
  const askedForDesign = /^bbqdesign\s+done-for-you/i.test(funnel(lead.source));
  const thanks = askedForDesign
    ? "Thanks for asking about an outdoor kitchen design."
    : `Thanks for trying the ${TOOL_NAME[tool]}.`;

  const where = variant === "unknown" ? ", and what city you are in" : "";
  const ask =
    `What are you planning? Reply with ${ASK[tool]}${where}, ` +
    "and I will put a layout together and send it back to you.";

  const offer: Record<WelcomeVariant, string | null> = {
    local:
      "You are in the area we build in, so if you like where it lands I can come out, measure, and give you a firm price.",
    away:
      "One thing up front: we only build around Sacramento, so I can't do the install where you are. " +
      "What I can do is the design and an itemized budget, which you can take to a builder near you to price and build.",
    unknown: null,
  };

  const lines = [
    `Hi ${hi},`,
    "",
    `${thanks} I'm John, the contractor behind it.`,
    "",
    ask,
  ];
  if (offer[variant]) lines.push("", offer[variant] as string);
  lines.push("", SIGNATURE);

  return {
    variant,
    subject: askedForDesign ? "Your outdoor kitchen design" : `Thanks for trying the ${TOOL_NAME[tool]}`,
    body: lines.join("\n"),
  };
}
