import { test } from "node:test";
import assert from "node:assert/strict";
import { funnel, isInternal, isOptIn, variantFromZip, welcomeEmail } from "./welcome";

test("the area decides the variant", () => {
  assert.equal(variantFromZip("95746"), "local", "Granite Bay");
  assert.equal(variantFromZip("95630"), "local", "Folsom");
  assert.equal(variantFromZip("92120"), "away", "San Diego");
  assert.equal(variantFromZip("94110"), "away", "San Francisco");
  assert.equal(variantFromZip("75081"), "away", "Texas");
  assert.equal(variantFromZip(""), "unknown");
  assert.equal(variantFromZip(null), "unknown");
  assert.equal(variantFromZip("9165551234"), "unknown", "a phone number in the ZIP field");
});

test("the Worker's area tag is stripped before the funnel is read", () => {
  assert.equal(funnel("service area / Kitchen designer"), "Kitchen designer");
  assert.equal(funnel("out of area / bbqdesign done-for-you"), "bbqdesign done-for-you");
  assert.equal(funnel("Kitchen designer"), "Kitchen designer");
});

test("only opt-ins get the welcome", () => {
  for (const s of [
    "service area / Kitchen designer", "out of area / Fire pit designer",
    "design only / Backyard designer", "Fireplace designer", "Designer designer",
    "designer", "design-landing", "out of area / bbqdesign done-for-you", "bbqdesign diy",
  ]) assert.equal(isOptIn(s), true, s);

  for (const s of [
    "service area / designer_quote", "quick_build", "out of area / sent to computer",
    "yard_quote", "chat", "design-eagle", "service area / ads landing — outdoor kitchens",
    "partners", "", null,
  ]) assert.equal(isOptIn(s), false, String(s));
});

test("our own addresses and test addresses are never mailed", () => {
  for (const e of ["info@eaglebuilt.ai", "EagleBuiltAI@gmail.com", "a@example.com", "x@y.test"]) {
    assert.equal(isInternal(e), true, e);
  }
  assert.equal(isInternal("someone@gmail.com"), false);
});

test("local: offers the layout and the site visit, never mentions another builder", () => {
  const m = welcomeEmail({ email: "a@b.co", zip: "95746", source: "service area / Kitchen designer" });
  assert.equal(m.variant, "local");
  assert.equal(m.subject, "Thanks for trying the outdoor kitchen designer");
  assert.match(m.body, /^Hi there,/);
  assert.match(m.body, /Thanks for trying the outdoor kitchen designer\./);
  assert.match(m.body, /What are you planning\?/);
  assert.match(m.body, /send it back to you/);
  assert.match(m.body, /come out, measure/);
  assert.doesNotMatch(m.body, /builder near you/);
});

test("away: design and a budget for a local builder, and no install", () => {
  for (const zip of ["92120", "94110", "33414"]) {
    const m = welcomeEmail({ email: "a@b.co", zip, source: "out of area / Kitchen designer" });
    assert.equal(m.variant, "away", zip);
    assert.match(m.body, /can't do the install/);
    assert.match(m.body, /design and an itemized budget/);
    assert.match(m.body, /builder near you/);
    assert.doesNotMatch(m.body, /come out, measure/, "must not offer a site visit");
  }
});

test("no ZIP: asks the city and promises nothing either way", () => {
  const m = welcomeEmail({ email: "a@b.co", zip: "", source: "design-landing" });
  assert.equal(m.variant, "unknown");
  assert.match(m.body, /what city you are in/);
  assert.doesNotMatch(m.body, /come out, measure|install/);
});

test("the first line names the tool they actually opened", () => {
  assert.match(welcomeEmail({ email: "a@b.co", zip: "95746", source: "service area / Fire pit designer" }).body,
    /Thanks for trying the fire pit designer\./);
  assert.match(welcomeEmail({ email: "a@b.co", zip: "95746", source: "Backyard designer" }).body,
    /Thanks for trying the backyard designer\./);
  const asked = welcomeEmail({ email: "a@b.co", zip: "92120", name: "Sarah Chen", source: "out of area / bbqdesign done-for-you" });
  assert.match(asked.body, /^Hi Sarah,/);
  assert.match(asked.body, /Thanks for asking about an outdoor kitchen design\./);
  assert.doesNotMatch(asked.body, /trying the/);
});

test("nothing is left for a human to fill in", () => {
  for (const zip of ["95746", "92120", ""]) {
    const m = welcomeEmail({ email: "a@b.co", zip, source: "Kitchen designer" });
    assert.doesNotMatch(m.body, /\[|\]|undefined|null/);
    assert.match(m.body, /John Simpson\nEagleBuilt AI\n/);
  }
});
