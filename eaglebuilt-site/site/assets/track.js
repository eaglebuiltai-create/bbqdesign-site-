/* ==========================================================================
   EAGLEBUILT AI — CONVERSION TRACKING
   --------------------------------------------------------------------------
   INERT UNTIL CONFIGURED. With the IDs below left empty, this loads nothing
   from Google and sets no cookie on anyone. Fill them in and every page starts
   reporting at once — nothing else needs touching.

   What gets counted:
     consultation   the free-consultation form was delivered      (/consultation/)
     contact_lead   the contact form was delivered                (/contact/)
     design_lead    a customer sent a finished design             (kitchen designer)
     designer_open  someone gave their email to open a tool       (all four tools)
     phone_click    someone tapped the phone number               (every page)
     landing_lead   the ads landing form was delivered            (/outdoor-kitchens-sacramento/)
     chat_lead      the site chat submitted a lead                (chat widget)

   And the steps between opening the designer and sending it, so a drop-off can
   be read as a step rather than guessed at. These carry no Ads label on purpose
   - they are engagement, not leads, and counting them as conversions would
   teach the Ads account to buy the wrong person:
     design_first_piece  they placed a piece by hand        (kitchen designer)
     quote_open          the quote form was opened          (kitchen designer)
     design_export       plan, elevation and 3D downloaded  (kitchen designer)
     design_save_file    the .eagle design file downloaded  (kitchen designer)
     design_share        the share link was copied          (kitchen designer)
     design_empty_action pressed Export, Share, Save or Get a quote with an
                         empty island - they thought they were finished

   Only ever fired on a CONFIRMED success — after the lead has actually been
   delivered — so a failed send can never be counted as a lead.
   ========================================================================== */
(function () {
  var CFG = {
    ga4: "G-1P2Q3CD8TZ",     // Google Analytics 4 measurement ID (set 2026-09-15)
    ads: "AW-18410742850", // Google Ads conversion ID - account 467-487-5109 (set 2026-10-06)
    clarity: "zdah7jmdr5", // Microsoft Clarity project ID - project eaglebuilt.ai (set 2026-12-03).
                           // clarity.microsoft.com > Settings > Overview. Empty loads nothing.
    labels: {              // Google Ads conversion label per action
      /* All five of these point at the one "Lead" action on purpose - see
         the note in CHANGELOG for 2026-10-06. */
      consultation:  "W4LsCKmL35MdEMLI9spE",   // Lead
      contact_lead:  "W4LsCKmL35MdEMLI9spE",   // Lead
      design_lead:   "W4LsCKmL35MdEMLI9spE",   // Lead
      phone_click:   "W4LsCKmL35MdEMLI9spE",   // Lead
      landing_lead:  "W4LsCKmL35MdEMLI9spE",   // Lead - ads landing page
      chat_lead:     "W4LsCKmL35MdEMLI9spE",   // Lead - site chat
      designer_open: "f8gcCKyL35MdEMLI9spE"    // Designer opened
    }
  };

  /* Coarse geography for an opt-in, so a national campaign can be read as
     "how many of these can we actually build for". Deliberately a three-way
     bucket and never the raw ZIP: Google policy forbids sending anything that
     could identify a person, and ZIP alongside an email edges toward that.
       service    - the Sacramento metro we build in
       california - elsewhere in CA, a drive or a partner job
       other      - the rest of the US */
  window.ebArea = function (zip) {
    var z = String(zip || "").replace(/[^0-9]/g, "");
    if (z.length < 3) return "unknown";
    var p = z.slice(0, 3);
    if (p === "956" || p === "957" || p === "958") return "service";
    var n = parseInt(p, 10);
    return (n >= 900 && n <= 961) ? "california" : "other";
  };

  /* ==========================================================================
     MICROSOFT CLARITY - session recordings and click heatmaps
     --------------------------------------------------------------------------
     INERT UNTIL CONFIGURED, exactly like the Google IDs above: with
     CFG.clarity empty this loads nothing and sets no cookie on anyone.

     Why it is here. At roughly five opt-ins a week this site cannot support an
     A/B test - detecting even a DOUBLING of a conversion rate would need about
     400 opt-ins, which is eighteen months, and a realistic lift would take
     decades. Counting is the wrong instrument at this sample size; watching is
     the right one. Ten recordings of somebody building an island on a phone say
     more than a year of percentages.

     Two things make the recordings worth opening:

       1. Sessions carry the service-area bucket, so the 90%+ of visitors who
          are nowhere near Sacramento can be filtered OUT. Without that the
          queue is mostly people who can never become customers.
       2. Every ebTrack name is added as a tag, so a session can be found by
          what happened inside it - "the ones where quote_open fired".

     Nothing identifying is sent. Email, phone and ZIP fields are masked in the
     recording, and no value from them is ever passed as a tag.
     ========================================================================== */

  /* Clarity accumulates repeated set() calls under one key, so a session ends
     up carrying every event it fired. area gets its own key because it is the
     filter that decides whether the queue is worth looking at. */
  function ebClarityTag(name, params) {
    if (!window.clarity) return;
    try {
      if (name) window.clarity("set", "event", String(name));
      if (params && params.area) window.clarity("set", "area", String(params.area));
      if (params && params.tool) window.clarity("set", "tool", String(params.tool));
    } catch (e) {}
  }

  if (CFG.clarity) (function (pid) {
    /* Masking is belt and braces. The project's own setting in the Clarity
       dashboard should be Strict, but a dashboard can be changed by accident and
       this file cannot, so the attribute is stamped on in code too. The note on
       ebArea above already treats a ZIP beside an email as edging toward
       identifying a person; the same standard is applied here.

       This was first written as a CSS attribute selector matching lower-case
       names, on the belief that every field here is lower case. It is not. The
       real names are cZip, cPhone, ebEmail, ebZip, fName, fZip - camelCase with
       a prefix - so [name*="zip"] matched NOTHING and the designer gate's ZIP
       went unmasked on the live site. Email and phone were covered only by the
       type= selectors, by luck rather than design.

       So the test is a JavaScript regex, not a selector. It is case-insensitive
       without depending on the CSS 'i' flag, it reads id as well as name, and a
       field cannot slip through on capitalisation. Over-matching is harmless -
       it costs a little visibility. Under-matching records somebody's email. */
    var SENSITIVE = /(email|phone|tel|zip|postal|addr|city|name)/i;

    function isSensitive(el) {
      if (!el || !el.tagName) return false;
      var type = String(el.type || "").toLowerCase();
      if (type === "email" || type === "tel" || type === "password") return true;
      var tag = el.tagName;
      if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") return false;
      if (type === "checkbox" || type === "radio") return false;
      return SENSITIVE.test((el.name || "") + " " + (el.id || "") + " " +
                            (el.getAttribute("autocomplete") || ""));
    }

    function mask(root) {
      try {
        var all = (root || document).querySelectorAll("input,textarea,select");
        for (var i = 0; i < all.length; i++)
          if (isSensitive(all[i])) all[i].setAttribute("data-clarity-mask", "true");
      } catch (e) {}
    }

    /* Once for the markup the page ships with, and again on focus for anything
       built later - the designer gate and the chat widget create their fields on
       demand, and a field cannot be typed into without being focused first, so
       this catches every one at the only moment that matters. A MutationObserver
       would also work but would run on every frame the designer renders, which
       is a real cost for no extra safety. */
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", function () { mask(); });
    else mask();
    document.addEventListener("focusin", function (e) {
      if (isSensitive(e.target))
        e.target.setAttribute("data-clarity-mask", "true");
    }, true);

    window.clarity = window.clarity || function () {
      (window.clarity.q = window.clarity.q || []).push(arguments);
    };
    var c = document.createElement("script");
    c.async = true;
    c.src = "https://www.clarity.ms/tag/" + encodeURIComponent(pid);
    document.head.appendChild(c);
  })(CFG.clarity);

  /* A no-op for Google until there is somewhere to send it, so every call site
     can fire unconditionally without checking whether tracking is switched on.
     It still tags the Clarity session, which does not depend on the Google IDs
     below - pulling the Google config must not blind the recordings too. */
  window.ebTrack = function (name, params) { ebClarityTag(name, params); };

  var tagId = CFG.ga4 || CFG.ads;
  if (!tagId) return;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag("js", new Date());
  if (CFG.ga4) gtag("config", CFG.ga4);
  if (CFG.ads) gtag("config", CFG.ads);

  var s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(tagId);
  document.head.appendChild(s);

  window.ebTrack = function (name, params) {
    params = params || {};
    ebClarityTag(name, params);
    try {
      if (CFG.ga4) gtag("event", name, params);
      var label = CFG.labels[name];
      if (CFG.ads && label) gtag("event", "conversion", { send_to: CFG.ads + "/" + label });
    } catch (e) {}
  };

  /* Phone taps, site-wide. For a contractor a call is often the lead, and it
     never passes through a form to be counted any other way. */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="tel:"]');
    if (a) window.ebTrack("phone_click", { page: location.pathname });
  }, true);
})();
