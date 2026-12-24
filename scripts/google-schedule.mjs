// Sets up the monthly Google Maps check on Apify, or brings it in line with this file. Safe to run again.
// Needs APIFY_TOKEN for the account named in src/server/google-check.ts. See docs/DATA.md.
const SITE = "https://muslims-of-karachi.vercel.app/api/google-check", SCRAPER = "rpGhsx64IbXMWXhHj";
// West, south, east, north. Small enough for Google Maps to show nearly everything in each.
const AREAS = [
  [66.75, 24.7, 67.0191, 24.8975], [67.0191, 24.7, 67.0609, 24.8975], [66.75, 24.8975, 67.0609, 24.9319], [66.75, 24.9319, 67.0609, 25.25],
  [67.0609, 24.7, 67.1388, 24.8984], [67.1388, 24.7, 67.5, 24.8984], [67.0609, 24.8984, 67.0909, 25.25], [67.0909, 24.8984, 67.5, 25.25],
];
/** Most a part may cost. In December 2026 they cost $0.09 to $0.32 each, $1.53 together. */
const MOST_USD = 0.4;
const token = process.env.APIFY_TOKEN?.trim();
if (!token) throw new Error("APIFY_TOKEN is not set");
const api = async (path, method = "GET", body) => {
  const res = await fetch(`https://api.apify.com/v2/${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).data;
};
/** Creates it, or updates the one with the same name. */
const put = async (kind, found, body) => (found ? api(`${kind}/${found.id}`, "PUT", body) : api(kind, "POST", body));

const [tasks, hooks, schedules] = (await Promise.all(["actor-tasks", "webhooks", "schedules"].map((k) => api(`${k}?limit=1000`)))).map((r) => r.items);
const ids = [];
for (const [i, [w, s, e, n]] of AREAS.entries()) {
  const name = `karachi-mosques-${i + 1}`;
  const task = await put("actor-tasks", tasks.find((t) => t.name === name), {
    actId: SCRAPER, name, title: `Karachi mosques, part ${i + 1} of ${AREAS.length}`, options: { memoryMbytes: 1024, timeoutSecs: 3600, maxTotalChargeUsd: MOST_USD },
    input: { searchTerms: ["masjid", "mosque", "jama masjid", "مسجد"], maxResults: 0, language: "en", searchType: "area", customGeolocation: { type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] } },
  });
  ids.push(task.id);
  await put("webhooks", hooks.find((h) => h.condition?.actorTaskId === task.id), { eventTypes: ["ACTOR.RUN.SUCCEEDED"], condition: { actorTaskId: task.id }, requestUrl: SITE, isAdHoc: false });
  console.log(name, task.id);
}
// The 6th, because the account's free credit renews on the 5th. Two groups, because it runs at most five at a time.
for (const [i, cronExpression] of ["0 3 6 * *", "0 4 6 * *"].entries()) {
  const name = `karachi-mosques-monthly-${i + 1}`;
  const done = await put("schedules", schedules.find((x) => x.name === name), { name, cronExpression, timezone: "Asia/Karachi", isEnabled: true, isExclusive: true, actions: ids.slice(i * 4, i * 4 + 4).map((actorTaskId) => ({ type: "RUN_ACTOR_TASK", actorTaskId })) });
  console.log(name, "next run", done.nextRunAt);
}
