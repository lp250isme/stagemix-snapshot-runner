// Starts the snapshot workflow on time: GitHub's own schedule for this repo ran 7-10 h late (2026-11-26).
// One cron trigger (the free account has 5); the UTC hour picks the Data API budget, as the old schedule did.
// Taipei 02, 11, 14, 17, 19, 21, 23 at :07, placed by real upload times (2026-12-16, YouTube feeds): music videos come out
// at 17:00 (44%), 11:00 (21%), 12-13:00 and 23:00 sharp, show stages 13:30-19:30, next to nothing 00-08.
// 900 = every channel's new uploads (815 channels, 1 unit each); 02:07, the quiet hour, also refreshes and backfills.
// 7,900 a day of the 10,000 (reset 16:00 Taipei).
const BUDGET = { 18: "2500" }, BUDGET_DEFAULT = "900";

// The nightly stage alignment (align.yml), a separate workflow: dispatched after the snapshot at these hours, with the
// production max. On since 2026-12-07 (manual runs max 2 and 5 passed: runs 47728613148, 47729162308).
// Off since 2026-12-08: Nodaroo shut down and GitHub's runners are blocked; the align runs nightly on kv's Air through
// peter (stagemix-ios tools/snapshot/air-align.sh), which shares the R2 state: never both at once. On again with a new
// cloud exit (taking turns with the Air).
const ALIGN_ON = false;
const ALIGN_HOURS = [13, 18];
const ALIGN_MAX = "all"; // no count cap (kv 2026-12-07): each run downloads for 4.5 h or until the first block

async function dispatch(env, workflow, inputs) {
  return fetch(`https://api.github.com/repos/lp250isme/stagemix-snapshot-runner/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.GH_TOKEN}`,
      accept: "application/vnd.github+json",
      "user-agent": "stagemix-cron",
    },
    body: JSON.stringify({ ref: "main", inputs }),
  });
}

export default {
  async scheduled(event, env) {
    // Two separate requests: the align one goes whatever the snapshot one did (it reads the last published v1/). Both
    // errors are logged; the snapshot's is the one thrown.
    let snapErr = null, alignErr = null;
    try { await snapshot(event, env); } catch (e) { snapErr = e; console.error("snapshot:", e.message); }
    const hour = new Date(event.scheduledTime).getUTCHours();
    if (ALIGN_ON && ALIGN_HOURS.includes(hour)) {
      try {
        const r = await dispatch(env, "align.yml", { max: ALIGN_MAX, dry: "0" });
        if (r.status !== 204) throw new Error(`align dispatch ${r.status}: ${(await r.text()).slice(0, 200)}`);
      } catch (e) { alignErr = e; console.error("align:", e.message); }
    }
    if (snapErr) throw snapErr;
    if (alignErr) throw alignErr;
  },
};

async function snapshot(event, env) {
    const hour = new Date(event.scheduledTime).getUTCHours();
    const r = await fetch("https://api.github.com/repos/lp250isme/stagemix-snapshot-runner/actions/workflows/snapshot.yml/dispatches", {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.GH_TOKEN}`,
        accept: "application/vnd.github+json",
        "user-agent": "stagemix-cron",
      },
      body: JSON.stringify({ ref: "main", inputs: { budget: BUDGET[hour] ?? BUDGET_DEFAULT } }),
    });
    if (r.status !== 204) throw new Error(`dispatch ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
