import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

// One row per visitor tab session would otherwise pile up.
crons.daily("clear old search limits", { hourUTC: 4, minuteUTC: 0 }, internal.searchLimits.clearOld);

export default crons;
