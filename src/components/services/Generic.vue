<template>
  <div>
    <div class="card" :style="`background-color:${item.background};`">
      <a
        :href="computedHref"
        :target="item.target"
        rel="noreferrer"
        :aria-disabled="isAjax && ajaxRunning ? 'true' : null"
        @click="onClick"
      >
        <div class="card-content">
          <div :class="mediaClass">
            <slot name="icon">
              <div v-if="item.logo" class="media-left">
                <figure class="image is-48x48">
                  <img :src="item.logo" :alt="`${item.name} logo`" />
                </figure>
              </div>
              <div v-if="item.icon" class="media-left">
                <figure class="image is-48x48">
                  <i style="font-size: 32px" :class="['fa-fw', item.icon]"></i>
                </figure>
              </div>
            </slot>
            <div class="media-content">
              <slot name="content">
                <p class="title">{{ item.name }}</p>
                <p v-if="item.quick" class="quicklinks">
                  <a
                    v-for="(link, linkIndex) in item.quick"
                    :key="linkIndex"
                    :style="`background-color:${link.color};`"
                    :href="link.url"
                    :target="link.target"
                    rel="noreferrer"
                  >
                    <span v-if="link.icon"
                      ><i
                        style="font-size: 12px"
                        :class="['fa-fw', link.icon]"
                      ></i
                    ></span>
                    {{ link.name }}
                  </a>
                </p>
                <p v-if="item.subtitle" class="subtitle">
                  {{ item.subtitle }}
                </p>
              </slot>
            </div>
            <slot name="indicator" class="indicator"></slot>
          </div>
          <div v-if="item.tag" class="tag" :class="item.tagstyle">
            <strong class="tag-text">#{{ item.tag }}</strong>
          </div>
        </div>
      </a>
    </div>
  </div>
</template>

<script>
/** Mini helper: get nested field "a.b.c" */
function getPath(obj, path) {
  if (!obj || !path) return undefined;
  const parts = String(path).split(".").map((p) => p.trim()).filter(Boolean);
  let cur = obj;
  for (const p of parts) {
    if (cur && typeof cur === "object" && p in cur) cur = cur[p];
    else return undefined;
  }
  return cur;
}

function normalize(v) {
  return String(v ?? "").toLowerCase().trim();
}

function statusFromHttp(code) {
  return code >= 200 && code < 300 ? "success" : "error";
}

function resolveStatus(payload, toastCfg, httpStatus) {
  const mode = normalize(toastCfg?.statusMode || "http");
  if (mode !== "field") return statusFromHttp(httpStatus);

  const field = toastCfg?.statusField || "status";
  const raw = normalize(getPath(payload, field));
  if (!raw) return statusFromHttp(httpStatus);

  const map = toastCfg?.statusMap || {};
  const inList = (arr) => Array.isArray(arr) && arr.map(normalize).includes(raw);

  if (inList(map.success)) return "success";
  if (inList(map.error)) return "error";
  if (inList(map.pending)) return "pending";

  return statusFromHttp(httpStatus);
}

function resolveMessage(payload, toastCfg, status, httpStatus) {
  const field = toastCfg?.messageField;
  const value = field ? getPath(payload, field) : undefined;
  if (typeof value === "string" && value.trim()) return value.trim();

  const fb = toastCfg?.fallback || {};
  if (typeof fb?.[status] === "string" && fb[status].trim()) return fb[status].trim();

  if (status === "success") return "OK ✅";
  if (status === "pending") return "En cours…";
  return `Erreur (HTTP ${httpStatus})`;
}

function ttlFor(toastCfg, status) {
  const ttl = toastCfg?.ttl || {};
  const v = ttl?.[status];
  if (Number.isFinite(v)) return v;
  if (status === "success") return 3000;
  if (status === "pending") return 2000;
  return 6000;
}

function showToast(message, type, ttl) {
  // on s’appuie sur l’API globale si dispo, sinon no-op
  if (window.__TOAST?.showToast) {
    window.__TOAST.showToast(message, type, ttl);
  } else if (window.__TOAST?.show) {
    window.__TOAST.show({ message, type, ttl });
  }
}

export default {
  name: "Generic",
  props: {
    item: Object,
  },
  data() {
    return {
      ajaxRunning: false,
    };
  },
  computed: {
    mediaClass: function () {
      return { media: true, "no-subtitle": !this.item.subtitle };
    },
    isAjax() {
      return normalize(this.item?.type) === "ajax";
    },
    computedHref() {
      // ⚠️ En mode AJAX, on neutralise la navigation
      return this.isAjax ? "#" : (this.item?.url || "");
    },
  },
  methods: {
    async onClick(e) {
      if (!this.isAjax) return; // comportement existant intact
      e.preventDefault();
      e.stopPropagation();

      if (this.ajaxRunning) return;
      this.ajaxRunning = true;

      const toastCfg = this.item?.toast || {};
      const pendingMsg = this.item?.pendingMessage || toastCfg?.pendingMessage;
      if (pendingMsg) showToast(pendingMsg, "pending", ttlFor(toastCfg, "pending"));

      const endpoint = this.item?.endpoint || this.item?.url;
      const method = String(this.item?.method || "POST").toUpperCase();
      const timeoutMs = Number(this.item?.timeout || 4000);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetch(endpoint, {
          method,
          credentials: "include",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        let payload = null;
        try {
          payload = await res.json();
        } catch (_) {}

        const status = payload
          ? resolveStatus(payload, toastCfg, res.status)
          : statusFromHttp(res.status);

        const msg = payload
          ? resolveMessage(payload, toastCfg, status, res.status)
          : (status === "success" ? "OK ✅" : `Erreur (HTTP ${res.status})`);

        // pending côté réponse = rare, mais supporté
        const toastType = status === "pending" ? "info" : status;
        showToast(msg, toastType, ttlFor(toastCfg, status));
      } catch (err) {
        if (err?.name === "AbortError") {
          showToast("Timeout — réseau lent ?", "warn", 6000);
        } else {
          showToast("Erreur réseau — impossible de joindre l’API", "error", 6000);
        }
      } finally {
        clearTimeout(timer);
        this.ajaxRunning = false;
      }
    },
  },
};
</script>

<style scoped lang="scss">
.media-left {
  .image {
    display: flex;
    align-items: center;
  }

  img {
    max-height: 100%;
    object-fit: contain;
  }
}

a[href=""] {
  pointer-events: none;
  cursor: default;
}

.quicklinks {
  float: right;
  a {
    font-size: 0.75rem;
    padding: 3px 6px;
    margin-left: 6px;
    border-radius: 100px;
    background-color: var(--background);
    z-index: 9999;
    pointer-events: all;
  }
}
</style>
