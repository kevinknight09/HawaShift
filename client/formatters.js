export const byId = (id) => document.getElementById(id);
export const numberFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

/**
 * Format an ISO timestamp as local HH:MM in the selected city's timezone.
 * @param {string} value
 * @param {string} [timezone]
 * @returns {string}
 */
export function formatTime(value, timezone = "UTC") {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "later";
  return new Intl.DateTimeFormat("en-IN", { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(date);
}

/**
 * Format an ISO timestamp as a short hour label in the selected city's timezone.
 * @param {string} value
 * @param {string} [timezone]
 * @returns {string}
 */
export function formatHour(value, timezone = "UTC") {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", { timeZone: timezone, hour: "numeric" }).format(date);
}

/**
 * Format an integer hour (0-23) for display in the schedule ribbon.
 * @param {number} hour
 * @returns {string}
 */
export function formatSelectedHour(hour) {
  const date = new Date(Date.UTC(2000, 0, 1, Number(hour)));
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", hour: "numeric" }).format(date);
}

/**
 * Format an ISO timestamp relative to today/tomorrow in the selected city's timezone.
 * @param {string} value
 * @param {string} [timezone]
 * @returns {string}
 */
export function formatWindowTime(value, timezone = "UTC") {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return formatTime(value, timezone);
  const dateKey = (item) => new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(item);
  const difference = (Date.parse(dateKey(date) + "T00:00:00Z") - Date.parse(dateKey(new Date()) + "T00:00:00Z")) / 86400000;
  const time = formatTime(value, timezone);
  if (difference === 0) return "today at " + time;
  if (difference === 1) return "tomorrow at " + time;
  return new Intl.DateTimeFormat("en-IN", { timeZone: timezone, weekday: "short", hour: "numeric", minute: "2-digit" }).format(date);
}

/**
 * Extract the 0-23 local hour for an ISO timestamp in a given timezone.
 * @param {string} value
 * @param {string} [timezone]
 * @returns {number}
 */
export function localHour(value, timezone = "UTC") {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return NaN;
  try {
    const hour = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone, hour: "2-digit", hourCycle: "h23",
    }).formatToParts(date).find((part) => part.type === "hour")?.value;
    return Number(hour);
  } catch {
    return date.getUTCHours();
  }
}

/**
 * Update the form status message and visual state.
 * @param {string} text
 * @param {string} [mode]
 */
export function setStatus(text, mode) {
  const status = byId("planStatus");
  status.textContent = text;
  status.dataset.state = mode || "ready";
}

/**
 * Show a temporary toast notification.
 * @param {string} message
 */
export function toast(message) {
  const node = byId("toast");
  node.textContent = message;
  node.classList.add("visible");
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => node.classList.remove("visible"), 3100);
}

/**
 * Case-insensitive trimmed city-name comparison.
 * @param {string} first
 * @param {string} second
 * @returns {boolean}
 */
export function sameCity(first, second) {
  return String(first || "").trim().toLocaleLowerCase() === String(second || "").trim().toLocaleLowerCase();
}

/**
 * Map modeled PM2.5 concentration to descriptive UI label and style class.
 * @param {number} value
 * @returns {{ label: string, className: string }}
 */
export function pmBand(value) {
  if (value < 20) return { label: "Lower model value", className: "level-lower" };
  if (value < 40) return { label: "Moderate model value", className: "level-moderate" };
  if (value < 80) return { label: "Elevated model value", className: "level-elevated" };
  if (value < 130) return { label: "High model value", className: "level-high" };
  return { label: "Very high model value", className: "level-very-high" };
}

/**
 * Map US EPA AQI value to its standard category label.
 * @param {number} aqi
 * @returns {string}
 */
export function usAqiBand(aqi) {
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Sensitive";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very unhealthy";
  return "Hazardous";
}

/**
 * Map a concentration value to a 1-10 bar height bucket.
 * @param {number} value
 * @param {number} maximum
 * @returns {number}
 */
export function scaledHeight(value, maximum) {
  return Math.max(1, Math.min(10, Math.round((value / Math.max(maximum, 1)) * 9) + 1));
}

/**
 * Find the lowest 2-hour daytime window (10:00-17:00) in an hourly forecast array.
 * @param {Array<{ time: string, value: number }>} hourly
 * @param {string} [timezone]
 * @returns {{ start: string, end: string, mean: number } | null}
 */
export function bestWindowFrom(hourly, timezone = "UTC") {
  if (!Array.isArray(hourly) || hourly.length < 2) return null;
  const daytime = hourly.map((point) => ({
    time: point.time,
    value: Number(point.value),
    hour: localHour(point.time, timezone),
    timestamp: Date.parse(point.time),
  })).filter((point) => Number.isFinite(point.value) && Number.isFinite(point.timestamp) && point.timestamp >= Date.now() && point.hour >= 10 && point.hour <= 17);

  let best = null;
  const oneHour = 60 * 60 * 1000;
  for (let index = 0; index < daytime.length - 2; index += 1) {
    const current = daytime[index];
    const next = daytime[index + 1];
    const third = daytime[index + 2];
    if (Date.parse(next.time) - Date.parse(current.time) > oneHour + 1000 || Date.parse(third.time) - Date.parse(next.time) > oneHour + 1000) continue;
    const mean = (current.value + next.value + third.value) / 3;
    if (!best || mean < best.mean) best = { start: current.time, end: third.time, mean };
  }
  return best;
}
