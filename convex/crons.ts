import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

// One row per visitor tab session would otherwise pile up.
crons.daily("clear old search limits", { hourUTC: 4, minuteUTC: 0 }, internal.searchLimits.clearOld);

// Search counts are kept for 90 days (ADR 0015).
crons.daily("clear old search metrics", { hourUTC: 4, minuteUTC: 15 }, internal.searchMetrics.clearOld, {});

export default crons;
