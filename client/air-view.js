import {
  bestWindowFrom,
  byId,
  formatHour,
  formatTime,
  formatWindowTime,
  localHour,
  numberFormat,
  pmBand,
  scaledHeight,
  usAqiBand,
} from "./formatters.js?v=4";

function renderBars(hourly, timezone) {
  const host = byId("airBars");
  host.replaceChildren();
  const points = hourly.slice(0, 24);
  const maximum = Math.max(1, ...points.map((point) => Number(point.value) || 0));
  let lowestIndex = -1;
  let lowestValue = Infinity;
  const currentIndex = points.reduce((bestIndex, point, index) => {
    if (bestIndex === -1) return index;
    return Math.abs(Date.parse(point.time) - Date.now()) < Math.abs(Date.parse(points[bestIndex].time) - Date.now()) ? index : bestIndex;
  }, -1);
  points.forEach((point, index) => {
    const hour = localHour(point.time, timezone);
    if (hour >= 10 && hour <= 17 && Number(point.value) < lowestValue) {
      lowestValue = Number(point.value);
      lowestIndex = index;
    }
  });
  points.forEach((point, index) => {
    const value = Number(point.value) || 0;
    const bar = document.createElement("span");
    bar.className = "forecast-bar bar-height-" + scaledHeight(value, maximum) + (index === lowestIndex ? " bar-low" : "");
    if (index === currentIndex) bar.classList.add("bar-current");
    bar.setAttribute("aria-hidden", "true");
    host.append(bar);
  });
}

function renderChartTimes(hourly, timezone) {
  const host = document.querySelector(".chart-times");
  host.replaceChildren();
  [0, 6, 12, 18].forEach((index) => {
    const item = document.createElement("span");
    item.textContent = formatHour(hourly[index]?.time || hourly[0]?.time || "", timezone);
    host.append(item);
  });
}

function renderTimeline(hourly, timezone, preferredWindow = undefined) {
  const host = byId("timeline");
  host.replaceChildren();
  const firstFuture = hourly.findIndex((point) => Date.parse(point.time) >= Date.now());
  const rollingDay = firstFuture >= 0 ? hourly.slice(firstFuture, firstFuture + 24) : hourly.slice(0, 24);
  const points = rollingDay.filter((_, index) => index % 2 === 0);
  const maximum = Math.max(1, ...points.map((point) => Number(point.value) || 0));
  const window = preferredWindow === undefined ? bestWindowFrom(hourly, timezone) : preferredWindow;

  points.forEach((point, index) => {
    const slot = document.createElement("div");
    slot.className = "timeline-slot";
    slot.setAttribute("role", "listitem");
    const value = Number(point.value) || 0;
    const top = document.createElement("span");
    top.className = "timeline-value";
    top.textContent = Math.round(value);
    const wrap = document.createElement("span");
    wrap.className = "timeline-bar-wrap";
    const bar = document.createElement("span");
    const slotStart = Date.parse(point.time);
    const slotEnd = Date.parse(points[index + 1]?.time || new Date(slotStart + 2 * 60 * 60 * 1000).toISOString());
    const inWindow = window && slotStart <= Date.parse(window.end) && slotEnd >= Date.parse(window.start);
    bar.className = "timeline-bar level-" + scaledHeight(value, maximum) + (inWindow ? " lower-period" : "");
    bar.setAttribute("aria-hidden", "true");
    wrap.append(bar);
    const hour = document.createElement("span");
    hour.className = "timeline-hour";
    hour.textContent = formatHour(point.time, timezone);
    slot.setAttribute("aria-label", formatHour(point.time, timezone) + ", model PM2.5 " + numberFormat.format(value) + " micrograms per cubic metre");
    slot.append(top, wrap, hour);
    host.append(slot);
  });
}

/**
 * Update the signal strip's best-window summary.
 * @param {object | null} air
 * @param {object | null} window
 * @param {boolean} [allowFallback]
 */
export function updateBestWindow(air, window, allowFallback = true) {
  const timezone = air?.city?.timezone || "UTC";
  const selected = window || (allowFallback && air?.hourly ? bestWindowFrom(air.hourly, timezone) : null);
  if (!selected) {
    byId("bestTimeLabel").textContent = "No clear lower period in this forecast";
    byId("bestTimeDetail").textContent = "Keep flexible outdoor time short while conditions remain elevated.";
    return;
  }
  byId("bestTimeLabel").textContent = "Try " + formatWindowTime(selected.start, timezone) + "–" + formatTime(selected.end, timezone) + " for a flexible activity";
  byId("bestTimeDetail").textContent = "Two-hour modeled mean: " + numberFormat.format(selected.meanPm25 ?? selected.mean) + " µg/m³. Lower forecast, not a safe-air guarantee.";
}

/**
 * Reset the hero air card and timeline to an empty waiting state before live data loads.
 * @param {object} state
 * @param {string} [subtitle]
 */
export function renderEmptyAir(state, subtitle = "Allow location or enter a city") {
  state.air = null;
  byId("cityName").textContent = "Your location";
  byId("cityCountry").textContent = subtitle;
  byId("sourceBadge").textContent = "LIVE MODEL";
  byId("pmValue").textContent = "—";
  const level = byId("pmLevel");
  level.className = "air-level";
  const levelDot = document.createElement("span");
  levelDot.className = "level-dot";
  levelDot.setAttribute("aria-hidden", "true");
  level.replaceChildren(levelDot, document.createTextNode(subtitle));
  if (byId("aqiBadge")) byId("aqiBadge").textContent = "US AQI: —";
  if (byId("pm10Badge")) byId("pm10Badge").textContent = "PM₁₀: —";
  if (byId("airTrend")) byId("airTrend").textContent = "⋯";
  byId("forecastStamp").textContent = "No forecast loaded yet";
  byId("timelineSource").textContent = "CAMS forecast · waiting for location";
  byId("airChart").setAttribute("aria-label", "Hourly PM2.5 forecast chart, waiting for location or city");
  byId("airBars").replaceChildren();
  const timesHost = document.querySelector(".chart-times");
  if (timesHost) {
    timesHost.replaceChildren(...Array.from({ length: 4 }, () => {
      const span = document.createElement("span");
      span.textContent = "—";
      return span;
    }));
  }
  byId("timeline").replaceChildren();
  byId("bestTimeLabel").textContent = "Forecast needed to find a lower window";
  byId("bestTimeDetail").textContent = "Allow location access or enter a city below to load live hourly PM₂.₅.";
}

/**
 * Render live forecast data onto the hero card, chart, and 24h timeline.
 * @param {object} state
 * @param {object} air
 * @param {object | null} [preferredWindow]
 * @param {boolean} [usePlanWindow]
 */
export function renderAir(state, air, preferredWindow = null, usePlanWindow = false) {
  state.air = air;
  const timezone = air.city?.timezone || "UTC";
  const city = air.city?.name || "Selected city";
  byId("cityName").textContent = city;
  byId("cityCountry").textContent = [air.city?.region, air.city?.country].filter(Boolean).join(", ");
  byId("sourceBadge").textContent = "CAMS MODEL";
  byId("pmValue").textContent = numberFormat.format(air.current);

  const band = pmBand(air.current);
  const level = byId("pmLevel");
  level.className = "air-level " + band.className;
  const levelDot = document.createElement("span");
  levelDot.className = "level-dot";
  levelDot.setAttribute("aria-hidden", "true");
  level.replaceChildren(levelDot, document.createTextNode(band.label));

  if (byId("aqiBadge")) {
    byId("aqiBadge").textContent = Number.isFinite(air.currentUsAqi)
      ? "US AQI: " + air.currentUsAqi + " · " + usAqiBand(air.currentUsAqi)
      : "US AQI: —";
  }
  if (byId("pm10Badge")) {
    byId("pm10Badge").textContent = Number.isFinite(air.currentPm10)
      ? "PM₁₀: " + numberFormat.format(air.currentPm10) + " µg/m³"
      : "PM₁₀: —";
  }
  const windowForTrend = preferredWindow || bestWindowFrom(air.hourly, timezone);
  if (byId("airTrend")) {
    const windowMean = windowForTrend ? (windowForTrend.meanPm25 ?? windowForTrend.mean) : null;
    byId("airTrend").textContent = windowMean !== null && windowMean < air.current ? "↘" : "→";
  }

  byId("forecastStamp").textContent = "Retrieved " + formatTime(air.fetchedAt, timezone);
  byId("timelineSource").textContent = "CAMS forecast · regional model grid";
  byId("airChart").setAttribute(
    "aria-label",
    "Regional model PM2.5 forecast for " + city + ". Lower values indicate less modeled particulate pollution. Not a street-level monitor.",
  );
  renderBars(air.hourly, timezone);
  renderChartTimes(air.hourly, timezone);
  renderTimeline(air.hourly, timezone, usePlanWindow ? preferredWindow : undefined);
  updateBestWindow(air, preferredWindow, !usePlanWindow);
}
