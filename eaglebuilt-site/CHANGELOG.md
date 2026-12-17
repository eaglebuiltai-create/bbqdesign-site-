# EagleBuilt AI — changelog

The build stamp is bottom-right in the designer (`build YYYY-MM-DD · N`). If what
you see there is lower than **Latest** below, you are on a cached or older copy —
hard-reload with Ctrl+Shift+R.

| | Build |
|---|---|
| **Latest built** | 2026-12-17 · 118 |
| **Live on eaglebuilt.ai** | 2026-12-17 · 118 ✅ |

Deploy — from `C:\Users\johns\Eaglebuilt AI. Claude\eaglebuilt-site`:

```
npx wrangler deploy
```

About 8 seconds. `wrangler.toml` pins the Worker name `fragrant-butterfly-5c92`,
which is what keeps `eaglebuilt.ai` and `www.eaglebuilt.ai` attached — never
change it. Dashboard drag-and-drop of `Downloads\eaglebuilt-site-live` still
works as a fallback.


## 2026-12-17 — voice: "move the refrigerator to the other side of the grill" (build 114)

In the eaglebuilt.ai designer that sentence **added a second grill**: the talk
button had no rule for moving anything, so the word "grill" fell through to the
equipment rules. The Talon studio had move rules of its own, and Design Eagle
(the chat) a third set. Three parsers, three answers.

Now one file, `site/assets/voice-spatial.js`, holds the rules for where a piece
sits and both designers load it (the studio keeps a copy at
`eb-studio/app/voice-spatial.js` — edit the site's, then copy):

- other side of, left / right of, next to, between, the ends, the corner, swap,
  move to another leg, on straight, L and U islands
- pieces by type, by brand ("the Lynx"), by position ("the second drawer", "the
  one on the end") and "it" for the selected piece; two that match gets a
  question, and the next few words answer it
- a move it cannot place says so and never adds equipment
- undo / redo by voice in the eaglebuilt.ai designer (the studio already had it)

The command log is on in both designers. Every spoken command is kept in the
browser with the layout before and after. "That's wrong" — said, or the button
under each reply — flags the last command and puts the design back. Failed and
flagged commands also go to the EAGLE_MISSES log tagged with the site. Open the
designer once with `?log` and an **Export failed commands** button stays on that
device; the file it saves has a CASE line per command for `src/voice-cases.json`.

Build 115 adds **Copy log** and **Clear log** to the top bar (with `?log`), the
same as the Talon studio: copy, paste into a message.

Build 116, from John's first exported log (28 commands, `src/voice-cases.json`):
- "Add a refrigerator between the side burner and the grill" added a **grill**: the
  equipment rules read the whole sentence. An add that says where is now split
  (`addWhere`), the piece added, then placed.
- "Delete that", "remove the last piece", "remove the left grill", "remove the LTE"
  point at one piece (`target`). "The combo drawer" with no verb picks the piece
  instead of adding another.
- "To the other side" on a straight run is the other end. "40-inch" reads as a size,
  and a named piece (griddle) honours it. "Bartending station" is the bar centre.
  "Sync" is "sink". A unit under a grill shows in the log as `grill+combo`.
- Same changes in the Talon studio (voice-r13).

Build 117, from John's second log (37 commands, read off the catalog cards):
- A piece asked for by its catalog name is matched on the name (`byProductName`):
  "30 inch triple drawer", "ALXE 30 inch with rotisserie", "single side burner",
  "beverage cooler", "24 inch Versa power". Two words of the name must match.
- "Add Alfresco power burner" switched brand and stopped; it now adds the piece.
- "Remove the three drawer" removed THREE drawers; it is one triple drawer.
- "Swap" heard as "stop", "griddle" as "Gradle", "Alfresco" as "Del Frisco",
  "a 30 inch" as "530 inch".
- "Move it left" / "move it to the left" moves one place over (`step`).
- Same in the Talon studio (voice-r14).

Build 118, from John's third log (30 commands, the first on a current build):
- Two or three pieces in one sentence are each added: "a 30 inch triple drawer and a
  side burner", "a sink, a fridge and a trash".
- "Repeat that" / "again" / "one more" adds the last piece again.
- "The griddle to the left", with no verb, moves it one place.
- "Swap X and Y" also arrives as "stop X in Y"; "wok" as "walk"; "8 inch filler" as "8X filler".
- Same in the Talon studio (voice-r15).

Tests: `src/voice-spatial.test.mjs`, 68 commands plus the field log, in `npm test`.

Not done: nudging by inches by voice in the eaglebuilt.ai designer (the studio
can), an AI fallback for sentences the rules miss, and the open Design Eagle
chat misses (under the pizza oven, "move that to the other side", go back after
an add).


## 2026-12-03 — session recordings, because the numbers are too small to count

A tech guru's read was that the bottleneck is showing a price before anyone
talks to John. The evidence says otherwise: the one local job that went through
the tool closed **at** the tool's price ($9,787 quoted, $10,000 signed), 4 of 5
opt-ins did start building, and `design_empty_action` is 0. What the site has
is a traffic problem — 1 real local prospect in 66 days, 90%+ of opt-ins out of
area — not a pricing problem.

The natural next thought is an A/B test. The arithmetic kills it. At ~5 opt-ins
a week, detecting even a **doubling** of a conversion rate needs ~400 opt-ins
— about 18 months. A realistic 20% lift needs ~7,800, which is decades. An A/B
test here is not slow, it cannot conclude. So the B-variant site at
`C:Usersjohnseaglebuilt-ab-test` stays unwired on purpose.

Five a week is too few to count and plenty to **watch**. So Microsoft Clarity
(free, unsampled session recordings and click heatmaps) goes into
`assets/track.js` — the one file all 842 pages load, designer included.

Two deliberate touches make the recordings usable rather than just available:

- **Sessions carry the service-area bucket.** With 90%+ of visitors nowhere
  near Sacramento, an unfiltered queue is mostly people who can never buy.
  Filtering to `area = service` is the difference between a useful hour and a
  wasted one.
- **Every `ebTrack` name becomes a tag**, so a session can be found by what
  happened in it — "show me the ones where `quote_open` fired".

Privacy: email, phone and ZIP fields are stamped `data-clarity-mask` in code,
on load and again on focus for the fields the gate and chat widget build on
demand. No field value is ever sent as a tag — the `ebArea` note already treats
a ZIP beside an email as edging toward identifying someone, and that standard
is kept here. Belt and braces over the dashboard setting, because a dashboard
can be changed by accident and this file cannot.

The mechanism is the same inert-until-configured rule the Google IDs above it
follow: empty means no request and no cookie. It is **configured** — project
`zdah7jmdr5` (`eaglebuilt.ai` on Clarity) — so every page records from this
deploy onward. Clarity's own masking default is on top of the code-level
masking above.

Verified against a stubbed DOM, 15/15, in both states. Configured, the page
requests exactly two scripts and nothing else:

```
https://www.clarity.ms/tag/zdah7jmdr5
https://www.googletagmanager.com/gtag/js?id=G-1P2Q3CD8TZ
```

First recordings need a little traffic before they appear. The first thing
worth doing is filtering to `area = service` — otherwise the queue is almost
all people who can never buy.

**The first deploy did not record anything, and said so only in the console.**
`site/_headers` pins a deliberately tight CSP, and `clarity.ms` was not on the
allowlist, so the browser refused the script:

```
Loading the script 'https://www.clarity.ms/tag/zdah7jmdr5' violates the
following Content Security Policy directive: "script-src 'self' ..."
```

Three directives needed it, not one — `script-src` for the tag,
`connect-src` for the upload, `img-src` for the pixel. Worth remembering that
this failure is **silent**: the tag is present in the page, the config is
right, the deploy succeeds, and nothing records. Only a browser console says
otherwise, which is why a live check beats a green deploy.

**And the live check found a second, worse one.** With the script finally
running, the masking was verified on `/consultation/` — and `cZip` was
**not masked**. The selector matched lower-case `[name*="zip"]`, written on
the belief that every field here is lower case. The real names are `cZip`,
`cPhone`, `ebEmail`, `ebZip`, `fName`, `fZip` — camelCase with a prefix — so
that selector matched nothing. Email and phone were covered only by the
`type=` selectors, which was luck, not design. The designer gate's ZIP was
recorded unmasked on the live site for about five minutes.

Masking is now a JavaScript regex rather than a CSS selector: case-insensitive
without depending on the CSS `i` flag, reading `id` as well as `name`, so a
field cannot slip through on capitalisation. The test suite was rewritten to
use the **real** field names grepped out of the HTML — the old one tested
invented lowercase names and passed while the live site leaked. Design inputs
(`inDepth`, `inLength`, `coQ`) are asserted to stay *visible*, since masking
those would blind the recordings this whole exercise exists to produce.

Pixel also moved: Clarity drops it on `c.clarity.ms`, not `c.bing.com`.

---

## 2026-12-03 — a Sacramento city page that can actually rank

The five city pages from 18 November cover Roseville, Rocklin, Folsom, Granite
Bay and El Dorado Hills. Sacramento, the biggest city in the service area, had
nothing indexable: `/outdoor-kitchens-sacramento/` is `noindex` on purpose
(commit `1a0eb77`) because it is the paid-ads landing page.

So the organic page lives at **`/outdoor-kitchens-sacramento-ca/`**. The ads
page is untouched and stays noindex.

Measured 3 December, signed out: EagleBuilt is #1 in the map pack for
"bbq island builder roseville ca" and absent from all 30 results for
"outdoor kitchen builder sacramento". This page is aimed at the second one.

Wired into the sitemap, both service-area lists on all five sibling pages, the
homepage card grid and footer, and the projects lede.

---

## 2026-12-03 · 103 — the quote button takes the loudest spot on a phone

Under the island on a phone the one full-width control was "Finish on your
computer or iPad". Over Nov 26 - Dec 2, the first week the middle of the funnel
was measured at all, one person used it and **nobody opened the quote form**
(`quote_open` 0 users, against 4 who placed a piece by hand and 1 who exported).

The quote now holds that slot - red, 48px, full width, the same red as the
header chip. The computer hand-off sits under it at 34px: demoted, not removed.

`renderStrip` also used to hide the whole block whenever a piece was selected,
and placing a piece selects it - so the bar vanished at the moment somebody had
just built something. The quote now stays for as long as there is an island;
only the secondary line steps aside for the piece controls.

Desktop is untouched: the slot strip is phone-only.

---

## Unreleased — 2026-11-21 (preview): equipment cutout reference

`/dimensions/cutouts/` is now a searchable hub, with brand pages for Blaze,
Hestan and Yoder and one page per model (`/dimensions/cutouts/<brand>/<model>/`).
Built for someone standing at the slab: a search box at the top filters by
model, brand or type as you type; cutout W × H × D in big fractions; overall
size, spec sheet link and "verified" date on every row; a missing dimension
says "check spec sheet", never a guess. No prices, ratings or reviews.

Generated from `data/cutouts.json` (the 2026-11-21 equipment audit) by
`node tools/build-cutouts.mjs`, which also refreshes the cutout URLs in
`sitemap.xml`. "Design an island with this" opens the designer with the piece
placed (`/design/app/?add=<key>`) when the designer carries the model.
BLZ-26-PZOVN is not listed; BLZ-LTE3OVN replaces it and answers a search for
the old number. `src/cutouts.test.mjs` holds the page rules.

---

## Build 102 — 2026-11-04 (live): the plan prints to scale

The title block has said **NTS** since it was built. A plan checker scales
off the sheet, so NTS is a drawing they cannot use — which came up the
moment a real permit needed one.

`view2d.s` is pixels per world inch and the canvas is `CW` css pixels wide,
so printed `W` inches wide the ratio is `CW / (view2d.s * W)`. Turned round:
to land on a chosen ratio `D` the canvas must print at exactly
`CW / (view2d.s * D)` inches. So `beforeprint` picks the largest standard
architectural scale whose sheet still fits the paper, then sets the printed
size to match it rather than filling the page.

**The canvas takes the paper's proportions while printing.** Without that the
scale is decided by whatever shape his window happens to be: a wide window
leaves a hundred inches of empty world either side of the island, and that
slack costs a full scale step. Cathi's island went from printing 3.42" wide
to 5.13" on the same sheet — 1/4" up to 3/8" scale — purely from removing it.
DPR goes to 3 for the print draw so the dimension text stays sharp once it is
squeezed onto six inches of paper.

| Island | Scale picked | Prints |
|---|---|---|
| 6 ft straight | 3/4" = 1'-0" | 3.75" wide |
| 10 ft straight | 1/2" = 1'-0" | 5.00" wide |
| Cathi, 13'8" U | 3/8" = 1'-0" | 5.13" wide |
| 20 ft U | 1/4" = 1'-0" | 5.00" wide |

**A graphic scale bar** is drawn bottom-left, in world units, captioned
*“Measure this bar to confirm the sheet printed at 100%”*. It is the honest
authority: a browser set to “fit to page”, or a photocopier, breaks the
ratio in the title block but cannot break the bar. If nothing fits, the
block still says NTS rather than claiming a scale it is not drawn at.

Printing also fits the island first, so the sheet shows all of it whatever he
had zoomed to — a plan cropped at the paper edge is worse than a smaller one.
His view and palette both go back on `afterprint`.

One hazard caught on the way: `PRINT_SCALE` and `PRINT_CANVAS` were declared
below `sizeCanvas` and `drawTitleBlock`, which read them. Function
declarations hoist and `let` does not — it stays in the temporal dead zone
until its line runs, so a draw before that point would throw and take the
designer down with it. Declared above first use instead.

---

## Build 101 — 2026-11-03 (live): the combo units, read off the ladder

The ten Diablo combo units, held back at build 99 because the price column
sits a row low in the photograph of their sheet and every price might have
belonged to its neighbour.

Resolved without a better photograph, from the numbers themselves. There are
ten prices for ten rows, so nothing is missing and the only question was the
offset. Read straight, the block gives two parallel ladders:

| Bay | Plain door | Propane/trash | Uplift |
|---|---|---|---|
| 28 1/2" | $690 | $775 | +$85 |
| 30 1/2" | $700 | $785 | +$85 |
| 34 1/2" | $800 | $900 | +$100 |
| 37 1/8" | $870 | $960 | +$90 |

Both columns ascend with width and the propane uplift holds at every size.
Shifted by one, propane comes out cheaper than plain and a price is left
orphaned - so the straight reading is the right one.

A third check fell out of loading them: cut-out plus the usual 2" of frame
lands each unit exactly on its nominal name. The "30in Combo" eats 30.5" of
run, the "36in" eats 36.5". Dimensions read correctly as well as prices.

Still out, and needing Diablo rather than arithmetic: four drawer and trash
rows where the dimension count and the price count disagree, and two sinks
printed with no cut-out height. The 39" combo prints its width as "37 1/5",
which is not a fraction anyone cuts to; carried as 37 1/8 with a comment.

Diablo now stands at 54 components, the largest brand in the catalog.

---

## Build 100 — 2026-10-29 (live): Ctrl+P gives you the sheet

The print button has made the DRAWING light since build 93. It never made the
PAGE printable: there was no print stylesheet at all, so Ctrl+P put the dark
panels, the icon rail, EagleOne and every floating chip onto the paper, and
cropped the plan to a single viewport.

Now the page prints as the drawing and nothing else. Chrome is hidden, the
100vh flex layout is undone — without that the sheet is one screen tall and
the rest is simply cut off — and the canvas leaves its absolute full-bleed
position for ordinary flow at its own aspect ratio.

That last part is the one worth guarding. Stretched to the proportions of the
paper the island comes out visibly wrong, and a drawing carrying a scale and a
title block should not lie about shape. Measured in Chrome at 903 x 1378 on
the page against a 0.656 bitmap ratio, held at 0.656.

**A canvas is a bitmap, so no stylesheet can lighten it.** A dark drawing
prints dark whatever the CSS says. So `beforeprint` switches to the print
palette and repaints before the browser takes its snapshot, and `afterprint`
puts it back; refresh() draws synchronously and beforeprint runs ahead of
pagination, so the repaint lands in time. Verified on real pixels: top-left
goes rgb(11,17,28) to rgb(255,255,255) and back.

The upshot is that the print toggle is now a preview rather than a
prerequisite. Ctrl+P gives a white sheet either way.

Also: `body.printSheet #cel` had never matched anything, because the canvas is
`cEl` and CSS ids are case-sensitive. Cosmetic, since drawEl() fills its own
background across the whole canvas, but it was meant to match and now does.

---

## Build 99 — 2026-10-28 (live): the storage line that undercuts the brands

**Diablo Grills**, 44 components, in the Value tier. Cut-outs and prices are
off their printed sheet dated 2026-08-29 — nothing on diablogrills.com
publishes either, so there was no way to do this from the web.

The reason this is worth carrying:

| 17 × 24 vertical single door | Cut-out | Price |
|---|---|---|
| Blaze `BLZ-SINGLE-2417-R-SC` | 17 × 24¼ | $463 |
| Diablo `DG-SD17V` | 17¼ × 24¼ | **$280** |

A quarter-inch apart on the opening, 40% apart on price, both 304 stainless.
Across four or five storage openings that is most of a thousand dollars a job.

Diablo fabricates its own stainless and sells factory-direct, which is where
the gap comes from — and is also why their catalogue has shapes the brands do
not: sealed dry-storage pantries, over/under units with a 4" drawer on top,
and full-height 31½" cabinets that take a whole bay.

Prices are Diablo's **public retail**, the number a homeowner is quoted at the
showroom. John's trade column stays out of the tool, per the 2026-10-13
decision.

Their sheet leaves D blank on doors and vents. Carried at 2.5" and 1" to match
Blaze, because a door is a face rather than a box and neither has ever driven
how deep a run must be.

**Deliberately not loaded:** the ten Combo Units, where the price column sits
a row low in the photograph so every price may belong to its neighbour; four
drawer and trash rows with the same problem; and two sinks printed with no
cut-out height, which the layout cannot place safely. Seventeen flagged rows
in all, shaded in the spreadsheet, pending a look at the paper.

---

## Build 98 — 2026-10-28 (live): a pellet smoker and a door on its side

**Yoder Smokers YS640S**, as a new Premium brand, for a job already sold.
Yoder publishes three built-in mounts and they are not interchangeable, so
the two that need block work are separate pieces:

| | Cutout | Island it eats |
|---|---|---|
| Center mount | 32 7/8" × 21 1/8" | 54.2" |
| Notch mount | 56 1/2" × 21 1/4" | 58.5" |

Surface mount is deliberately absent — it needs no cutout, so there is
nothing for the tool to lay out.

Two things about this cooker broke assumptions the catalog had been making
since it was written:

**A piece can now be wider than its cutout + 2".** `w` had always been
derived as cutout plus 2" of frame, which is right for a drop-in head. The
Yoder is 52.2" end to end through a 32 7/8" hole — the hopper hangs outside
the cutout entirely — so the old rule reserved 35" of island for a cooker
needing 54". An optional ninth field on a catalog row overrides `w`; the
center-mount Yoder is the only item in 127 that uses it.

**mount "full", not "top".** A top-mount piece gets a door or drawers tucked
under it automatically. Not this one: 291 lb, a grease drain plumbed out of
its belly, and 12" owed to combustibles. `isAbove()` is false for "full", so
the tool stops offering. Yoder asks the structure to carry **350 lb**, which
on a CMU bay means a bond beam or a steel angle — not block alone.

`ch` is set to 20" for both. Yoder prints the cutout length and width but not
the drop below the counter, and 20" is read off the center-mount install
reference rather than stated as a cavity depth. It is the one figure here not
taken straight off a dimension sheet. Since nothing mounts under the cooker
anyway, it only affects how tall the body draws in elevation.

**Blaze single access door, vertical** — `BLZ-SINGLE-2417-R-SC`, 17" × 24 1/4"
cutout. The same panel as the horizontal that was already here, turned 90
degrees and sold under its own SKU. The horizontal was also labelled "28\"
Single Door", which is neither its cutout (24 1/8") nor its overall width
(26 1/2"); it now reads "24 x 17\" Single Door - horizontal". Cutouts on it
are unchanged, so saved designs do not move.

"pellet", "smoker" and "yoder" now reach it from the description box, ahead
of the grill pattern — a smoker is not a grill and would have matched nothing.

---

## Build 97 — 2026-10-22 (live): design intent, not shop drawings

The plan note stops reading like a fabrication instruction. It now says the
layout is design intent and gets set in the field to suit the equipment,
which is how the jobs actually run — John: a few inches is not an error, the
run moves on the day to suit what turns up and what the site needs.

The build 94 labelling stays. Which rectangle a number describes is an
ambiguity, not a tolerance, and the title block naming COUNTER, OVERALL W/
BAR and BLOCK RUN costs nothing either way.

When the sheet is narrow the caveat is the last line standing, ahead of
restating what the title block already labels.

---

## Build 96 — 2026-10-22 (live): designs belong to the client

A design now saves against the customer in the CRM, so it is findable by
name next to their phone, email and notes, on any device, after any browser
wipe. The lead page grows a Designs section: “Design for this client” opens
the designer already knowing whose job it is, and each saved design opens
straight back into it.

The designer is a public page and the CRM needs a login, so the two are
bridged by /api/designs in the Worker, gated on a DESIGNER_KEY that is NOT
the CRM's own key. Set it once with `npx wrangler secret put DESIGNER_KEY`.
The designer asks for it the first time and keeps it per device; a 401
clears it, so a wrong key gets retyped rather than retried.

Deliberately, the designer cannot list clients. GET /api/leads stays
session-only and the Worker exposes no route to it, so a key lifted off a
public page cannot be turned into a customer list — the designer is told
who the client is, in the link, and the link is wiped from the address bar
once it has been read.

Saving under an existing name replaces that design rather than adding
another, so an afternoon of changes stays one row instead of fifteen
identically named ones.

---

## Build 95 — 2026-10-22 (live): save a design where you can find it

The history icon is now “Designs”, and it saves to the computer. Type a name
— Cathi — 53rd St Sacramento — and the file lands in Downloads as
“EagleBuilt - Cathi — 53rd St Sacramento - 2026-10-22.json”, ready to live in
the job folder with the photos and the contract. Open a design file puts it
back exactly as it was.

Until now the designer kept one autosave and a rolling twelve, none of them
named. That is enough to undo a wrong turn and useless for finding a job
months later, which is how a sold design went missing.

The file carries the same code a share link does, so one saved today reopens
in a later build, and it is plain JSON with a readable summary — pieces,
counter size, block run — so you can tell what it is without opening it.

A file that is not one of ours is refused by name, and a design already on
screen is never half-overwritten by a bad one.

---

## Build 94 — 2026-10-22 (live): say which rectangle you mean

The plan was showing three different envelopes as though they were one. The
dimension lines measure the counter edge including the overhang. The title
block said OVERALL and meant that same rectangle grown by the raised bar. On
a job with a bar the two disagree by well over a foot, sitting inches apart
on the same sheet with nothing saying which was which — and a mason setting
out footings from the wrong one pours the slab long.

The title block now names all three and carries a third row: COUNTER (what
the dimension lines measure), OVERALL W/ BAR, and BLOCK RUN — the bare
cabinet envelope, the only one of the three anybody sets block from, and
previously not on the sheet at all. OVERALL drops the qualifier when there
is no bar, because then there is nothing to disambiguate.

A note under the drawing says it in a sentence. It takes whatever room the
title block leaves, shortening and then wrapping to fit, and is dropped
entirely on a canvas too narrow for either form — a sentence running
underneath the block is worse than no sentence.

---

## Build 93 — 2026-10-22 (live): a light sheet to build from

The printer icon in the right-hand rail turns the plan and elevation white.
Dark is right for the designer on a screen next to a client; it is wrong for
a sheet somebody builds from, which gets printed, pencilled on, and read on
a phone in direct sun — where thin light text on dark is the worst
combination there is. Trades also expect black line on white: a dark sheet
reads as a render rather than a document.

Both views previously held their colours as literals at the point of use —
48 of them across the plan and elevation. They now go through a palette with
named roles (paper, line, dim, text, accent, warn, plus the per-module fills
and the elevation set), with a dark and a print variant. 3D is deliberately
untouched: it is a render, not a drawing.

The choice is remembered. Somebody working off paper wants it every time;
somebody showing clients never does.

---

## New phone number — 2026-10-14 (live)

Everything now says **(916) 359-9692**. The old (949) 564-1948 is gone from
the site, the chat widget, the Worker (chat system prompt, canned replies and
the three "chat is unavailable" errors), the CRM follow-up templates, the ad
creative sources and the johnnyrock site — 66 replacements across 27 files,
in three forms: the printed number, `tel:+19163599692`, and the JSON-LD
`+1-916-359-9692` that Google reads on / and /design/.

A 949 area code on a page selling Sacramento work argued against the headline.
The 916 is a Google Voice number John has had for years and reads local.

The line in "Site chat — 2026-09-29" below still prints the old number. That
is history and is left alone.

Still to do by hand, outside this repo: Google Business Profile, the Google
Ads call asset, and the end card of the commercial — the ad sources here are
updated, but anything already exported has to be re-rendered.

---

## Build 92 — 2026-10-14 (live): a stranger is not greeted with their price

A first visit was being met with "Welcome back. Pick up where you left off"
over a "Continue my island" card priced at five figures. The gallery decided
the island was theirs from `S.mods.length`, and the app always boots a sample,
so that was true before anyone had touched anything.

It now remembers what it put on screen at boot. The island is theirs if an
autosave was restored, or if what is on screen is no longer what was booted.
A shared `#d=` link stays a stranger's design until they change it.

---

## Build 91 — 2026-10-11 (live): Continue my island

Returning visitors now open on the gallery too, headed "Welcome back", with
their own island first as "Continue my island" (picture, size, equipment,
price); Continue closes the gallery. Shared design links and ?add= links
still open straight to the island. The resumed-design notice is skipped
while the gallery shows.

---

## Build 90 — 2026-10-11 (live): finish on a computer or iPad

On phones, "Finish on your computer or iPad" (under the drawing, when nothing
is selected) mails the visitor their design link and a picture through
/api/confirm with `kind: "continue"`, which has its own wording: pick it up
on a bigger screen, then send it for a quote. John is BCC'd as usual. It also
posts the design to the CRM with source "sent to computer". The button resets
once the island changes, so the new version can be sent.

---

## Build 89 — 2026-10-11 (live): sample islands and the phone slot strip

A first visit to the designer opens on three of John's islands (straight, L,
U) with a picture, size, equipment and price; the email is asked once a
visitor picks one, and that island opens ready to change. A shared design
link still goes straight to the email. Samples live in `EB_SAMPLES`; to
replace one, paste the part of its design link after #d= and redraw the
pictures with `bash tools/sample-shots.sh` (local site on :8080).

On phones the island is a strip of slots under the drawing (swap, move,
remove, + Add) and an equipment sheet of big cards by category and level;
the Components tab opens the same sheet. Edits re-lay the run and carry the
return legs of an L or U. Computers keep the full designer.

---

## Home-screen app — 2026-10-11 (live)

The site installs as an app on phones: an EagleBuilt icon on the home screen
that opens the live site full screen, named "EagleBuilt". `/manifest.webmanifest`
describes it; the icons are in `site/assets/app/` and are redrawn from the
emblem by `bash tools/app-icons.sh`. Every page except the Plan & Elevation
Studio privacy page carries the tags.

`assets/install.js` offers it once on phones after 12 seconds: an Install
button on Android Chrome, Share → Add to Home Screen instructions on iPhone
Safari. A dismiss holds for 30 days. It never shows on desktop, inside the
installed app, or in the designer. There is deliberately no service worker,
so the installed app always loads the live site and a deploy is never stale.

---

## Site chat — 2026-09-29

A floating chat on the homepage and `/design/`. It posts to `POST /api/chat` on
the same origin. The Worker calls xAI (`grok-4.7` — `grok-4` is no longer a
current model id) with `env.XAI_API_KEY`. The key is not in the repo, not in
`wrangler.toml`, and not in the page.

After this is merged, from `eaglebuilt-site`:

```
npx wrangler secret put XAI_API_KEY
npx wrangler deploy
```

Paste the xAI key when prompted. Worker name stays `fragrant-butterfly-5c92`.
Until the secret is set, `/api/chat` returns 503 and the widget says chat is
not turned on. `/api/confirm` is unchanged.

Other pages can opt in with `<script src="/assets/chat.js" defer></script>`.
It is not on the full-screen designers (kitchen app, fireplace, fire pit, yard)
because those canvases already own the bottom-right corner.

The bot gives the same number printed on the site: **(949) 564-1948**.

---

## 81 — 2026-09-23 · bucket corners are the BAR's corners, and a choice

Correcting 80 the same afternoon, from John: *"not all corners just outside bar
corners"*, then *"needs to be an option square or round on outside bar corners"*.

80 rounded every convex corner on the slab. Wrong: the bucket is for the corners
a guest walks past or sits at. A run against the house keeps square corners, and
an island with no bar at all has nothing to round.

- `roundLoop` takes an `allow` predicate; `slabLoops` / `slabArea` pass it
  through (with a cache tag, or the memo would hand back the wrong shape).
- `takeoff` builds `atBar`: a corner qualifies when the bar cap covers a cell
  touching it. The cook side never does. Plan, 3D and the square-foot number all
  use that one predicate, so no view can disagree with another.
- No bar ⇒ `atBar` is null ⇒ the radius does nothing and the plain raster area
  is used. Verified: a straight run with no bar reads 29.90 sq ft either way.
- The slider is now two buttons — **Square** / **Round 5.3"** — because on site
  it is one or the other, not a dial.

Checked on a U with the bar off on one leg: that leg's corners stay square while
the other two runs get the bucket.

---

## 80 — 2026-09-23 · the bucket corner

*(Superseded by 81 on the same day — read that first. The rounding described
here was correct in mechanism but applied to every corner rather than the bar's.)*

**The EagleBuilt signature radius now draws.** John forms every exposed corner
against a 5-gallon bucket — **5.3"** — so nobody catches a hip on a concrete
arris. The plan already drew and priced that; the 3D could not, which is why the
control sat hidden behind `display:none`.

The 3D now builds the slab from the same traced loops the plan uses
(`slabLoops` → `roundLoop`, convex corners only, so inside corners stay square —
which is how they get poured). Two new pieces: `pushLoopWalls` extrudes the edge
bands around a loop, and `earClip` triangulates the top. Both the counter and a
raised bar cap round; the block below stays square, because it is.

`counterR` now defaults to 5.3 and the slider is visible (0–12", tenths).

**The elevation needed nothing.** The old note said all three views had to round
before the control could ship, but a plan radius is invisible in a straight-on
elevation — the silhouette is the slab at its widest. Checked, not assumed.

**Old share codes get the radius.** State is now `v4`. Before v4 the control was
hidden, so a stored `cr:0` means "never asked", not "chose square" — those load
at 5.3. From v4 on, 0 is a real choice and is kept. Verified all four paths:
v3/cr0 → 5.3, v4/cr0 → 0, v4/cr8 → 8, and a full round trip.

Counter square footage drops a hair with the radius on (a 10' straight run goes
44.4 → 44.2 sq ft) because `slabArea` measures the traced polygon. That is the
real number — you are not pouring those corners.

One rendering note: traced tops are drawn with no texture jitter. The raster
path mottles per quad, which on a grid reads as troweled concrete, but on
ear-clipped wedges the same jitter read as cracked glass.

---

## 79 — 2026-09-23 · the bar turns the corner, and you can see where it starts

Two things John hit on a client's L and U.

**The bar was cut square across the corner.** Same root as 77, the other half of
it: `barRects()` rejected any corner fill that overlapped the island, and at cap
padding the island is 1.5" bigger, so the fill that carries the cap round the
corner was thrown out whole. 77 only guaranteed the wall got *a* cap; the knee
still stopped at the corner. Now the island test applies to the walls only —
concrete lapping the island at cap height is not a fault, the counter is already
there and the raster unions it. An L gains about 4.5 sq ft of cap at the corner,
a U about 6.6.

**A flush bar was invisible.** 78 made it one slab, which is right, but left
nothing to separate the guest side from the cook side, so it read as no bar at
all. The slab top is now laid in two tones — `topCook` and `barZone`, two
rasters that share a boundary and never overlap, so there is no coplanar seam to
fight and no sliver. Measured on the render: the guest band comes out 10% darker
than the cook side.

Things tried first, so nobody repeats them: tinting the band *lighter* (0.11,
then 0.26) washes out on light concrete and stayed invisible; a drawn joint line
came out dashed, because `pushQuad` splits biased geometry at 26" and the
painter sort compares centroids, so a big slab quad beats a small strip whatever
bias it carries. Partitioning is what works — never layer coplanar faces here.

Checked across straight, L and U with the bar off, flush and raised: no uncapped
wall, no holes in the slab.

---

## 78 — 2026-09-23 · a flush bar is one slab, not two

The slivers left open in 77. `?debugbar=1` showed the counter slab and the bar
cap meeting along a 1" staircase, and in every notch of it the cap's dark edge
band read through the counter as a dark slot. The slab raster itself had no
holes — it was two coplanar slabs drawn separately, each with its own edge.

Fix: when the bar is flush (rise under 0.25"), the cap is unioned into the
counter and drawn as one slab, which is also how it is poured — monolithic with
the counter, rebar bent out of the block. Raised bars keep a separate cap; up
there the edge is real and the shadow line under it is deliberate.

Counter square footage on a flush bar drops slightly — the old figure counted
the 1" lap twice. Display only; the quote does not move. `?debugbar=1` no longer
paints a flush cap separately, because there no longer is one.

---

## 77 — 2026-09-23 · bare block above the counter where the bar turns a corner

Found while John was designing a U for a client: on any island where the bar
turns a corner, part of the bar's block wall was built with no countertop over
it — **2.7 sq ft on a U, 1.5 sq ft on an L**, showing in 3D as bare block
standing proud of the counter at the corner. Straight runs were never affected.

Cause: `barRects()` builds the corner fill twice, once unpadded for the walls
and once padded for the cap, and tests each against the island at its own
padding. At the padded size the corner fill overlaps the grown island and gets
rejected outright, so the wall was kept and the cap over it was not.

Fix: the cap raster is now the union of the padded strips **and** the wall
footprint, so an uncapped bar wall cannot happen whatever the corner logic
decides. Verified on the U, L and straight presets, flush and raised — every
bar wall is capped.

Counter square footage on the takeoff panel rises by that corner area. It is
display only — the quote is linear-foot based and does not move.

Still open at the time: thin dark slivers along the bar seam in 3D. Fixed in 78.

---

## 2026-09-22 · desktop opens on a real island, and the trash pull was upside down

**Deployed 2026-09-22.**

**Starter island on desktop.** A fresh visit used to lay the `straight` Quick
Start run — five appliances pushed together with nothing between them. Desktop
now opens on a seven-piece island with filler panels between the appliances:
`fill8 · TREC-DRW-H · fill12 · 4LTE3 · fill12 · SSRF20-4.3 · fill8`, 10' 0.5"
wide, 0 fit warnings. It reads as something to edit rather than something to
assemble.

It is a `starter` branch in `applyShape()`, so it reuses the same `lay()` row
layout as every other preset. Hand-placing the pieces with `addModule(k, 0, 0)`
stacked them instead of running them, which produced a 2' 11" wide island.
Deliberately **not** in `SHAPES`, so it adds no Quick Start button.

**Phones are unchanged.** They still get `straight` underneath with Quick Build
opened over it a moment later. Designing on a small screen is the problem Quick
Build solves, and a pre-built island does not solve it.

The raised bar is **off** on the starter, and only on the starter. It is
standard on an EagleBuilt island and stays on everywhere else, but 6" of block
plus a 12" overhang reads as a deeper island than the visitor is actually
getting. Starter opens at 10' 0.5" x 2' 11", project $13,291.

Autosave means the starter only ever shows on a genuinely first visit.

**Fix — the trash pull was drawn upside down.** In the elevation it sat at
`ibt - (ibt - it) * .18`: 18% up from the *bottom* of the face, which put the
handle down by the toe kick. A trash pull-out is one tall drawer front and you
grab it near the top, like every other drawer in the run — those sit at .55 of
their own face. Now measured from the top.

---

## 76 — 2026-09-22 · the 3D stopped looking like a schematic

A materials-and-shapes pass over the software renderer. No engine change: still
the same `FACES` painter pipeline, still no libraries.

**Materials.** Stainless was one colour and one shading response, which is why
door fronts read as white plastic. There are now four materials — brushed
(hoods, flanges), satin (door and drawer fronts), polished (handle tubes) and
matte — and the satin response deliberately throws almost no specular highlight.
Fronts dropped from `#E4EAF1` to `#C2CCD8`.

**Door fronts are built, not stacked.** A full-size plate with a grey rectangle
laid on top of it is two overlapping coplanar quads, and those can always trade
places in a painter sort — which is what tore the recesses and the fridge glass
into fragments. `pushBox` can now skip the face pointing a given way, so a front
is composed of a rim, four bevel bands and a centre that tile it exactly and
never overlap.

**The grill lid** is a superellipse rather than a half-cylinder, with a rolled
lip and a dark reveal underneath so it separates from the counter.

**The slab edge** carries a lit top arris and a shadow under the drip even when
the stamped edge is switched off.

**Lighting and ground.** Contact shadow is two passes for a soft edge, the grid
fades towards the edge of the pad in four alpha bands, and `lineJoin` is round —
tube end caps are fans with a repeated point, and mitre joins turned those into
spikes.

**`texAmt` was dead code** since it was written: computed per finish in
`buildScene` and never passed anywhere. It now drives the veneer grain, so
stucco is not as coarse as stacked stone.

**Cost:** about +20% frame time (~28 → ~34 ms for a 12.8 lf island at phone
size, warmed, median of three runs of 25). Most of it is the finer subdivision
of cabinet fronts, `lim` 26 → 12, scoped to LAYER 1 — that is what stops the
masonry behind a bay painting across its doors.

**Still open:** at steep overhead angles, individual veneer stones can still win
the sort against a cabinet front. Pre-existing and unchanged by this pass — it
is the painter's algorithm reaching its limit, and the fix is a depth buffer or
drawing courses as texture rather than as proud geometry.

---

## 2026-09-21 · fire pit, fireplace and backyard tools can send a design

**Deployed 2026-09-21.** Live on all three.

Those three tools priced a design and then had nowhere to put it. There was no
send path at all — no quote button, no lead form — so a visitor who built
something had to copy the spec to the clipboard and email it themselves. Only
the kitchen designer could actually deliver a lead.

Each now has a **Get my firm quote** button under the estimate. One tap: the
email and ZIP were taken at the gate, so nothing is retyped, which on a phone
is the difference between a lead and a bounce. It sends to Web3Forms (the
mailbox that already receives every other lead) and to the CRM through the
Worker, tagged `firepit_quote`, `fireplace_quote` or `yard_quote`.

The spec text each tool already built for "Copy spec" was living inside the
clipboard handler, so it was extracted into `specText()` and is now used for
both — the emailed lead carries the same itemized spec the customer can copy.

**Guarded against empty sends.** The backyard planner opens with no design and
a dash for a total; tapping send there would have produced a lead with nothing
in it. All three now refuse when the total has no digits in it.

Both posts are fire-and-forget and the button always reports success — a
budget proposal is not a transaction, and a failed POST must never read as a
broken tool. Web3Forms remains the copy that matters and is independent of the
CRM.

---

## 2026-09-21 · CRM merged in, email gate feeds it (site only — designer build unchanged)

**Deployed 2026-09-21, and live end to end.** The CRM runs at
`https://crm.eaglebuilt.ai` (Vercel, project `eaglebuilt-crm`) against Neon
Postgres. The Worker secrets are set, and a POST to `eaglebuilt.ai/api/leads`
with no key — what the browser actually sends — returns `{"ok":true}` and the
lead lands in the CRM. Designer signups now reach it automatically.

The CRM app (Next.js + Prisma, supplied as `eaglebuilt-crm.tar.gz`) now lives at
`crm/`. It is **not** part of the deployed Worker: `wrangler.toml` ships only
`./site`, and a Next.js server cannot run on a Worker at all. It goes to Vercel
on `crm.eaglebuilt.ai`, with Neon Postgres — see `crm/DEPLOY.md`.

Two changes on the site side:

- `src/worker.js` gained `/api/leads`, a proxy into the CRM's ingest endpoint.
  It exists because the email gate runs in the browser, so an API key placed
  there would be readable by every visitor. The key sits in the Worker as a
  secret instead and the gate posts same-origin — no key in page source, no
  CORS. Inert and harmless until `CRM_INGEST_URL` and `CRM_LEADS_API_KEY` are
  set; until then it answers `not configured` and makes no outbound call.
- All four designer gates (`app`, `firepit`, `fireplace`, `yard`) now POST to
  `/api/leads` as well as Web3Forms. **Web3Forms is untouched** — it remains the
  path that actually delivers leads to `info@`. The CRM post is additive, fire
  and forget, and a CRM outage cannot stop anyone opening the tool.
- The `/design/` landing gate posts too (`source: "design-landing"`), and the
  kitchen designer additionally reports a Quick Build save (`quick_build`) and
  a finished quote (`designer_quote`, carrying estimate, timeline, notes and
  spec). The fire pit, fireplace and backyard tools send the gate signup only.
  Those extra paths came from a parallel Grok bot session; the ZIP they sent
  was a placeholder `"00000"` where the visitor gave none, which would have put
  fabricated ZIPs in the field used for local pricing. Now passed through as
  given, empty when empty.

Four changes inside the CRM itself. Ingest required a ZIP, but the gate labels
ZIP optional, so every visitor who skipped it would have 400'd and been lost —
`zip` is now optional there and stores as `""`. The datasource moved from SQLite
to Postgres, because Vercel's filesystem is ephemeral and a SQLite file there is
wiped on every redeploy. And lead search is now explicitly case-insensitive:
Postgres `LIKE` is case-sensitive where SQLite's was not, so searching `sarah`
would otherwise have stopped matching `Sarah Chen`. And the CRM now refuses
to be indexed — `src/app/robots.ts` disallows every crawler and the root
layout sets `noindex`. It is a private back office on a public subdomain, and
TLS certificates for it are published to certificate transparency logs, so
"nothing links to it" was never going to keep it out of Google.

## 2026-09-19 · one form to start designing (site only — designer build unchanged)

**Deployed 2026-09-21**, together with the CRM wiring above.

`/design/` was asking for a ZIP, then the designer asked again for email + ZIP:
two forms back to back. Social traffic was producing 5–10 "ZIP lead" emails a day
and no finished designs. New `CONFIG.gate: "email"` on `site/design/index.html`
asks **ZIP + email once**, writes the designer's own `eb.designer.lead` key so the
designer opens straight in, and fires `designer_open` for GA4. The email that
arrives is now **"Kitchen designer opened — email (ZIP)"**, tagged
`opened the designer` — the same as the designer's own gate sends, so every
start carries a contact. The old "New design started — ZIP lead" email stops.
Hidden fields (name, phone, a default "1–3 months" timeline) are no longer sent.
FAQ schema answer updated to mention the email. People who go straight to
`/design/app/` (or the fire pit, fireplace, backyard tools) still see the
designer's own gate, which is unchanged.

**Email sanity check** — new `site/assets/emailcheck.js`, loaded by `/design/` and
all four tool gates. A likely typo (`gmial.com`, `yahoo.con`, any `*.con`) gets
"Did you mean …?" with a one-tap fix; a placeholder (`test@test.com`, `asdf@`,
`aaa@`, mailinator and other throwaway inboxes) gets one "use one you check"
message. Either way, pressing the button again with the same address goes
through — it never locks anyone out. Each page calls it only if the file
loaded, so the gates still work without it.

**Designer build 74 — EagleOne no longer talks on his own.** The voice greeting
used to play on the first tap anywhere in the designer; unrequested sound on a
phone from a social post reads as "close this page". EagleOne now speaks only
when the speaker button is pressed. The panel, its chips and the mic are unchanged.

**Designer build 75 — Quick Build.** John on his Android: "really hard to design
on phone", and most visitors start on one. Four tap screens, EagleOne asking:
shape (straight / L / U), length, what goes in it (grill always; side burner,
fridge, sink, pizza oven, griddle, trash pull-out, raised bar), and equipment
level (Value = Blaze, Premium = Fire Magic, Luxury = Lynx; sink and pizza oven
are Blaze in every kit, the Luxury fridge is Hestan because it is the only luxury
unit under the 34.5" underside). It then lays the island out and shows it in 3D
with a result bar docked underneath: total, equipment/build split, **Get my firm
quote** (opens the normal lead form with their gate email and ZIP pre-filled),
**Email it to me**, Change answers, Edit it myself.
- Layout rule: cooking units are separated by a drawer stack or the open counter
  run, so every one has 12" of landing (`fieldNotes()` passes). Prep (fridge,
  trash, sink) goes on the other side of the run, or on the L/U legs.
- Checked across all 6,912 combinations of shape × level × options × length: no
  fit warnings, no missing landing, no overlapping pieces, legs touch the run.
  When the picks do not fit the chosen length it builds longer and says so.
- Opens by itself on a phone (≤820px) with a fresh design. Not when they have an
  autosaved design, a `#d=` link or a `?add=` model link. Everywhere else it is
  the **Build it for me** chip on EagleOne. EagleOne folds to his tab on phones
  while it runs so the card does not cover the island.
- **Email it to me** sends a Web3Forms lead to `info@` — subject
  `Quick Build saved — email — $total — ZIP`, tagged `saved a quick build`, with
  the design link and full schedule — and mails the customer their copy with a
  picture through `/api/confirm` (which also BCCs `info@`, so expect two).
- The quote form now pre-fills email and ZIP from the gate everywhere, not just
  after Quick Build.

**Fix — L and U presets had floating legs.** `applyShape()` started the return
legs a full island depth below the main run's centre line instead of at its back
edge, leaving a 16" gap at every corner (visible in 2D and 3D). Legs now start at
`S.depth/2`, flush with the run's outer end. Affects the Quick Start L-Shape and
U-Shape buttons as well as Quick Build.

## 73 — 2026-09-15 · free consultation, local SEO, conversion tracking

**Free design consultation** at `/consultation/`, for people who would rather not
design it themselves (John: call back to qualify, then a site visit, a design
from the conversation, or designing it together). Name, phone and ZIP required;
then interest, best time to call, timeline and a budget band to qualify on the
call. Posts to Web3Forms tagged `consultation request`. Linked from the homepage
hero beside Start designing, `/design/`, the menu and footer on every page, and
the email gate on all four tools. Real submission confirmed delivered.

**Local SEO**, from a local-SEO audit:
- Schema claimed `areaServed: State of California`; now the seven towns served.
- Two pages declared the same `#business` and disagreed — one had no telephone.
- Name, address, hours and `sameAs` now match the Google listing: **EagleBuilt AI**
  (space — the listing slug `EagleBuilt+AI` settled it), **Granite Bay, CA 95746**,
  open 24 hours, linked by CID. City and ZIP only; no street or coordinates.
- The phone existed only inside the schema. NAP now in the footer of every page.
- Headline and title name Sacramento as the market; the address says Granite Bay.
- Map embed on `/contact/`.

**Conversion tracking** in `assets/track.js`, live with GA4 `G-1P2Q3CD8TZ`.
Counts `consultation`, `design_lead`, `designer_open` and `phone_click`, each
only after a confirmed success. Google Ads IDs still to add.

Two bugs of mine found in verification, both worth remembering:
- A replacement **string** eats `$$`, so inserting the opening hours turned
  `priceRange` from `$$-$$$` into `$-$$`. Use a replacement function.
- **A CSP wildcard matches subdomains, never the bare host.** `*.analytics.google.com`
  does not admit `analytics.google.com` — where GA4 sends page views — so the
  tag ran, looked installed, and had its main hit blocked. Found only by reading
  the browser console after deploy.

## 72 — 2026-09-07 · the raised bar had no knee room

John, from the 3D view: *"raised bar shows no over hang should be 12 inches?"*

The bar cap was padded by the counter overhang, 1.5" all round, so there was
nowhere to put your legs. It is now **1" splash + 6" block + 12" overhang =
19" of cap**, padded per side rather than uniformly.

That changed what `bar.depth` means. The tool modelled the bar as a single flush
overhang poured monolithic with no block under it, so `depth` was the whole
cantilever; it is now the block, with `oh` the cantilever. The label, the spec
sheet and the build guidance all had to move with it, or they print the block
where the overhang belongs.

Two things fell out of it:

- **The share-code decoder rebuilt `S.bar` from scratch** and kept only the keys
  in the code, so the knee overhang was silently dropped on every restored or
  shared design — right on a fresh island, gone the moment anyone reopened a
  saved one.
- **A bar design costs more than it did**, correctly. The cap went 15" to 19"
  and a test design went 42.7 to 46.1 sq ft. That overhang is real poured slab
  and should always have been in the number.

Also in 72: corner radii on the countertop are built, tested and priced, but the
control is **hidden**. The plan view rounds and measures the slab properly —
traced into a polygon so a rasterised arc is never measured as a staircase,
which runs 27% long — while elevation and 3D still draw square corners. Showing
a control while two of three views disagree just looks broken.

## 71 — 2026-09-06 · seven brands you could not reach, and a covered title block

Both found by John using it.

- **Seven of the eleven brands were unreachable.** The brand bar was
  `overflow-x:auto` with the scrollbar deliberately hidden — 799px of tabs in a
  269px column, four visible, and nothing on screen saying the rest existed. A
  vertical mouse wheel does not scroll a horizontal bar, so on a desktop with a
  plain mouse Alfresco, DCS, Fire Magic, Hestan, Lynx, Twin Eagles and Summerset
  simply did not exist. The bar now wraps: eleven tabs, four rows, all visible.
  Choosing the brand is step one of the tool.
- **The bottom-right chips lay across the title block.** The plan draws it at
  `CH-108` to `CH-16`; the chips sat at `bottom:10px` and covered the last 22px
  — exactly the scale and date row. They now lift 118px clear whenever the block
  is drawn, and drop back in 3D and elevation where there is none.
- The build stamp said `2026-08-29 · 69` while the changelog claimed 71 was
  live. Mine, and now corrected.

## 71 — 2026-09-06 · backyard planner listed, and a real nav menu

**The planner is public.** Its own section on `/design/`, a footer link on all
ten pages, and an entry in `llms.txt`. A demo video sits behind a "Watch demo"
button on the planner itself — youtube-nocookie, and the iframe has no src until
someone clicks, so the page never contacts Google for a visitor who does not
watch.

The tool page itself **stays noindex**, matching `/design/app/`. A full-screen
canvas app is thin content that would rank badly; `/design/` is the indexable
page that carries the words. For the same reason it is not in the sitemap — a
sitemap listing a noindex page is a contradiction, and that was flagged in a
previous SEO audit.

**A Menu dropdown in the header**, on every page. Built on `<details>` so it
works on touch with no JavaScript. Groups the two design tools, the reference
pages and the company pages.

This also fixed something that had been broken since launch: the header links
carry `hideSm`, which hides them under 760px, so **a phone had no navigation at
all** beyond the CTA. Now it has all of it.

Fixed on the way: at 375px the wordmark, the Menu button and the CTA did not fit
on one line and the Menu button sat on top of the "AI". Under 560px the wordmark
drops and the emblem carries the brand.

---

## preview — 2026-09-06 · fix: a curve could be poured outside the yard

From John using it. Two clamps were missing on the edge bows, both mine:

- **Outward, nothing held the pour inside the yard.** A bottom edge bowed 150"
  put the outline 130" past the property line — nearly eleven feet of concrete
  outside the lot, priced as if it were fine. Bows now stop exactly at the
  boundary, and moving a bowed patio respects its overhang too, which the move
  clamp had also ignored.
- **Inward, each edge was clamped on its own**, so both sides could bow in until
  the patio was a 12" neck. An edge now has to leave room for whatever its
  opposite has already taken, with a 24" floor.

---

## preview — 2026-09-06 · true radii in the backyard planner

The second curve case, and the one that gets staked. A patio now carries
`r = [TL, TR, BR, BL]` alongside the edge bows. Green squares at the corners
pull a real radius; the **centre point is drawn with a cross, and the corner is
labelled `R 4' · 6'3" arc`** — so a crew can pull a tape to the centre and mark
it, which is the whole point of a radius as against a bow.

Radii and bows compose: an edge with a radius at each end runs between the
tangent points and can still bow in the middle.

Checked against exact geometry — a 36" corner takes `r²(1 - π/4)` off the area
and swaps `2r` of straight for `πr/2` of arc. Four of them on a 20 x 12 gives
232.158 sq ft against 232.274 true, and the arc length is exact. Straightening
everything returns exactly 240.000.

Fixed during the build: the radius clamp did not converge. It subtracted half
the overshoot per edge and walked around the four edges, so one absurd radius
came out at 381" on a 144" side instead of capping at 72". Now each radius is
capped at half the short side first, then any pair sharing an edge is scaled
proportionally.

---

## preview — 2026-09-06 · curved patio edges in the backyard planner

First half of the curve work. A patio now carries `cv = [top, right, bottom,
left]` — how far each edge bows out in inches. Four dots appear on the selected
patio; pull one and the edge curves, double-click it to straighten. John marks
these on the ground with upside-down paint and adjusts by eye, so they are
dragged, never typed.

**Area and perimeter come from the same flattened outline the canvas draws**, so
a curve cannot price differently from how it looks. Checked against the exact
parabolic answer: a 24" bow on a 20 ft edge computes 266.58 sq ft against 266.67
true — 0.03% from the 18-step flattening. An untouched patio flattens to exactly
w x d, so nothing that was straight moved by a cent.

Bulges snap to 3" and are stopped from folding the shape through itself.

**Still to do on curves:** the true radius case — centre point, R value and
sweep, annotated so it can be staked — and carrying all of this to the kitchen
countertop and raised bar. This half covers the serpentine, freeform edge, which
is what most of the hardscape drawings actually are.

---

## 70 — 2026-09-04 · every tool now asks for an email to open

John: *"I think we need to capture a email to start design."* An overlay on the
kitchen designer takes **email (required) and ZIP (optional)**, then opens the
tool. Stored under `eb.designer.lead` so a returning visitor is never asked
again, and POSTed to the same Web3Forms key the quote form already uses, tagged
`lead_stage: "opened the designer"` so it is distinguishable from a finished
design lead.

Deliberately no verification code: an emailed code means leaving the page and
coming back, which on a phone in a backyard is where people quit. Easy to add if
the address quality turns out to be poor.

The visitor is let in whatever the network does — the POST is fire-and-forget and
a blocked-storage browser still gets through, it just gets asked again next time.
A failed lead POST must never read as a broken tool.

**Copy across the site had to move with it.** "Free, no sign-up" was printed on
the homepage, `/cost/`, `/projects/`, `/design/` (three places), the
CMU-vs-steel-stud guide and `llms.txt`, and `/contact/` called the tool
"unrestricted". All nine now say the tool is free and that an email opens it —
**free and no-sign-up are different claims**, and only the second one stopped
being true.

**All four tools carry it** — kitchen, fire pit, fireplace and backyard planner
(John: *"ok same for all"*). One shared storage key across the site, so a
visitor is asked once and every tool opens after that. The lead names which tool
they opened, so a fireplace enquiry is distinguishable from a kitchen one at a
glance.

---

## preview — 2026-09-04 · fix: "No chimney" was making the chimney wider

John, from using it: *"when I tap no chimney it makes the chimney wider?"*
Exactly right, and it was my bug.

Removing the chase left the overall height alone, so the region that had been a
48" chase simply became 60" of full-width body, and the cap grew from 54" to 66"
to sit on it. Same height, wider top — the opposite of what the button says.

**No chimney now makes the fireplace shorter.** The overall height drops onto
what the body was, so a 5' x 8' with a chase becomes a 5' x 5'10" flat-capped
box — the massing in the real builds.

Both the height and the mantel are remembered while the chimney is off, so
putting it back is exact. Without that, toggling twice left the fireplace 6"
taller and $500 dearer each round trip, and quietly walked the mantel down 3"
every time, because the shorter body clamps it and the clamp used to stick.

---

## preview — 2026-09-04 · fireplace: optional chimney, size-scaled base

- **The chimney is optional.** A vent-free box has nothing to vent, so the chase
  is there for the look or to carry a TV. Without one the body runs full height
  and is capped flat across its full width — the massing in John's white-painted
  and reclaimed-brick builds. Overall height now goes down to 5 ft, since a
  chimney-less fireplace is a much shorter object.
- **The base scales with size.** John: *"use a percentage of growth to fireplace,
  20% bigger the price goes up 20%."* $8,000 buys a **5' x 8' starting size**;
  the base is that times (size / 80 sq ft), floored at $8,000 because a starting
  size does not go cheaper. Size is the three-sided envelope,
  `(width + 2 x depth) x height`. The tool had been quoting a flat $8,000 for a
  12-footer.

The resulting curve puts **5' x 8' at $8,000 and 7' x 10' at $12,000** — exactly
John's stated range, from a rule that was never fitted to it.

Fixed on the way: the first cut measured the real stepped face including the
narrower chase, so the starting size came out as 95% of itself and an extra foot
of width read as 2% growth. Size is now the plain envelope, which is also what
"20% bigger" means to anyone reading it.

`PRICING.md` also corrects a superseded inference of mine: the $8k-$12k range
was explained there as 27 lf of seat wall. It is size, with seat wall added on
top — which is why a loaded fireplace exceeds $12,000 quite legitimately.

---

## preview — 2026-09-04 · fireplace: shoulder at the mantel, real stone pricing

Both from John looking at the first build.

- **The shoulder is no longer its own number.** The mass steps back to the chase
  AT the mantel, which is how he builds it — the mantel caps the body and the
  chimney carries on above it, narrower. The slider is gone while a mantel is on.
  (`mantelY` now clamps against the overall height rather than the shoulder, or
  the two would define each other in a circle.)
- **Stone is priced, not deferred.** $35/sq ft manufactured (Eldorado type),
  $50/sq ft natural or cut veneer. **Three sides — front and both returns. The
  back is stucco**, so it never counts, and neither does the firebox opening.

John's sanity check on the area: *"6 ft wide, 2 ft deep, around 70 sq ft."* The
tool computes 70 sq ft for exactly that at 8'6" tall. His estimate and the
geometry agree, which is the second time his numbers from memory have matched
the model — see the 17.5 lf island at 2.1%.

Stone therefore sits above the $8,000-$12,000 range, which describes stucco.

---

## preview — 2026-09-03 · fireplace designer (new)

Fourth tool, at `/design/fireplace/`. Unlisted like the other two previews.

Elevation, plan and 3D. **Elevation is the default**, because a fireplace is a
stack of heights off grade and that is the one drawing it gets built from. The
3D is **isometric rather than an orbit camera** — nothing to get lost in,
parallel edges stay parallel so it still reads as a drawing, and boxes sort by
depth with no camera plane for corners to flip past.

Controls: firebox opening, body and chase, hearth height and projection, mantel,
stucco or stone, seat wall left and right, extended hearth, back wall, wood
storage, outlets, TV.

Priced on John's confirmed numbers — $8,000 base (firebox, chase, stucco,
hearth), $150/lf for seat wall, extended hearth and back wall, $1,000 wood box,
$135 an outlet. **Stone reads "quote add"**, not a number, because the rate is
not set. The log set and the TV always print as by owner even at $0: silence
about who buys what is where the argument starts.

Fixed during the build, all three found by looking at it rather than reading it:
the opening dimension landed on the mantel band; the plan's hearth label was
dark text on a dark chip; the firebox was painted after the whole sorted set, so
it sat on top of the hearth in front of it. Left-hand dimensions also clipped
off-canvas once seat walls widened the span.

---

## preview — 2026-09-03 · fire pit: plan, elevation, budget caveat, burner

- **Plan and elevation views**, joining 3D in the switcher top-right — the same
  three the kitchen designer has had. The orbit view reads as a picture but
  badly as an instruction: a low box seen at an angle hides the inside opening,
  which is the dimension the block actually gets laid to. Plan gives outside,
  opening and over-cap; elevation gives course heights, cap thickness and
  finished height off grade. Both carry the finish colours and a note block, so
  the drawing and the render can never disagree.
- Fixed on the way: the dimension chip was written at the tail of the 3D path,
  so the two new views left it showing the previous shape.

Fire pit designer only — still unlisted, and the kitchen designer is untouched
at build 69.

- **The estimate now says it is a budget proposal**, on screen under the total
  and in the copied spec. The spec matters more: that text gets pasted into
  emails and travels without you. It was printing a total with no qualifier at
  all, which invites being read as a firm quote.
- **Burner, pan and igniter is now a stated line**, defaulting to *by owner* —
  the homeowner picks and buys it, EagleBuilt sets and connects it, no discount
  for supplying your own. "EagleBuilt supplies" reads *quote add* rather than a
  guessed number, since size and brand move it too much. The line prints even
  when it costs nothing, because silence about who buys the burner is where the
  argument starts.

Both came out of the first job designed in the tool and built: a 17.5 lf island
at $10,000 plus a $4,000 fire pit, where the customer bought the valve, pan,
burner and igniter. The tool had priced that island within 2.1%.

---

## 66 — 2026-08-25 · automatic confirmation email

- **The customer now gets a real email** when they send a design — from
  `info@eaglebuilt.ai`, with their design link, the estimate, licence and phone.
  Sent via **Resend**, which required verifying `eaglebuilt.ai` (DKIM + a `send.`
  subdomain for SPF, so the existing Cloudflare root SPF was left alone).
- Added `src/worker.js` with a single `/api/confirm` endpoint. The site was
  previously assets-only. **Static files are still served before the script
  runs**, so a fault in the worker cannot take the website down.
- Deliberately narrow: only ever mails the address the form collected, only ever
  the fixed template, and the design link must be an `eaglebuilt.ai` URL.
- The browser call is **fire-and-forget** — the lead reaches Web3Forms first and
  a failed confirmation can never surface as a failed lead.
- Resend API key lives in Cloudflare's secret store, not in source.

## 65 — 2026-08-24 · the customer keeps their design

- **Success screen now gives the customer their design link**, with *Copy link*
  and *Email it to me* buttons. Previously they submitted and left with nothing.
  Web3Forms' auto-responder is a Pro feature; this covers most of it for free.

## 64 — 2026-08-23 · readable lead emails

- **Lead subject lines** now read `New design — {name} — {estimate} — {zip}`,
  prefixed `[PARTNER]` when the job is under the island minimum. Leads can be
  triaged from the inbox list without opening anything.
- **Fixed truncation** in the emailed spec — the construction line was cut at 44
  characters, so `stucco finish` arrived as `stucc`. Column widened to match the
  64-character rule and the label shortened.

## 57–63 — 2026-08-23 · steel stud

- **Second frame: steel stud**, $3,300 setup + $200/lf. Same fixed setup as CMU
  (standing the wall is what's cheaper, not the mobilisation), so the saving
  lands in the per-foot rate. CMU remains the default.
- **Structure selector** added to the panel. `S.frame` had been stored and
  serialised since before this session but had no UI at all — it was scaffolding
  with a single CMU entry.
- **Live weight readout** under the selector, with a warning above 50 psf. CMU
  with a poured top is ~156 psf against a residential deck's ~50. Steel stud with
  a 3" poured top is still 55 — over — so the deck case needs a 2" pour (43) or
  3cm stone (34).
- **2" color concrete** countertop added for exactly that case.
- Quote line, spec and share code all follow the frame.

## 53–56 — 2026-08-23 · slab thickness follows the countertop

- **Fixed a live bug.** Slab thickness was hard-coded at 3" in eleven places, so
  choosing granite changed the colour and nothing else. Head-room is finished
  height minus slab, so the underside always read 34.5" — and the Alfresco
  kegerator, needing a 35" opening, was rejected on designs where it fits.
- Thickness is now a property of the countertop. Finished height is what's held,
  so a thinner top means a taller wall and a **larger** opening: 3cm stone puts
  the underside at 36¼".
- Spec prints **"Build wall to: X underside"** — the number the mason works to.
- Porcelain tile confirmed at 1.5" (tile over cement board, not over a poured top).

## 50–52 — 2026-08-23 · island pricing rebuilt

- **Fixed cost plus per-foot, replacing a flat rate.** $3,300 + $275/lf, with a
  **$6,000 minimum**. Reason: the trip, layout, shoring, pour setup and cleanup
  are the same work at 8 feet as at 12, so a flat $/lf underpriced every small
  job. Gives $688/lf at 8 ft, $550/lf at 12 ft — big-island pricing unchanged.
- Deliberately **not** a tier: a tier would have made a 12-footer cheaper than a
  10-footer.
- **Large equipment mount now starts at 12 lf** (was an unverified assumption of 10).
- **Partner handoff flag** in leads under the minimum.
- `/cost/` page and its FAQ structured data updated to match — it had advertised
  a flat $550/lf in five places.

## 47–49 — 2026-08-23 · info@eaglebuilt.ai

- Address switched across the designer, contact and partners pages.
- Corrected a misleading comment claiming `leadEmail` controlled delivery. It
  doesn't — Web3Forms decides that, keyed to the access key.
- Phone added: (916) 751-1429, in the contact card and homepage structured data.

## 40–46 — 2026-08-23 · customer-supplied equipment

- **"Supplied by: Us / Them"** on any piece. Owner-furnished gear leaves the
  equipment quote but keeps all build labor — framing, gas, mounting — and stays
  in the drawings and bay schedule.
- **Customer Supplied** catalog group with editable W × H × D for gear not in the
  catalog. Typed cutouts reach the plan, elevation, 3D and fit warnings.
- **Equipment list paste/upload** — matches model numbers, brand + size and bare
  descriptions; anything unrecognised becomes a labelled placeholder.
- **On-site note**: their equipment on site before the build starts, or its full
  cutout confirmed, with a count of items still missing dimensions.
- Fixed `parseLen` reading `42 1/2"` as **2 inches** — since cutout fields display
  as `30 5/8"`, clicking through one would silently rewrite it.

## 37–39 — 2026-08-20 · wok and tabletop oven

- **Wok burners** — five wok-capable power burners renamed and recategorised so
  they're findable.
- **Tabletop pizza oven and countertop wok** on a new `counter` mount: sits on the
  slab, no cutout, full head-room beneath, drawn dashed in elevation because
  there's nothing to frame.

## 2026-09-26 — build 86-88 · phone layout

- **A phone held sideways was being treated as a desktop.** Layout keyed off
  `max-width:820px` only, but an iPhone in landscape is 844-932px wide (an iPad
  1024), so both side panels stayed open and EagleOne drew as a full card on top
  of the island. Phone is now `(max-width:820px), (max-height:520px)` in the CSS
  and a single `isPhone()` helper in JS, so the two cannot drift.
- Rotating now re-applies the layout, on the breakpoint crossing only — not on
  every resize, which on iOS fires whenever the URL bar collapses.
- EagleOne folds to its tab synchronously instead of inside `requestAnimationFrame`;
  a backgrounded tab never runs rAF, so the card could paint over the island.
- The resumed-design notice sat 26px off the bottom, on top of the mobile tab bar.
- The empty-state card told phone users to "drag a component from the left".
  There is no left panel on a phone; it now points at the Components tab.

## 2026-10-03 — GrandRanker audit items

Audited all 17 pages (the tool saw 10). All 11 indexable pages now have a title
under 60 rendered chars, a description under 160, and valid JSON-LD.

- **Titles**: 9 were over 60, not 3. Trimmed keeping the keyword and locality at
  the front and the brand suffix consistent. Two of the nine were only over in
  the source - `&amp;` is five characters that render as one - so the tool's
  character count overstates any title containing an entity.
- **Descriptions**: 7 were over 160, not 1. Trimmed filler only; every price,
  count and claim kept.
- **JSON-LD**: 8 pages had none, but 6 of those are `noindex` - all four
  designer tools, `/start/` and the plan-studio privacy page - so structured
  data there would never be read. Added BreadcrumbList + WebPage to `/partners/`
  and BreadcrumbList + ImageGallery to `/projects/`, the only two indexable
  pages that were missing it.
- **Images**: the only images without `loading` were the header and footer logo.
  The header logo is above the fold and a likely LCP element, so it stays eager
  on purpose; lazy-loading it would slow first paint. The footer copy is now
  lazy on all 11 pages, and the designer's `logo.png` got the `alt` and
  dimensions it was missing. All 38 project photos already had lazy loading,
  dimensions and descriptive alt text.

Not done: the 40 project photos are all JPEG. WebP would cut transfer
meaningfully but needs encoding plus a `<picture>` fallback per image - a real
task, not a one-line fix.

## 2026-10-03 — WebP for the project gallery

33 of the 36 project photos now ship as WebP behind a `<picture>` element with
the original JPEG as the fallback, so older clients and social scrapers are
unaffected. Verified live: the browser picked WebP for all 33, every one
decoded, and the page pulled zero JPEG bytes.

- 4.26 MB of JPEG down to 3.56 MB served, a 16.4% cut.
- Three photos encoded LARGER as WebP (brick-fireplace, patio-bar-bbq,
  pizza-oven-kitchen) and are deliberately left as JPEG. Shipping those would
  have made the page slower while looking like a win.
- `og:image` and `twitter:image` stay JPEG on purpose; not every social scraper
  handles WebP.
- Declared width/height was checked against every file. All 36 match, so no
  layout shift.

Encoding was done with sharp installed outside the repo, so the site still has
no build step and no dependencies.

## 2026-10-03 — 22 projects added to the gallery

The gallery goes from 36 to 58. Sources were PNG screenshots of cleaned-up job
photos; each is re-encoded to JPEG for the fallback and WebP for the primary,
matching the rest of the page. 4.05 MB of JPEG serves as 3.36 MB of WebP.

New work spans Granite Bay, Roseville, Fair Oaks, Rescue, Los Lagos and
Eagle's Nest. Categories now: 35 kitchens, 13 fire, 6 pizza, 4 concrete/stone.

Three of the 25 source files were deliberately left out:

- `fair oaks.png` - a 773px duplicate of `fair oaks` at 1655px. Kept the larger.
- `stanford ranch 99.png` - the browser right-click menu ("Open image in new
  tab", "Copy image") is baked into the pixels. Needs re-saving from the source.
- `scetch .png` - a dimensioned fireplace elevation, not a project photo. It is
  good material for the fireplace designer or a guide, but it is not a build.

Verified live: 58 articles, the counter reads 58, every image resolves, none
broken, all 55 picture elements served WebP and the page pulled zero JPEG bytes.

## 2026-10-03 — parts reference on the fireplace designer

The dimensioned fireplace elevation (10'4" x 8'0", 36" firebox, 18" hearth,
concrete mantle, pizza oven insert, log storage) now sits at the top of the
designer panel under "What the parts are called". It names the same parts the
controls below set, which is the fastest way to orient someone who has never
specified a fireplace.

- A `<details>`, collapsed by default, so it never pushes the controls down.
- WebP with a JPEG fallback, 1363 KB of PNG down to 208 KB.
- The image links to the full-size JPEG for a closer read.

The drawing came out of the project photo batch but is not a build, so it does
not belong in the projects gallery. This is where it earns its place.

## 2026-10-03 — Stanford Ranch photo recovered

`stanford ranch 99.png` had a browser right-click menu baked into the pixels,
so it was held back from the earlier batch. The menu was located by scanning
for a large block of flat near-white pixels - found at x 610..811, y 282..436 -
and the image cropped to everything left of it, 610x658. That costs the grill
and the right-hand tree, but keeps the fireplace, rock waterfall, pool, dining
set and stamped concrete, and reads better for it since the menu had been
covering the grill anyway.

Verified: the longest solid near-white run in the cropped file is 17px, against
a 120px threshold for a UI panel. Gallery now 59 projects.

## 2026-10-06 — duplicate projects removed

Three jobs were appearing twice, once as an old original and once as the
cleaned-up version added on 3 Oct. Found by perceptual hashing with contrast
normalised first, which matters: the AI colour grading shifted tone enough that
a plain dHash scored one real duplicate at distance 18, inside the noise. After
normalising there is a clean gap - three pairs at 71-83% similar, then nothing
above 61%, which is just the baseline resemblance between any two outdoor
kitchen photos. All three were confirmed by eye before deleting.

Removed, in each case the weaker original:

- `outdoor-kitchen-hero` - faded scan of a print with a blue cast. Kept
  `ridge-bar-stone-pergola`.
- `stone-bar-roseville` - phone snap on wet concrete. Kept
  `l-island-charcoal-counter`.
- `patio-bar-bbq` - dim phone photo. Kept `bamboo-kitchen-stamped-concrete`.

`outdoor-kitchen-hero` was also the og:image and twitter:image for the page, so
both tags were repointed to `ridge-bar-stone-pergola` in the same change. Had
that been missed, every share of /projects/ would have shown a broken preview.

Gallery is now 56 projects with no job shown twice.

## 2026-10-06 — conversion tracking gaps closed before the ad campaign

Two holes that would have cost real money once ads start:

- **`/start/` carried no tag at all.** It is `noindex, follow` with a "Start
  designing" button and a tel: link, which is exactly the shape of a paid
  landing page. Any ad traffic sent there would have recorded no page view, no
  phone tap and no conversion. It now loads `track.js`.
- **The contact form fired nothing.** It is a lead like any other, and it is now
  a `contact_lead` event with its own Google Ads label slot.

The contact form also treated *any* HTTP response as success, so a rejected send
still showed "message sent". That was already a bug; with conversions attached
it would also have taught Google Ads to bid toward failed sends. It now checks
`r.ok` and the Web3Forms `success` flag before reporting, matching the pattern
the consultation form already used, and falls back to mailto on failure.

`track.js` still has `ads` and every label empty, so nothing is sent to Google
Ads until the conversion ID and labels are filled in.

## 2026-10-06 — service-area segmentation on the opt-in event

A US-wide campaign pointed at /design/ started spending, and every opt-in
looked identical in GA4: `designer_open` carried only the tool name. There was
no way to tell a Granite Bay homeowner from someone in Florida, which is the
one number a national test needs.

The gate already collects and validates a 5-digit ZIP, so `designer_open` now
also carries `area`, a three-way bucket from `window.ebArea()`:

  service     956/957/958 - the Sacramento metro we build in
  california  900-961 otherwise - a drive, or a partner job
  other       the rest of the US

Deliberately a bucket and never the raw ZIP. Google policy forbids sending
anything that could identify a person, and a ZIP next to an email edges toward
that; the bucket answers the business question without the exposure.

Added to all five gates. The fifth, on /design/ itself, is the one the ads
actually land on and had been missed in the first pass - it keeps its ZIP in
`data.zip` rather than a local `zip`, so it needed its own patch.

## 2026-10-06 — Google Ads conversion tracking is live

Conversion ID `AW-1037825562` and two labels are wired into `track.js`.

**Two conversion actions, not five.** Smart Bidding needs roughly 30 conversions
in 30 days per action to leave the learning phase. At a contractor's volume,
splitting leads across four actions starves every one of them. So the four lead
events - consultation, contact form, design sent and phone tap - all report to a
single `Lead` action, which gets four times the signal. GA4 still separates them
by event name, now with the service-area bucket, so no reporting detail is lost.

  Lead             AB39CMOx2pMdEJrs7-4D   consultation, contact_lead,
                                          design_lead, phone_click
  Designer opened  jWxECO7V1JMdEJrs7-4D   designer_open

Both Primary, both Count: One.

**The ID originally supplied was wrong.** `AW-17654321098` reads as 1 followed
by 7654321098 counting down; the real one is `AW-1037825562`, read off the event
snippet. Worth recording because the failure mode is silent - ads run, budget
goes out, conversions never record and nothing anywhere reports an error.

**Enhanced conversions was left off, deliberately.** Google pre-ticks it behind
an "Agree and finish" button, which accepts the data-processing terms and starts
sending hashed customer emails. It also does nothing without code that passes
user data to gtag, which `track.js` does not do. For a California business that
is a CCPA disclosure decision, so it should be switched on deliberately or not
at all.

Verified on the live site by intercepting `dataLayer.push`: all four events fire,
each resolves to the right `send_to`, and nothing was sent to Google during the
test.

## 2026-10-06 (later) — tracking re-pointed to the live Ads account

There are two Google Ads accounts under two different Google logins:

  436-786-0627  eaglebuilt@gmail.com    "Campaign #1", no billing, no spend
  467-487-5109  eaglebuiltai@gmail.com  "Search-2", card on file, $99.83 spent
                                        in September

The first setup went into 436-786-0627, which turned out to be the abandoned
one. Everything is now rebuilt in 467-487-5109, the account that actually pays.

  Conversion ID    AW-18410742850
  Lead             W4LsCKmL35MdEMLI9spE
  Designer opened  f8gcCKyL35MdEMLI9spE

Both Primary, Count: One, enhanced conversions off. Verified live: all five
events resolve to the new account, four to Lead and one to Designer opened,
with no reference to the old account remaining.

Worth knowing for next time: a conversion ID belongs to one account and cannot
be shared. Confirm which account will be billed *before* building conversion
actions, because the whole setup has to be redone otherwise.
