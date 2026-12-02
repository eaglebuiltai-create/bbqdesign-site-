/* COPY of the ZIP list in ../../../src/service-area.js (generated there by
 * tools/build-service-area.mjs). Vercel builds this folder on its own, so the
 * CRM cannot import the Worker's file and carries the list instead. Do not
 * edit by hand: when the list changes, paste the new one here. A test in
 * src/lead.test.mjs fails the build if the two copies differ.
 *
 * The CRM decides the area from the ZIP itself, not from the "service area /"
 * tag on a lead's source, because chat and Design Eagle leads arrive without
 * that tag. */

export const SERVICE_ZIPS: ReadonlySet<string> = new Set([
  "95220", "95226", "95227", "95254", "95601", "95602", "95603", "95605",
  "95608", "95610", "95612", "95613", "95614", "95615", "95616", "95618",
  "95619", "95620", "95621", "95623", "95624", "95626", "95628", "95629",
  "95630", "95631", "95632", "95633", "95634", "95635", "95636", "95638",
  "95639", "95640", "95642", "95645", "95648", "95650", "95651", "95652",
  "95655", "95658", "95659", "95660", "95661", "95662", "95663", "95664",
  "95665", "95667", "95668", "95669", "95670", "95671", "95672", "95673",
  "95674", "95675", "95676", "95677", "95678", "95681", "95682", "95683",
  "95684", "95685", "95689", "95691", "95692", "95693", "95695", "95697",
  "95699", "95701", "95703", "95709", "95713", "95714", "95717", "95722",
  "95726", "95736", "95742", "95746", "95747", "95757", "95758", "95762",
  "95765", "95776", "95811", "95814", "95815", "95816", "95817", "95818",
  "95819", "95820", "95821", "95822", "95823", "95824", "95825", "95826",
  "95827", "95828", "95829", "95830", "95831", "95832", "95833", "95834",
  "95835", "95837", "95838", "95841", "95842", "95843", "95864", "95901",
  "95903", "95918", "95945", "95946", "95949", "95959", "95961", "95975",
  "95977", "95991", "95993"
]);

export type Area = "build" | "design" | "tool" | "unknown";

/* Same rule as areaFromZip in the Worker's service-area.js:
 *   build    inside the 40-mile circle, we design it and build it
 *   design   elsewhere in Northern California
 *   tool     anywhere else
 *   unknown  no readable ZIP, so nothing is claimed */
export function areaFromZip(zip: unknown): Area {
  const z = String(zip == null ? "" : zip).replace(/[^0-9]/g, "");
  if (z.length !== 5 && z.length !== 9) return "unknown";
  const five = z.slice(0, 5);
  if (SERVICE_ZIPS.has(five)) return "build";
  const n = parseInt(five.slice(0, 3), 10);
  if (!Number.isFinite(n)) return "unknown";
  if (n === 952 || n === 953) return "tool";
  return n >= 940 && n <= 961 ? "design" : "tool";
}
