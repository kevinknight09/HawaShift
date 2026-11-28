import { byId, sameCity, setStatus, toast } from "./formatters.js?v=4";
import { renderAir, renderEmptyAir } from "./air-view.js?v=4";
import { currentProfile, markPlanStale, renderPlan, updateProfileSummary } from "./plan-view.js?v=4";

const FALLBACK_INDIA_LOCATIONS = [
  { name: "New Delhi", region: "Delhi", country: "India" },
  { name: "Mumbai", region: "Maharashtra", country: "India" },
  { name: "Bengaluru", region: "Karnataka", country: "India" },
  { name: "Kolkata", region: "West Bengal", country: "India" },
  { name: "Chennai", region: "Tamil Nadu", country: "India" },
  { name: "Hyderabad", region: "Telangana", country: "India" },
  { name: "Pune", region: "Maharashtra", country: "India" },
  { name: "Ahmedabad", region: "Gujarat", country: "India" },
  { name: "Jaipur", region: "Rajasthan", country: "India" },
  { name: "Lucknow", region: "Uttar Pradesh", country: "India" },
  { name: "Kanpur", region: "Uttar Pradesh", country: "India" },
  { name: "Patna", region: "Bihar", country: "India" },
  { name: "Chandigarh", region: "Chandigarh", country: "India" },
  { name: "Gurugram", region: "Haryana", country: "India" },
  { name: "Varanasi", region: "Uttar Pradesh", country: "India" },
  { name: "Bhopal", region: "Madhya Pradesh", country: "India" },
];

const state = {
  air: null,
  profile: null,
  plan: null,
  impact: null,
  loading: false,
  forecastLoading: false,
};

/**
 * Fetches JSON from an API endpoint and throws a readable error message on failure.
 */
async function getJson(url, options = {}) {
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      (typeof payload?.error === "string" && payload.error) ||
      payload?.error?.message ||
      `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload;
}

/**
 * Loads an hourly air forecast from the backend and updates the Air view.
 */
async function fetchForecast(url, labelText, commit = true, { quietError = false } = {}) {
  if (state.forecastLoading) return null;
  state.forecastLoading = true;
  setStatus(labelText || "Loading live forecast...", "loading");

  try {
    const air = await getJson(url);
    if (commit) {
      const previousCity = state.air?.city?.name;
      if (air?.city?.name && byId("cityInput")) {
        byId("cityInput").value = air.city.name;
      }
      renderAir(state, air);
      if (state.plan && !sameCity(previousCity, air?.city?.name)) {
        markPlanStale(state);
      }
      setStatus(`Loaded live forecast for ${air.city?.name || "your city"}.`, "ready");
    }
    return air;
  } catch (error) {
    if (!quietError) {
      setStatus(error?.message || "Could not load air forecast.", "error");
    }
    return null;
  } finally {
    state.forecastLoading = false;
  }
}

/**
 * Refreshes the forecast for a typed or selected city.
 */
async function refreshAir(city, commit = true) {
  const cleanCity = String(city || "").trim();
  if (!cleanCity) {
    renderEmptyAir(state, "Enter a city name or allow location access.");
    setStatus("Enter a city to check today's air.", "ready");
    return null;
  }
  return fetchForecast(
    `/api/air?city=${encodeURIComponent(cleanCity)}`,
    `Checking live air for ${cleanCity}...`,
    commit,
  );
}

/**
 * Requests the user's current coordinates via the browser Geolocation API.
 */
function getBrowserPosition() {
  if (!("geolocation" in navigator)) {
    return Promise.reject(new Error("Geolocation is not supported in this browser."));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 300000,
    });
  });
}

/**
 * Resolves air quality using device coordinates, falling back cleanly if denied.
 */
async function refreshAirFromLocation({ auto = false } = {}) {
  try {
    if (!auto) setStatus("Detecting your location...", "loading");
    const position = await getBrowserPosition();
    const { latitude, longitude } = position.coords;
    const url = `/api/air?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`;
    return await fetchForecast(url, "Checking live air near you...", true, { quietError: auto });
  } catch (error) {
    if (auto) {
      const existingCity = byId("cityInput")?.value?.trim();
      if (existingCity) {
        return refreshAir(existingCity, true);
      }
      renderEmptyAir(state, "Allow location or enter a city");
      setStatus("Ready. Allow location or pick an Indian city to inspect today's air.", "ready");
      return null;
    }
    setStatus(error?.message || "Location access unavailable. Choose a city manually.", "error");
    toggleManualLocationPanel(true);
    return null;
  }
}

/**
 * Submits the household profile and generates today's personalized shift plan.
 */
async function submitPlan(event) {
  event.preventDefault();
  if (state.loading) return;

  const profile = currentProfile();
  if (!profile.city && state.air?.city?.name) {
    profile.city = state.air.city.name;
    if (byId("cityInput")) byId("cityInput").value = profile.city;
  }
  if (!profile.city) {
    setStatus("Please choose or enter a city first.", "error");
    toggleManualLocationPanel(true);
    byId("cityInput")?.focus();
    return;
  }

  state.loading = true;
  const planButton = byId("planButton");
  if (planButton) planButton.disabled = true;
  updateProfileSummary(profile);

  try {
    let air = state.air;
    if (!air || !sameCity(air.city?.name, profile.city)) {
      air = await refreshAir(profile.city, true);
      if (!air) return;
    }

    setStatus(`Building your HawaShift plan for ${air.city?.name || profile.city}...`, "loading");
    const result = await getJson("/api/plan", {
      method: "POST",
      body: JSON.stringify({
        air,
        profile,
        useGemini: Boolean(byId("aiConsent")?.checked),
      }),
    });
    state.profile = profile;
    renderPlan(state, result);
  } catch (error) {
    setStatus(error?.message || "Could not build plan.", "error");
  } finally {
    state.loading = false;
    if (planButton) planButton.disabled = false;
  }
}

/**
 * Submits a follow-up question to refine the active household plan.
 */
async function submitRefinement(event) {
  event.preventDefault();
  if (state.loading) return;

  const input = byId("refineQuestion");
  const question = input?.value?.trim();
  const refineResult = byId("refineResult");
  if (!state.plan || !state.air) {
    if (refineResult) refineResult.textContent = "Build a plan first, then ask what cannot change today.";
    setStatus("Build a plan before asking a follow-up question.", "error");
    return;
  }
  if (!question) {
    if (refineResult) refineResult.textContent = "Enter a constraint or question about today's plan first.";
    input?.focus();
    return;
  }

  const refineButton = byId("refineButton");
  if (refineButton) refineButton.disabled = true;
  setStatus("Refining your plan...", "loading");

  try {
    const result = await getJson("/api/refine", {
      method: "POST",
      body: JSON.stringify({
        air: state.air,
        plan: state.plan,
        profile: state.profile || currentProfile(),
        question,
        useGemini: Boolean(byId("aiConsent")?.checked),
      }),
    });

    if (refineResult) {
      refineResult.hidden = false;
      refineResult.textContent = result.answer || "Updated guidance above.";
    }
    if (input) input.value = "";
    setStatus("Follow-up answered.", "ready");
  } catch (error) {
    if (refineResult) {
      refineResult.hidden = false;
      refineResult.textContent = error?.message || "Could not refine the plan right now.";
    }
    setStatus(error?.message || "Could not refine plan.", "error");
  } finally {
    if (refineButton) refineButton.disabled = false;
  }
}

/**
 * Copies a shareable community air-shift summary to the clipboard.
 */
async function copyInvite() {
  const city = state.air?.city?.name || byId("cityInput")?.value?.trim() || "our city";
  const avoided = state.impact?.exposurePercent > 0
    ? `${state.impact.exposurePercent}% lower outdoor PM2.5 proxy`
    : "cleaner-window timing";
  const text = `Shifting today's routine in ${city} with HawaShift (${avoided}). Check your city's cleanest hours before stepping out.`;

  try {
    await navigator.clipboard.writeText(text);
    const communityStatus = byId("communityStatus");
    if (communityStatus) {
      communityStatus.textContent = "Summary copied — share it with your family or neighbourhood group.";
    }
    toast("Shift summary copied.");
  } catch {
    toast("Copy is unavailable in this browser context.");
  }
}

/**
 * Toggles visibility of the methodology explanation panel.
 */
function toggleMethod() {
  const button = byId("methodButton");
  const details = byId("methodDetails");
  if (!button || !details) return;
  const isHidden = details.hidden;
  details.hidden = !isHidden;
  button.setAttribute("aria-expanded", String(isHidden));
}

/**
 * Initializes smooth section scrolling and mobile navigation drawer state.
 */
function initializeNavigation() {
  const menuButton = byId("menuButton");
  const nav = document.querySelector(".main-nav");

  if (menuButton && nav) {
    menuButton.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      menuButton.setAttribute("aria-expanded", String(open));
    });
  }

  for (const trigger of document.querySelectorAll("[data-scroll-to]")) {
    trigger.addEventListener("click", (event) => {
      const targetId = trigger.getAttribute("data-scroll-to");
      const target = targetId ? (byId(targetId) || (targetId === "profile" ? byId("profileForm") : null)) : null;
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      if (nav?.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        menuButton?.setAttribute("aria-expanded", "false");
      }
    });
  }
}

/**
 * Opens, closes, or toggles the manual city selection drawer.
 */
function toggleManualLocationPanel(forceOpen) {
  const panel = byId("manualLocationPanel");
  const button = byId("manualLocationBtn");
  if (!panel || !button) return;

  const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : panel.hidden;
  panel.hidden = !shouldOpen;
  button.setAttribute("aria-expanded", String(shouldOpen));
  if (shouldOpen) {
    byId("manualCityInput")?.focus();
  }
}

/**
 * Populates the dropdown and datalist options for major Indian cities.
 */
function renderLocationOptions(locations) {
  const select = byId("majorCitySelect");
  const datalist = byId("majorCitiesList");

  if (select) {
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a major Indian city...";
    const options = locations.map((loc) => {
      const option = document.createElement("option");
      option.value = loc.name;
      option.textContent = loc.region ? `${loc.name}, ${loc.region}` : loc.name;
      return option;
    });
    select.replaceChildren(placeholder, ...options);
  }

  if (datalist) {
    const options = locations.map((loc) => {
      const option = document.createElement("option");
      option.value = loc.name;
      return option;
    });
    datalist.replaceChildren(...options);
  }
}

/**
 * Fetches curated Indian locations from the server with a local fallback list.
 */
async function loadMajorLocations() {
  try {
    const data = await getJson("/api/locations");
    const locations = Array.isArray(data.locations) && data.locations.length
      ? data.locations
      : FALLBACK_INDIA_LOCATIONS;
    renderLocationOptions(locations);
  } catch {
    renderLocationOptions(FALLBACK_INDIA_LOCATIONS);
  }
}

/**
 * Applies a manually chosen city to the form and refreshes its air forecast.
 */
async function selectManualCity(city) {
  const cleanCity = String(city || "").trim();
  if (!cleanCity) return;

  if (byId("cityInput")) byId("cityInput").value = cleanCity;
  if (byId("manualCityInput")) byId("manualCityInput").value = cleanCity;
  if (byId("majorCitySelect")) byId("majorCitySelect").value = cleanCity;

  markPlanStale(state);
  toggleManualLocationPanel(false);
  await refreshAir(cleanCity, true);
}

/**
 * Wires event listeners and bootstraps initial location and air data on load.
 */
function initialize() {
  initializeNavigation();
  loadMajorLocations();

  byId("profileForm")?.addEventListener("submit", submitPlan);
  byId("profileForm")?.addEventListener("input", () => {
    updateProfileSummary(currentProfile());
    markPlanStale(state);
  });
  byId("profileForm")?.addEventListener("change", () => {
    updateProfileSummary(currentProfile());
    markPlanStale(state);
  });
  byId("cityInput")?.addEventListener("change", () => {
    const city = byId("cityInput")?.value?.trim();
    if (city && !sameCity(city, state.air?.city?.name)) {
      refreshAir(city, true);
    }
  });

  byId("refreshAir")?.addEventListener("click", () => {
    refreshAir(byId("cityInput")?.value?.trim(), true);
  });
  byId("useLocation")?.addEventListener("click", () => {
    refreshAirFromLocation({ auto: false });
  });
  byId("manualLocationBtn")?.addEventListener("click", () => {
    toggleManualLocationPanel();
  });
  byId("manualCityForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    selectManualCity(byId("manualCityInput")?.value);
  });
  byId("majorCitySelect")?.addEventListener("change", (event) => {
    if (event.target.value) selectManualCity(event.target.value);
  });

  byId("refineForm")?.addEventListener("submit", submitRefinement);
  byId("copyPledge")?.addEventListener("click", copyInvite);
  byId("methodButton")?.addEventListener("click", toggleMethod);

  updateProfileSummary(currentProfile());
  refreshAirFromLocation({ auto: true });
}

initialize();
