/**
 * EAGLEBUILT AI — MEASURE YOUR YARD (Worker side)
 *
 * The map piece is OFF until John switches it on: MEASURE_MAP must be "on".
 * Until then /api/measure/config says so and /api/measure/geocode answers
 * 404, and the page falls back to typing or drawing the size with no map.
 *
 * The aerial picture itself is NOT fetched here. The browser asks the USGS
 * National Map imagery service directly (public domain, no key, CORS open),
 * so no picture ever passes through, or is stored by, our Worker. The only
 * thing this Worker does is turn an address into a point, because the
 * Census geocoder does not allow browser calls.
 *
 * PRIVACY: the address is used for that one lookup and thrown away. It is
 * not written to KV, R2 or a log, and it is not sent anywhere but the Census
 * Bureau's public geocoder.
 */

export const GEOCODER = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";

export const measureEnabled = env => String((env && env.MEASURE_MAP) || "").toLowerCase() === "on";

const reply = (obj, status, extra) => new Response(JSON.stringify(obj), {
  status: status || 200,
  headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, extra || {})
});

export function cleanAddress(raw) {
  const s = String(raw == null ? "" : raw).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  if (s.length < 6 || s.length > 160) return "";
  if (!/\d/.test(s)) return "";            // a street address has a number
  return s;
}

/** What the Census response is reduced to: a point and a label, nothing else. */
export function firstMatch(body) {
  const m = body && body.result && body.result.addressMatches && body.result.addressMatches[0];
  if (!m || !m.coordinates) return null;
  const lat = Number(m.coordinates.y), lon = Number(m.coordinates.x);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat: lat, lon: lon, label: String(m.matchedAddress || "").slice(0, 160) };
}

export function measureConfig(env) {
  return reply({
    mapEnabled: measureEnabled(env),
    imagery: "USGS National Map (NAIP)",
    credit: "Imagery: USGS, USDA, The National Map. Public domain.",
    note: "Drawn from aerial imagery — verify on site.",
    addressUse: "Your address is used once to find the spot on the map, then discarded. We do not store it."
  });
}

export async function measureGeocode(request, env, url, limited) {
  if (!measureEnabled(env)) return reply({ error: "The map is not switched on yet." }, 404);
  if (limited && await limited(request, env, "measureGeocode")) return reply({ error: "Slow down a little and try again." }, 429);
  const q = cleanAddress(url.searchParams.get("q"));
  if (!q) return reply({ error: "Type a street address with the number." }, 400);
  let body;
  try {
    const r = await fetch(GEOCODER + "?benchmark=Public_AR_Current&format=json&address=" + encodeURIComponent(q), {
      headers: { "User-Agent": "EagleBuilt-measure" },
      signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
    if (!r.ok) return reply({ error: "The address lookup is not answering. Try again, or type the size instead." }, 502);
    body = await r.json();
  } catch (e) {
    return reply({ error: "The address lookup is not answering. Try again, or type the size instead." }, 502);
  }
  const hit = firstMatch(body);
  if (!hit) return reply({ error: "No match for that address. Check the number and zip, or type the size instead." }, 404);
  return reply({ ok: true, lat: hit.lat, lon: hit.lon, label: hit.label });
}
