/**
 * Musafir Café — Database-Driven Menu Renderer
 * Replaces hardcoded static HTML menu cards with live data from /api/menu.
 * Uses strict DOM APIs (textContent) to prevent XSS from admin-edited fields.
 */
(function () {
  "use strict";

  function isSafeImageUrl(url) {
    if (!url || typeof url !== "string") return false;
    const trimmed = url.trim();
    return (
      trimmed.startsWith("/") ||
      trimmed.startsWith("images/") ||
      /^https?:\/\//i.test(trimmed)
    );
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function buildProductCard(item, variant) {
    const isCarousel = variant === "carousel";
    const card = createEl(
      "article",
      isCarousel
        ? "min-w-[280px] sm:min-w-[320px] max-w-[320px] shrink-0 snap-start bg-surface-container-low rounded-xl overflow-hidden shadow-md flex flex-col justify-between group"
        : "group bg-surface-container-low p-space-md rounded-xl shadow-sm hover:shadow-md transition-all flex flex-col justify-between border border-[#33261c]/60"
    );

    const top = createEl("div", isCarousel ? "flex flex-col" : "flex flex-col gap-space-sm");

    // Image / visual header
    const imgWrap = createEl(
      "div",
      isCarousel
        ? "relative h-44 w-full overflow-hidden bg-surface-container"
        : "relative w-full aspect-[4/3] rounded-lg overflow-hidden bg-surface-container"
    );

    if (isSafeImageUrl(item.image_url)) {
      const img = document.createElement("img");
      img.className = "w-full h-full object-cover group-hover:scale-105 transition-transform duration-500";
      img.alt = item.name;
      img.width = 400;
      img.height = 300;
      img.loading = "lazy";
      img.decoding = "async";
      img.src = item.image_url;
      imgWrap.appendChild(img);
    } else {
      const placeholder = createEl(
        "div",
        "w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#231b15] to-[#140f0c] text-primary/70 p-4 text-center"
      );
      const icon = createEl("span", "material-symbols-outlined text-4xl mb-1", "local_cafe");
      const catLabel = createEl(
        "span",
        "font-label-stamp text-[10px] uppercase tracking-widest text-on-surface-variant",
        item.category_name || "Musafir Café"
      );
      placeholder.appendChild(icon);
      placeholder.appendChild(catLabel);
      imgWrap.appendChild(placeholder);
    }

    if (item.badge) {
      const badge = createEl(
        "span",
        "absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-secondary text-surface font-label-sm text-label-sm uppercase tracking-wider shadow-sm",
        item.badge
      );
      imgWrap.appendChild(badge);
    }
    top.appendChild(imgWrap);

    const body = createEl("div", isCarousel ? "p-space-md flex flex-col gap-space-xs" : "flex flex-col gap-space-xs");

    const titleRow = createEl("div", "flex justify-between items-start gap-2");
    const title = createEl(
      "h3",
      "font-headline-sm text-headline-sm text-primary group-hover:text-secondary transition-colors",
      item.name
    );
    const price = createEl(
      "span",
      "font-title-md text-title-md text-primary font-semibold shrink-0",
      `₹${item.price}`
    );
    titleRow.appendChild(title);
    titleRow.appendChild(price);
    body.appendChild(titleRow);

    if (item.description) {
      body.appendChild(
        createEl("p", "font-body-sm text-body-sm text-on-surface-variant", item.description)
      );
    }

    // Dietary + tags chips
    const chips = createEl("div", "flex flex-wrap gap-1.5 pt-1");
    if (item.dietary_classification && item.dietary_classification !== "none") {
      chips.appendChild(
        createEl(
          "span",
          "px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-label-sm uppercase",
          item.dietary_classification.replace("_", " ")
        )
      );
    }
    if (item.tags) {
      item.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 3)
        .forEach((tag) => {
          chips.appendChild(
            createEl(
              "span",
              "px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm",
              tag
            )
          );
        });
    }
    if (chips.children.length > 0) body.appendChild(chips);
    top.appendChild(body);
    card.appendChild(top);

    // Action slot for MusafirCart (+ ADD / - 1 +)
    const footer = createEl(
      "div",
      isCarousel
        ? "px-space-md pb-space-md pt-space-xs flex items-center justify-between gap-2"
        : "pt-space-md mt-space-sm flex items-center justify-between border-t border-[#33261c]/40"
    );
    footer.appendChild(
      createEl(
        "span",
        "font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant",
        item.category_name || "Freshly Crafted"
      )
    );
    const slot = createEl("div", "musafir-action-slot inline-block");
    slot.setAttribute("data-dish-name", item.name);
    slot.setAttribute("data-dish-price", String(item.price));
    slot.setAttribute("data-dish-category", item.category_name || "Musafir Café");
    slot.setAttribute("data-dish-image", isSafeImageUrl(item.image_url) ? item.image_url : "");
    footer.appendChild(slot);
    card.appendChild(footer);

    return card;
  }

  async function renderContainer(container) {
    const mode = container.getAttribute("data-db-menu");
    const variant = container.getAttribute("data-db-variant") || "grid";
    let url = "/api/menu";
    if (mode === "featured") {
      url = "/api/menu?featured=1";
    } else if (mode && mode !== "all") {
      url = `/api/menu?category=${encodeURIComponent(mode)}`;
    }

    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to load menu");
      const payload = await res.json();
      const items = Array.isArray(payload.data) ? payload.data : [];

      container.textContent = "";
      if (items.length === 0) {
        container.appendChild(
          createEl("p", "text-on-surface-variant col-span-full py-8 text-center", "No items currently available in this category.")
        );
        return;
      }

      const frag = document.createDocumentFragment();
      for (const item of items) {
        frag.appendChild(buildProductCard(item, variant));
      }
      container.appendChild(frag);

      if (window.MusafirCart && typeof window.MusafirCart.updateAllUI === "function") {
        window.MusafirCart.updateAllUI();
      }
    } catch (err) {
      container.textContent = "";
      container.appendChild(
        createEl("p", "text-rose-400 col-span-full py-8 text-center", "Unable to load live menu items right now.")
      );
    }
  }

  function init() {
    const containers = document.querySelectorAll("[data-db-menu]");
    containers.forEach((c) => void renderContainer(c));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
