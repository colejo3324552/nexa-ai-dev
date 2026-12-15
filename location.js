
(() => {
  "use strict";

  const STORAGE_KEY = "nexa_shared_location";
  const ATTEMPT_KEY = "nexa_location_attempted";

  // Request location once per browser session.
  // The browser controls whether its native permission popup appears.
  function requestLocation() {
    if (!("geolocation" in navigator)) return;

    if (sessionStorage.getItem(STORAGE_KEY)) return;
    if (sessionStorage.getItem(ATTEMPT_KEY)) return;

    sessionStorage.setItem(ATTEMPT_KEY, "true");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude =
          Math.round(position.coords.latitude * 100) / 100;

        const longitude =
          Math.round(position.coords.longitude * 100) / 100;

        sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            latitude,
            longitude
          })
        );

        console.log("NEXA location available.");
      },
      (error) => {
        console.log("NEXA location unavailable:", error.message);
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000
      }
    );
  }

  // Request location after the page loads.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", requestLocation);
  } else {
    requestLocation();
  }

  // Only attach coordinates to weather-related requests.
  const originalFetch = window.fetch.bind(window);

  function isWeatherRequest(messages) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return false;
    }

    const latest = messages[messages.length - 1];

    if (!latest || latest.role !== "user") {
      return false;
    }

    const latestText = String(latest.content || "").toLowerCase();

    const weatherWords =
      /\b(weather|forecast|temperature|snowfall|snow|rain|storms?|wind|humidity|precipitation|tornado|sunrise|sunset)\b/i;

    if (weatherWords.test(latestText)) {
      return true;
    }

    // Allow short follow-ups to inherit the previous weather context.
    const followUps =
      /\b(what about|how about|tomorrow|tonight|today|this week|next week|the weekend|later|there|then|and tomorrow)\b/i;

    if (!followUps.test(latestText)) {
      return false;
    }

    const previousMessages = messages
      .slice(-8, -1)
      .filter(message => message && message.role === "user");

    return previousMessages.some(message =>
      weatherWords.test(String(message.content || ""))
    );
  }

  window.fetch = async function(resource, options = {}) {
    const requestUrl =
      typeof resource === "string"
        ? resource
        : resource instanceof URL
          ? resource.href
          : resource && resource.url
            ? resource.url
            : "";

    // Only intercept requests to the NEXA Cloudflare Worker.
    if (!requestUrl.includes("nexa-ai.coleyfenny.workers.dev")) {
      return originalFetch(resource, options);
    }

    if (!options || options.method?.toUpperCase() !== "POST") {
      return originalFetch(resource, options);
    }

    let body;

    try {
      body = JSON.parse(options.body);
    } catch {
      return originalFetch(resource, options);
    }

    if (!isWeatherRequest(body.messages)) {
      return originalFetch(resource, options);
    }

    let savedLocation = null;

    try {
      savedLocation = JSON.parse(
        sessionStorage.getItem(STORAGE_KEY)
      );
    } catch {
      savedLocation = null;
    }

    if (
      !savedLocation ||
      typeof savedLocation.latitude !== "number" ||
      typeof savedLocation.longitude !== "number"
    ) {
      return originalFetch(resource, options);
    }

    const updatedBody = {
      ...body,
      location: savedLocation
    };

    const updatedOptions = {
      ...options,
      body: JSON.stringify(updatedBody)
    };

    return originalFetch(resource, updatedOptions);
  };
})();
