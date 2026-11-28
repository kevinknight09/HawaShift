import { renderAir, updateBestWindow } from "./air-view.js?v=4";
import { byId, formatSelectedHour, formatTime, formatWindowTime, setStatus } from "./formatters.js?v=4";

const ACTIVITY_NAMES = Object.freeze({
  walk: "Walk / exercise",
  play: "Kids’ play",
  sun: "Winter sun",
  market: "Market run",
});

const FIXED_LABELS = Object.freeze({
  school: ["School run", "Fixed daily anchor"],
  work: ["Work / shift", "Fixed daily anchor"],
  errands: ["Essential errands", "Fixed daily anchor"],
  none: ["Schedule", "All trips flexible"],
});

const MODE_NAMES = Object.freeze({
  car: "Car",
  scooter: "Two-wheeler",
  bus: "Bus",
  metro: "Metro",
  walk: "Walk / cycle",
  remote: "At home",
});

const PLAN_STYLES = Object.freeze({
  zero: "Free changes first",
  low: "Low-cost, practical changes",
  mid: "Balanced, budget-aware",
  flex: "Flexible budget options",
});

const BUDGET_NUDGES = Object.freeze({
  zero: "No purchase needed first",
  low: "Check existing filters first",
  mid: "Compare filter running costs",
  flex: "Size equipment to your room",
});

function checkedValues(pairs) {
  return pairs.filter(([id]) => byId(id)?.checked).map(([, value]) => value);
}

/**
 * Read the current household configuration from the form inputs.
 * @returns {object}
 */
export function currentProfile() {
  const commuteKm = Number(byId("commuteKm").value);
  const fixedCommitment = byId("fixedCommitment").value;
  return {
    city: byId("cityInput").value.trim(),
    householdSize: Number(byId("householdSize").value),
    budget: byId("budget").value,
    outdoorActivity: byId("outdoorActivity")?.value || "walk",
    walkTime: Number(byId("walkTime").value),
    commuteMode: byId("commuteMode").value,
    commuteKm: Number.isFinite(commuteKm) ? commuteKm : 0,
    fixedCommitment,
    schoolFixed: fixedCommitment === "school",
    sensitiveNeeds: checkedValues([
      ["hasChildren", "children"],
      ["hasOlderAdult", "olderAdult"],
      ["hasRespiratory", "respiratory"],
    ]),
    homeHabits: checkedValues([
      ["habitIncense", "incense"],
      ["habitNoExhaust", "noExhaust"],
      ["habitDrySweep", "drySweep"],
      ["habitRoadFacing", "roadFacing"],
      ["habitHeater", "heaterClosed"],
    ]),
    transitOptions: checkedValues([
      ["optMetro", "metro"],
      ["optCarpool", "carpool"],
      ["optShortErrands", "shortErrands"],
    ]),
  };
}

/**
 * Sync the signal strip, schedule ribbon, and budget card nudge with the active profile.
 * @param {object} profile
 */
export function updateProfileSummary(profile) {
  const size = profile.householdSize >= 6 ? "6+" : String(profile.householdSize);
  const householdSummary = byId("householdSummary");
  if (householdSummary) {
    householdSummary.textContent = profile.householdSize === 1
      ? "1 person, personal plan"
      : size + " people, one shared plan";
  }
  byId("walkSchedule").textContent = (ACTIVITY_NAMES[profile.outdoorActivity] || "Flexible") + " · " + formatSelectedHour(profile.walkTime);

  const [fixedTitle, fixedText] = FIXED_LABELS[profile.fixedCommitment] || FIXED_LABELS.school;
  if (byId("fixedTitle")) byId("fixedTitle").textContent = fixedTitle;
  if (byId("fixedSchedule")) byId("fixedSchedule").textContent = fixedText;
  if (byId("commuteSchedule")) {
    byId("commuteSchedule").textContent = profile.commuteMode === "remote"
      ? "At home · 0 km"
      : (MODE_NAMES[profile.commuteMode] || "Commute") + " · " + profile.commuteKm + " km";
  }

  byId("planStyle").textContent = PLAN_STYLES[profile.budget] || "Practical, low-cost changes";
  byId("budgetNudge").textContent = BUDGET_NUDGES[profile.budget] || BUDGET_NUDGES.zero;
  byId("commuteKm")?.setAttribute("aria-label", "One-way commute distance in kilometres");
}

function makeActionCard(action, impact, planMode = "local", timezone = "UTC") {
  const icons = { routine: "◷", fixed: "⌁", commute: "⌖", home: "⌂" };
  const tones = { routine: "icon-clock", fixed: "icon-route", commute: "icon-route", home: "icon-home" };
  const card = document.createElement("article");
  card.className = "action-card" + (action.category === "routine" ? " action-card-featured" : "");

  const time = document.createElement("div");
  time.className = "action-time";
  const icon = document.createElement("span");
  icon.className = "action-icon " + (tones[action.category] || "icon-route");
  icon.textContent = icons[action.category] || "✦";
  const tag = document.createElement("span");
  tag.textContent = action.tag || action.category.toUpperCase();
  time.append(icon, tag);

  const body = document.createElement("div");
  body.className = "action-body";
  const heading = document.createElement("h4");
  heading.textContent = action.headline;
  const detail = document.createElement("p");
  detail.textContent = action.detail;
  body.append(heading, detail);

  if (Array.isArray(action.steps) && action.steps.length > 0) {
    const stepsList = document.createElement("ul");
    stepsList.className = "action-steps";
    action.steps.forEach((stepText) => {
      const li = document.createElement("li");
      li.textContent = stepText;
      stepsList.append(li);
    });
    body.append(stepsList);
  }

  if (action.tip) {
    const tipBox = document.createElement("p");
    tipBox.className = "action-tip" + (planMode === "gemini" ? " action-tip-gemini" : "");
    const tipPrefix = document.createElement("strong");
    tipPrefix.textContent = planMode === "gemini" ? "✦ Gemini note: " : "Practical note: ";
    tipBox.append(tipPrefix, document.createTextNode(action.tip));
    body.append(tipBox);
  }

  const meta = document.createElement("div");
  meta.className = "action-meta";
  const cost = document.createElement("span");
  cost.className = "meta-tag";
  cost.textContent = action.category === "home" ? "No-cost first" : action.category === "commute" ? "If practical" : "Fits your routine";
  const source = document.createElement("span");
  source.className = "meta-tag meta-muted";
  source.textContent = "Regional forecast";
  meta.append(cost, source);
  if (action.category === "routine" && impact?.bestWindow && impact?.exposurePercent > 0) {
    const best = document.createElement("span");
    best.className = "meta-tag";
    best.textContent = "Best window: " + formatWindowTime(impact.bestWindow.start, timezone) + "–" + formatTime(impact.bestWindow.end, timezone);
    meta.append(best);
  }
  body.append(meta);

  const badge = document.createElement("span");
  badge.className = "action-impact " + (action.category === "fixed" ? "impact-neutral" : action.category === "home" ? "impact-home" : "");
  if (action.category === "routine" && impact?.exposurePercent > 0) {
    badge.textContent = "≈" + impact.exposurePercent + "% LOWER PROXY";
  } else if (action.category === "commute" && impact?.emissionsKg !== null && impact?.emissionsKg !== undefined) {
    badge.textContent = impact.emissionsKg > 0
      ? "≈" + impact.emissionsKg.toFixed(2) + " KG CO₂ SAVED"
      : impact.emissionsKg < 0
        ? "≈" + Math.abs(impact.emissionsKg).toFixed(2) + " KG CO₂ MORE"
        : "NO MODELED DIFFERENCE";
  } else {
    badge.textContent = action.badge || "ACTION";
  }
  card.append(time, body, badge);
  return card;
}

/**
 * Render the outdoor exposure and commute CO2 impact panel.
 * @param {object} impact
 * @param {string} [timezone]
 */
export function renderImpact(impact, timezone = "UTC") {
  const exposure = byId("impactExposure");
  const exposureLabel = byId("impactExposureLabel");
  const carbon = byId("impactCarbon");
  const carbonLabel = byId("impactCarbonLabel");

  if (impact.exposurePercent !== null && impact.exposurePercent > 0) {
    exposure.textContent = String(impact.exposurePercent);
    const unit = document.createElement("small");
    unit.textContent = "%";
    exposure.append(unit);
    exposureLabel.textContent = "lower modeled PM₂.₅ exposure proxy for a 20-min outdoor activity";
  } else {
    exposure.textContent = "—";
    const unit = document.createElement("small");
    unit.textContent = "%";
    exposure.append(unit);
    exposureLabel.textContent = "no lower window found versus your usual time";
  }

  if (impact.emissionsKg !== null) {
    carbon.textContent = impact.emissionsKg.toFixed(2);
    const unit = document.createElement("small");
    unit.textContent = "kg";
    carbon.append(unit);
    carbonLabel.textContent = "kg CO₂ saved (+) or added (−) by switching to bus, one way";
  } else {
    carbon.textContent = "—";
    const unit = document.createElement("small");
    unit.textContent = "kg";
    carbon.append(unit);
    carbonLabel.textContent = impact.emissionsNote.startsWith("Commute estimate unavailable")
      ? "India mode factors are not available for this location"
      : "choose a private motor commute to compare";
  }

  const rangeText = impact.range24h
    ? " Next 24h range: " + impact.range24h.minPm25 + "–" + impact.range24h.maxPm25 + " µg/m³ (peak " + formatWindowTime(impact.range24h.peakTime, timezone) + ")."
    : "";
  byId("impactFoot").textContent = impact.emissionsNote + rangeText + " Outdoor proxy uses a 20-minute outdoor slot and model values; it is not an inhaled dose or health outcome.";
}

/**
 * Render the generated daily plan and sync air/impact sections.
 * @param {object} state
 * @param {object} result
 */
export function renderPlan(state, result) {
  state.plan = result.plan;
  state.impact = result.impact;
  const timezone = (result.air || state.air)?.city?.timezone || "UTC";

  byId("planSummary").textContent = result.plan.summary;
  byId("planIntro").textContent = result.plan.intro;
  const mode = byId("aiMode");
  mode.dataset.mode = result.mode;
  const spark = document.createElement("span");
  spark.className = "ai-spark";
  spark.setAttribute("aria-hidden", "true");
  spark.textContent = "✦";
  mode.replaceChildren(spark, document.createTextNode(result.mode === "gemini" ? "Gemini tailored" : "Local guide"));

  byId("actionList").replaceChildren(...result.plan.actions.map((action) => makeActionCard(action, result.impact, result.mode, timezone)));
  renderImpact(result.impact, timezone);
  if (result.air) renderAir(state, result.air, result.impact.bestWindow, true);
  else updateBestWindow(state.air, result.impact.bestWindow, false);

  if (result.notice) {
    setStatus(result.notice, "ready");
  } else {
    setStatus(result.mode === "gemini" ? "Gemini tailored the language; the calculations stay deterministic." : "Local guide ready. No profile or routine was saved.", "ready");
  }
}

/**
 * Clear stale recommendations when the forecast changes.
 * @param {object} state
 */
export function markPlanStale(state) {
  if (!state.plan) return;
  state.plan = null;
  state.impact = null;
  byId("planSummary").textContent = "Forecast refreshed. Rebuild your day plan.";
  byId("planIntro").textContent = "The previous recommendations were cleared. Build a new plan to compare this updated forecast and household schedule.";
  byId("actionList").replaceChildren();
  byId("impactExposure").replaceChildren(document.createTextNode("—"), Object.assign(document.createElement("small"), { textContent: "%" }));
  byId("impactExposureLabel").textContent = "rebuild the plan to update this estimate";
  byId("impactCarbon").replaceChildren(document.createTextNode("—"), Object.assign(document.createElement("small"), { textContent: "kg" }));
  byId("impactCarbonLabel").textContent = "rebuild the plan to update this estimate";
  byId("impactFoot").textContent = "The forecast changed. Rebuild the plan to recalculate the comparison.";
  byId("refineResult").textContent = "Build a fresh plan before asking a follow-up question.";
  setStatus("Forecast refreshed. Build your day plan to update the recommendations.", "ready");
}
