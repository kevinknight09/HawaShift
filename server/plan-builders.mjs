import { formatClockTime, formatPlanTime } from "./impact.mjs";

const ACTIVITY_LABELS = Object.freeze({
  walk: "morning walk / exercise",
  play: "kids’ outdoor playtime",
  sun: "winter sun sitting (dhoop)",
  market: "local market / mandi run",
});

const ACTIVITY_STEPS = Object.freeze({
  walk: "Choose tree-lined lanes or parks set back from main roads to avoid roadside vehicle exhaust.",
  play: "Pick an enclosed courtyard or neighbourhood park away from busy junctions for active play.",
  sun: "Midday dhoop (winter sun) naturally lines up with afternoon dispersion—avoid smoky rooftop corners.",
  market: "Walk, cycle, or take a shared e-rickshaw for short mandi/kirana trips instead of cold-starting a vehicle.",
});

const HABIT_STEPS = Object.freeze({
  incense: "Pause daily agarbatti, dhoop, and smoke-emitting coils today—or place minimal prayer lamps near an exhaust/balcony.",
  noExhaust: "Keep pots covered during tadka/frying, close bedroom doors while cooking, and crack only the kitchen window briefly.",
  drySweep: "Replace dry morning jhadu sweeping with wet mopping (pocha) or damp dusting so settled particles stay down.",
  roadFacing: "Ventilate briefly from the quieter rear/courtyard side during midday hours and seal road-facing window/door gaps.",
  heaterClosed: "Never use coal/wood angeethi indoors; pair closed-room electric heaters with a brief midday air exchange.",
});

/**
 * Build the flexible-routine action card using forecast window and activity type.
 * @param {object} ctx
 * @returns {object}
 */
export function buildRoutineAction({ air, profile, impact, careText, peakNote, windowRange }) {
  const tz = air.city?.timezone;
  const window = impact.bestWindow;
  const range24h = impact.range24h;
  const sensitive = Array.isArray(profile.sensitiveNeeds) && profile.sensitiveNeeds.length > 0;
  const activityLabel = ACTIVITY_LABELS[profile.outdoorActivity] || "flexible outdoor routine";
  const activityStep = ACTIVITY_STEPS[profile.outdoorActivity]
    || "Choose side streets or parks set back from busy main roads to reduce roadside spikes.";

  if (!window || impact.baselinePm25 === null || !(impact.exposurePercent > 0)) {
    return {
      category: "routine",
      tag: "FLEXIBLE ROUTINE",
      headline: "Keep optional " + activityLabel + " indoors if air stays high",
      detail: "The available daytime forecast does not show a lower two-hour window than your usual start time for " + activityLabel + "." + peakNote,
      steps: [
        "Move optional " + activityLabel + " indoors rather than adding outdoor minutes during higher modeled hours.",
        "If stepping out briefly, avoid peak traffic periods" + (range24h ? " around " + formatPlanTime(range24h.peakTime, tz) : "") + ".",
        "Keep outdoor exertion light for " + careText + ".",
      ],
      tip: "When no daytime dip appears in the forecast, trimming duration matters more than shifting by an hour.",
      badge: "NO CLEAR WINDOW",
      tone: "amber",
    };
  }

  if (window.meanPm25 >= 130) {
    return {
      category: "routine",
      tag: "FLEXIBLE ROUTINE",
      headline: profile.outdoorActivity === "market"
        ? "Keep errands brief; skip non-essential trips today"
        : "Move your " + activityLabel + " indoors today",
      detail: "Even the lowest two-hour daytime window (" + windowRange + ") averages " + window.meanPm25 + " µg/m³ versus " + impact.baselinePm25 + " µg/m³ near your usual start." + peakNote,
      steps: [
        profile.outdoorActivity === "market"
          ? "Combine groceries into one quick daytime trip during " + windowRange + " or consolidate deliveries."
          : "Swap " + activityLabel + " for indoor movement, warm-room play, or sunny window time while levels stay very high.",
        "If you must step out, aim for " + windowRange + " rather than early-morning or evening inversion peaks.",
        "Use lighter effort and shorter durations for " + careText + ".",
      ],
      tip: "Avoid strenuous outdoor exertion near peak hours; keep hydration and indoor movement gentle.",
      badge: "VERY HIGH · INDOORS FIRST",
      tone: "amber",
    };
  }

  return {
    category: "routine",
    tag: "FLEXIBLE ROUTINE",
    headline: "Shift " + activityLabel + " toward " + formatPlanTime(window.start, tz),
    detail: "Best modeled outdoor window for " + activityLabel + ": " + windowRange + " (averages " + window.meanPm25 + " µg/m³ versus " + impact.baselinePm25 + " µg/m³ near your usual start, ~" + impact.exposurePercent + "% lower modeled concentration)." + peakNote,
    steps: [
      "Schedule " + activityLabel + " during " + windowRange + " when daytime mixing lowers modeled PM₂.₅.",
      activityStep,
      sensitive
        ? "Keep intensity moderate and shorten outdoor minutes for " + careText + " if hazy conditions feel noticeable."
        : "Avoid extending outdoor time past sunset when evening cooling traps emissions near street level.",
    ],
    tip: "Midday and afternoon hours typically offer better dispersion than early morning or late evening.",
    badge: "LOWER MODEL WINDOW",
    tone: "green",
  };
}

/**
 * Build the fixed-commitment action card tailored to school, work, errands, or flexible days.
 * @param {object} ctx
 * @returns {object}
 */
export function buildFixedAction({ air, profile, impact, careText, windowRange }) {
  const tz = air.city?.timezone;
  const range24h = impact.range24h;
  const sensitive = Array.isArray(profile.sensitiveNeeds) && profile.sensitiveNeeds.length > 0;
  const fixedCommitment = profile.fixedCommitment || (profile.schoolFixed ? "school" : "none");

  const presets = {
    school: {
      category: "fixed",
      tag: "FIXED COMMITMENT",
      headline: "Keep the school run; reduce roadside waiting",
      detail: "Leave the pickup/drop-off schedule in place while cutting stagnant exposure near idling vehicles." + (range24h ? " Avoid lingering outside near peak hours (" + formatPlanTime(range24h.peakTime, tz) + ")." : ""),
      steps: [
        "Arrive closer to bell/gate time so children spend fewer minutes standing beside idling traffic.",
        "Switch off your engine while waiting at the gate and keep car air on recirculate along congested stretches.",
        "Move waiting slightly away from main road curbs or bus bays where exhaust concentrates.",
      ],
      tip: "Cutting five minutes of curbside idling wait often matters more than changing the route.",
      badge: "FITS YOUR DAY",
      tone: "blue",
    },
    work: {
      category: "fixed",
      tag: "FIXED COMMITMENT",
      headline: "Keep your fixed work hours; trim curbside exposure",
      detail: "Keep your work/shift timing intact while minimizing stagnant roadside waiting before and after your commute.",
      steps: [
        "Wait indoors or away from busy intersections if arriving early for transit or shift handover.",
        "Bundle any quick midday errands into your existing trip instead of adding a second evening outing.",
        profile.commuteMode === "car"
          ? "Use cabin recirculation in heavy congestion and switch to fresh air only on lighter stretches."
          : "On open two-wheeler or walking legs, choose parallel side lanes away from diesel bus and truck corridors.",
      ],
      tip: "Pairing errands with your commute avoids adding an extra trip during evening peak accumulation.",
      badge: "FITS YOUR DAY",
      tone: "blue",
    },
    errands: {
      category: "fixed",
      tag: "FIXED COMMITMENT",
      headline: "Bundle fixed errands into one direct trip",
      detail: "Keep essential appointments and caregiving on schedule while trimming total outdoor wait time.",
      steps: [
        "Order stops along a single loop to cut backtracking and total time spent beside traffic.",
        "Wait indoors until transport arrives rather than standing at busy junctions.",
        "For " + careText + ", keep brisk walking brief on congested road segments.",
      ],
      tip: "Chaining stops into a single loop lowers both exposure minutes and extra vehicle starts.",
      badge: "FITS YOUR DAY",
      tone: "blue",
    },
  };

  if (presets[fixedCommitment]) return presets[fixedCommitment];

  return {
    category: "fixed",
    tag: "OUTDOOR TIME",
    headline: sensitive ? "Keep essential outdoor time short and low-effort" : "Bundle the day’s outdoor errands",
    detail: sensitive
      ? "With " + careText + " in your setup, keep essential outdoor trips brief and timed away from peak hours."
      : "With no rigid outdoor anchor today, group essential errands into a single trip during the calmer daytime window.",
    steps: [
      impact.bestWindow ? "Aim flexible errands for " + windowRange + " to take advantage of lower modeled PM₂.₅." : "Prefer midday hours over early morning or late evening.",
      "Combine grocery, pharmacy, and pickup stops into one outing.",
      "Avoid lingering at idling traffic signals or main-road curbs.",
    ],
    tip: "Flexible days let you batch outdoor tasks into the afternoon dispersion window.",
    badge: "FLEXIBLE",
    tone: "blue",
  };
}

/**
 * Build the commute and low-emission alternatives action card.
 * @param {object} ctx
 * @returns {object}
 */
export function buildCommuteAction({ profile, impact }) {
  const transitOptions = new Set(Array.isArray(profile.transitOptions) ? profile.transitOptions : []);
  const extraSteps = [];
  if (transitOptions.has("metro")) {
    extraSteps.push("Use the nearby metro/local rail (or park-and-ride for the main leg) to bypass surface traffic emissions.");
  }
  if (transitOptions.has("carpool")) {
    extraSteps.push("Rotate school or office drop-offs with one neighbour via the invite tool below to halve gate idling and trips.");
  }
  if (transitOptions.has("shortErrands")) {
    extraSteps.push("Replace cold-start motor runs under 2 km with walking, cycling, or a shared e-rickshaw.");
  }

  const privateCommute = profile.commuteMode === "car" || profile.commuteMode === "scooter";
  if (!privateCommute) {
    return {
      category: "commute",
      tag: "LOWER-EMISSION ROUTINE",
      headline: profile.commuteMode === "remote" ? "Keep the work trip off the road" : "Keep the shared trip; avoid extra starts",
      detail: profile.commuteMode === "remote"
        ? "Working from home today keeps a full commute off the road; grouping errands into one local loop avoids cold-start emissions."
        : "Your selected travel mode (" + profile.commuteMode + ") is already shared or active over " + profile.commuteKm + " km.",
      steps: [
        ...extraSteps,
        profile.commuteMode === "remote" ? "Use midday hours for any necessary neighborhood errand rather than evening peak traffic." : "Stick to lower-traffic side streets on walking or cycling segments.",
        "Combine deliveries or household errands with neighbors when practical.",
      ].slice(0, 3),
      tip: "Staying off peak corridors already keeps your daily commute footprint low.",
      badge: "NO EXTRA TRIP",
      tone: "blue",
    };
  }

  const hasModeBreakdown = Number.isFinite(impact.privateKg) && Number.isFinite(impact.busKg);
  const roundTripKg = impact.emissionsKg !== null ? Math.round(impact.emissionsKg * 2 * 100) / 100 : null;

  if (impact.emissionsKg > 0) {
    return {
      category: "commute",
      tag: "LOWER-EMISSION SWAP",
      headline: transitOptions.has("metro")
        ? "Try metro or transit for one trip today"
        : transitOptions.has("carpool")
          ? "Rotate a carpool or transit trip, if it fits"
          : "Try transit or shared travel for one trip, if it fits",
      detail: hasModeBreakdown
        ? "Over " + profile.commuteKm + " km one way in India, a car at 1.5 default occupancy averages ~" + impact.privateKg.toFixed(2) + " kg CO₂ vs ~" + impact.busKg.toFixed(2) + " kg per bus passenger — saving ~" + impact.emissionsKg.toFixed(2) + " kg one way (~" + roundTripKg.toFixed(2) + " kg round trip)."
        : "Under the stated distance and default occupancy assumptions, a one-way bus trip saves ~" + impact.emissionsKg.toFixed(2) + " kg CO₂ (~" + roundTripKg.toFixed(2) + " kg round trip).",
      steps: [
        ...extraSteps,
        "Swap even one weekly or today’s trip to bus, metro, or shared carpool if a direct route is available.",
        "Combine return errands on the way back so a separate evening cold-start drive isn’t needed.",
      ].slice(0, 3),
      tip: transitOptions.has("carpool")
        ? "Rotating just two school or office trips a week with one neighbour cuts both fuel spend and roadside queuing."
        : "Even replacing one or two private trips a week compounds meaningfully across a season.",
      badge: "ONE TRIP",
      tone: "blue",
    };
  }

  const noSavingsDetail = impact.emissionsKg === null && impact.emissionsNote.startsWith("Commute estimate unavailable")
    ? "Comparable local transport factors are not available outside India. Keep the practical route and combine errands to avoid extra trips."
    : impact.emissionsKg === null
      ? "Your commute distance is 0 km, so there is no transport comparison to show. Combine nearby errands to avoid extra starts."
      : hasModeBreakdown
        ? "Over " + profile.commuteKm + " km in India, a two-wheeler at 1.2 default occupancy averages ~" + impact.privateKg.toFixed(2) + " kg CO₂ vs ~" + impact.busKg.toFixed(2) + " kg per bus passenger (~" + Math.abs(impact.emissionsKg).toFixed(2) + " kg difference under these assumptions)."
        : "The bus comparison does not show a CO₂ saving under the selected distance and default occupancy. Keep the practical route and combine errands to avoid a separate motor trip.";

  return {
    category: "commute",
    tag: "LOWER-EMISSION ROUTINE",
    headline: "Combine errands before changing your commute",
    detail: noSavingsDetail,
    steps: [
      ...extraSteps,
      "Keep your practical route, and batch nearby stops onto the end of your existing trip rather than making a second start.",
      "Avoid idling at signals longer than 20–30 seconds and keep engine maintenance current to cut local tailpipe smoke.",
    ].slice(0, 3),
    tip: "Two-wheelers already have low per-km CO₂ under default occupancy; cutting extra short trips and tailpipe smoke matters most.",
    badge: impact.emissionsKg === null ? "NO COMPARISON" : "MODEL CHECK",
    tone: "blue",
  };
}

/**
 * Build the indoor source-control, ventilation, and filtration action card.
 * @param {object} ctx
 * @returns {object}
 */
export function buildHomeAction({ air, profile, impact, careText, budgetText, windowRange }) {
  const tz = air.city?.timezone;
  const habits = new Set(Array.isArray(profile.homeHabits) ? profile.homeHabits : []);
  const habitSteps = Object.entries(HABIT_STEPS)
    .filter(([key]) => habits.has(key))
    .map(([, step]) => step);

  const ventNote = impact.bestWindow
    ? (habits.has("roadFacing")
      ? "Cross-ventilate briefly from the quieter side during " + windowRange + " and keep road-facing windows sealed near "
      : "Cross-ventilate briefly during " + windowRange + " when outdoor PM₂.₅ is lowest, and keep windows closed near ")
      + (impact.range24h ? formatPlanTime(impact.range24h.peakTime, tz) : "evening peaks") + "."
    : "Open windows briefly only when outside air looks clearer than indoors, and close them during traffic/evening peaks.";

  const spaceLabel = profile.householdSize === 1 ? "space" : profile.householdSize + "-person home";
  const presets = {
    zero: {
      detail: "Start with zero-cost source control for your " + spaceLabel + ": eliminate indoor smoke/incense, switch to damp dusting, and manage cooking fumes. " + ventNote,
      steps: [
        ...habitSteps,
        "Skip incense, dhoop, candles, and indoor smoking—these spike indoor PM₂.₅ faster than outdoor air leaks in.",
        "Use a damp cloth or wet mop (pocha) instead of dry sweeping so settled dust isn’t resuspended.",
        "Cover pots while cooking and vent kitchen fumes outward only while actively frying or tempering.",
      ],
      tip: "Controlling cooking and incense smoke indoors often delivers the biggest immediate drop at zero cost.",
    },
    low: {
      detail: "Pair free source control with low-cost upkeep (up to ₹500) across your " + spaceLabel + ". " + ventNote,
      steps: [
        ...habitSteps,
        "Prioritize zero-cost steps first: skip incense/smoking, wet-mop instead of dry sweeping, and contain kitchen fumes.",
        "Inspect existing AC, cooler, or purifier pre-filters—clean or replace clogged filters before buying anything new.",
        "Seal obvious under-door gaps in sleeping areas with affordable draft strips while preserving safe ventilation.",
      ],
      tip: "Cleaning or replacing a clogged pre-filter restores airflow without buying new hardware.",
    },
    mid: {
      detail: "Combine source control, timed ventilation, and targeted filtration (₹500–₹2,000 budget) focused on sleeping rooms for " + careText + ". " + ventNote,
      steps: [
        ...habitSteps,
        "Keep source control first (wet-mopping, vented cooking, zero indoor smoke) so filters don’t clog early.",
        "Check replacement HEPA/pre-filter prices and service intervals for an existing purifier or bedroom unit.",
        "Concentrate clean-air effort in the bedroom where people spend 7–8 continuous hours overnight.",
      ],
      tip: "Focusing filtration on bedrooms protects overnight hours when outdoor winter smog often peaks.",
    },
    flex: {
      detail: "Combine source control, timed ventilation, and room-sized HEPA filtration for " + careText + ". " + ventNote,
      steps: [
        ...habitSteps,
        "Still eliminate indoor combustion (incense, smoking, unvented cooking fumes) so purifiers work efficiently.",
        "Match purifier CADR (Clean Air Delivery Rate) to each room’s floor area, and check quiet sleep-mode noise plus annual filter cost.",
        "Run filtration steadily on low/medium in bedrooms during high-PM₂.₅ nights rather than short bursts on turbo.",
      ],
      tip: "Compare ongoing replacement filter availability and bedroom noise ratings—not just upfront device price.",
    },
  };

  const selected = presets[profile.budget] || presets.zero;
  return {
    category: "home",
    tag: "AT HOME · " + budgetText.toUpperCase(),
    headline: "Start with source control, then time ventilation",
    detail: selected.detail,
    steps: selected.steps.slice(0, 4),
    tip: selected.tip,
    badge: "NO-COST FIRST",
    tone: "amber",
  };
}
