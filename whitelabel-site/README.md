# White-label BBQ island designer

A ready-to-rebrand copy of the Johnny Rock island designer. No client yet: the
defaults say "Your Brand". One static page (`site/index.html`), the email typo
check (`site/assets/emailcheck.js`), and a small worker that copies leads into
the EagleBuilt CRM.

## Try it

From `whitelabel-site/site`:

```
python3 -m http.server 8767
```

Then open http://127.0.0.1:8767/

## Rebrand for a client

1. Copy this whole folder, e.g. `whitelabel-site` to `acme-site`.
2. Edit the `SITE` block at the top of `site/index.html`:
   - `brand`, `logoLead`, `logoMark` — the name and the header wordmark.
     Or set `logoUrl` to an image (drop it in `site/assets/`).
   - `colors` — accent, button and background colours.
   - `origin` — the client's domain.
   - `contact` — licence, email and phone; printed on every spec.
   - `crmSourceOpen`, `crmSourceQuote` — put the client's name in these so the
     CRM shows which white label a lead came from.
3. Pricing: edit `CONFIG` in the same file (search `const CONFIG`). The
   defaults are EagleBuilt's rates — set the client's own.
4. In `wrangler.toml`, change `name` (each client is its own Worker) and
   `ALLOWED_ORIGINS`.

## Where leads go

Both the client and EagleBuilt get every lead.

- **Client, by email.** Create a free Web3Forms access key for the client's
  inbox at web3forms.com and paste it into the `client` entry of
  `SITE.leadKeys`. Until that key is filled in, the client gets nothing.
- **EagleBuilt, by email.** The second `leadKeys` entry is EagleBuilt's key.
  Remove that entry to stop the email copy.
- **EagleBuilt CRM.** The page also posts to `/api/leads`; the worker adds the
  CRM key. It answers "not configured" until both secrets are set:

  ```
  npx wrangler secret put CRM_INGEST_URL
  npx wrangler secret put CRM_LEADS_API_KEY
  ```

Two lead events are sent: when a visitor passes the email gate, and when they
send a finished design (with the full spec and total).

## Deploy

```
npx wrangler deploy
```

from the client's folder. The custom-domain notes are in `wrangler.toml`.
