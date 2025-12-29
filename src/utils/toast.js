// src/utils/toast.js

function normalizeType(type) {
  const t = String(type || "info").toLowerCase();
  return ["success", "error", "warn", "info", "pending"].includes(t) ? t : "info";
}

export function showToast(message, type = "info", ttl = 3500) {
  const host = document.getElementById("toast-host");
  if (!host) return;

  const el = document.createElement("div");
  const finalType = normalizeType(type === "pending" ? "info" : type); // pending -> style info
  el.className = `toast toast--${finalType}`;
  el.textContent = String(message ?? "");

  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add("is-visible"));

  const life = Number.isFinite(ttl) ? Math.max(800, ttl) : 3500;
  window.setTimeout(() => {
    el.classList.remove("is-visible");
    window.setTimeout(() => el.remove(), 220);
  }, life);
}

export function installToastApi() {
  window.__TOAST = {
    show: ({ message, type, ttl } = {}) => showToast(message, type, ttl),
    showToast,
  };
}
