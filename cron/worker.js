// Starts the snapshot workflow on time: GitHub's own schedule for this repo ran 7-10 h late (2026-11-26).
// One cron trigger (the free account has 5); the UTC hour picks the Data API budget, as the old schedule did.
const BUDGET = { 6: "2500", 12: "6400" }; // 14:37 / 20:37 Taipei full runs; the rest: new uploads only

// The nightly stage alignment (align.yml), a separate workflow: dispatched after the snapshot at these hours, with the
// production max. Off until the manual test runs pass; flip ALIGN_ON to start it.
const ALIGN_ON = false;
const ALIGN_HOURS = [12, 18];
const ALIGN_MAX = "40";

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
    try {
      await snapshot(event, env);
    } finally {
      // Its own request, whatever the snapshot dispatch did (the align run reads the last published v1/).
      const hour = new Date(event.scheduledTime).getUTCHours();
      if (ALIGN_ON && ALIGN_HOURS.includes(hour)) {
        const r = await dispatch(env, "align.yml", { max: ALIGN_MAX, dry: "0" });
        if (r.status !== 204) throw new Error(`align dispatch ${r.status}: ${(await r.text()).slice(0, 200)}`);
      }
    }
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
      body: JSON.stringify({ ref: "main", inputs: { budget: BUDGET[hour] ?? "200" } }),
    });
    if (r.status !== 204) throw new Error(`dispatch ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
