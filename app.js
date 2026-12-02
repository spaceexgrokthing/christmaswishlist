(() => {
  "use strict";

  const STORAGE_KEY = "christmas-list-items-v1";
  const CACHE_KEY = "christmas-list-discovery-v1";
  const CACHE_TTL = 60 * 60 * 1000;
  const managementRoute = new URLSearchParams(window.location.search).get("manage") === "1";
  const categories = ["Technology", "Gaming", "Clothing", "Accessories", "Entertainment", "Miscellaneous"];
  const priorities = {
    "must-have": "Must Have",
    "really-want": "Really Want",
    "would-love": "Would Be Nice",
  };
  const byId = (id) => document.getElementById(id);
  const grid = byId("gift-grid");
  const modal = byId("gift-dialog");
  const form = byId("gift-form");
  const categoryList = byId("category-list");
  const discoveryResults = byId("discovery-results");
  let gifts = [];
  let activeCategory = "All";
  let editingId = null;
  let managing = false;
  let discoveryNote = "";
  let toastTimer;

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function validGift(item) {
    return item && typeof item === "object"
      && typeof item.title === "string" && item.title.trim().length > 0
      && typeof item.category === "string"
      && typeof item.currency === "string" && /^[A-Z]{3}$/.test(item.currency)
      && (item.price === null || (typeof item.price === "number" && Number.isFinite(item.price) && item.price >= 0))
      && typeof item.description === "string"
      && typeof item.imageUrl === "string"
      && typeof item.productUrl === "string"
      && (item.retailerUrl === undefined || typeof item.retailerUrl === "string")
      && ["must-have", "really-want", "would-love"].includes(item.priority)
      && typeof item.featured === "boolean";
  }

  function validateList(value) {
    if (!Array.isArray(value) || value.some((gift) => !validGift(gift))) {
      throw new Error("The wishlist file has an invalid format. No changes were imported.");
    }
    return value.map((gift) => ({
      ...gift,
      id: String(gift.id || crypto.randomUUID()),
      retailerUrl: typeof gift.retailerUrl === "string" ? gift.retailerUrl : "",
    }));
  }

  function loadSavedList() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return null;
    return validateList(JSON.parse(stored));
  }

  function persist(message = "Changes saved on this device.") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(gifts));
      showToast(message);
      render();
      return true;
    } catch (error) {
      showToast(error instanceof Error ? `Could not save this device's list: ${error.message}` : "Could not save changes on this device.");
      return false;
    }
  }

  function showToast(message) {
    const toast = byId("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3200);
  }

  function updateCountdown() {
    const now = new Date();
    let christmas = new Date(now.getFullYear(), 11, 25, 23, 59, 59);
    if (christmas <= now) christmas = new Date(now.getFullYear() + 1, 11, 25, 23, 59, 59);
    byId("countdown-days").textContent = String(Math.ceil((christmas.getTime() - now.getTime()) / 86400000));
  }

  function formatPrice(gift) {
    if (gift.price === null || gift.price === undefined) return "";
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: gift.currency || "USD",
        maximumFractionDigits: 2,
      }).format(gift.price);
    } catch {
      return `${gift.currency} ${gift.price}`;
    }
  }

  function priorityLabel(priority) {
    if (!priority || priority === "would-love") return "";
    return priorities[priority] || "";
  }

  function safeLink(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function renderCategories() {
    const counts = new Map();
    gifts.forEach((gift) => counts.set(gift.category, (counts.get(gift.category) || 0) + 1));
    const used = [...new Set([...categories.filter((category) => counts.has(category)), ...counts.keys()])];
    const buttons = ["All", ...used];
    categoryList.replaceChildren();
    buttons.forEach((category) => {
      const button = make("button", `category-button${activeCategory === category ? " active" : ""}`);
      button.type = "button";
      button.setAttribute("aria-pressed", String(activeCategory === category));
      button.append(document.createTextNode(category));
      if (category !== "All") {
        button.append(make("span", "category-count", String(counts.get(category) || 0)));
      }
      button.addEventListener("click", () => {
        activeCategory = category;
        render();
      });
      categoryList.append(button);
    });

    const datalist = byId("category-options");
    datalist.replaceChildren(...[...new Set([...categories, ...counts.keys()])].map((category) => {
      const option = document.createElement("option");
      option.value = category;
      return option;
    }));
  }

  function visibleGifts() {
    const query = byId("search-input").value.trim().toLocaleLowerCase();
    const filtered = gifts
      .filter((gift) => activeCategory === "All" || gift.category === activeCategory)
      .filter((gift) => !query || [gift.title, gift.description, gift.category, gift.retailer || ""].join(" ").toLocaleLowerCase().includes(query));
    const priority = { "must-have": 0, "really-want": 1, "would-love": 2 };
    const sort = byId("sort-select").value;
    filtered.sort((a, b) => {
      if (sort === "name") return a.title.localeCompare(b.title);
      if (sort === "price-low") return (a.price ?? Infinity) - (b.price ?? Infinity);
      if (sort === "price-high") return (b.price ?? -1) - (a.price ?? -1);
      return priority[a.priority] - priority[b.priority] || Number(b.featured) - Number(a.featured) || gifts.indexOf(a) - gifts.indexOf(b);
    });
    return filtered;
  }

  function createCard(gift) {
    const card = make("article", "gift-card");
    const productLink = safeLink(gift.productUrl);
    const retailerLink = safeLink(gift.retailerUrl);
    const cardLink = productLink || retailerLink;
    if (cardLink) card.classList.add("gift-card-clickable");
    const imageWrap = make("div", "product-image-wrap");
    if (gift.imageUrl) {
      const image = make("img", "product-image");
      image.src = gift.imageUrl;
      image.alt = gift.title;
      image.loading = "lazy";
      image.addEventListener("error", () => {
        image.replaceWith(makePlaceholder());
      }, { once: true });
      imageWrap.append(image);
    } else {
      imageWrap.append(makePlaceholder());
    }
    if (gift.featured) imageWrap.append(make("span", "priority-badge", "Featured"));
    else if (priorityLabel(gift.priority)) {
      const badge = make("span", `priority-badge ${gift.priority}`, priorityLabel(gift.priority));
      imageWrap.append(badge);
    }
    if (managing) {
      const edit = make("button", "edit-card-button", "✎");
      edit.type = "button";
      edit.setAttribute("aria-label", `Edit ${gift.title}`);
      edit.addEventListener("click", () => openEditor(gift));
      imageWrap.append(edit);
    }
    card.append(imageWrap);

    const body = make("div", "gift-card-body");
    const title = make("h2", "gift-title", gift.title);
    title.title = gift.title;
    body.append(title);
    const description = make("p", "gift-description", gift.description || "");
    body.append(description);
    const meta = make("div", "gift-meta");
    meta.append(make("span", "gift-category", gift.category || "Miscellaneous"));
    const price = make("span", "gift-price", formatPrice(gift));
    meta.append(price);
    body.append(meta);
    card.append(body);

    const footer = make("div", "gift-card-footer");
    if (cardLink) {
      const retailerAnchor = make("a", "product-link", gift.retailer || (productLink ? "View gift" : "Retailer"));
      retailerAnchor.href = cardLink;
      retailerAnchor.target = "_blank";
      retailerAnchor.rel = "noopener noreferrer";
      retailerAnchor.setAttribute("aria-label", productLink
        ? `View ${gift.title}${gift.retailer ? ` at ${gift.retailer}` : ""}`
        : `Visit ${gift.retailer || "retailer"} to find ${gift.title}`);
      retailerAnchor.append(makeExternalIcon());
      footer.append(retailerAnchor);
    } else if (gift.retailer) {
      footer.append(make("span", managing ? "no-product-link" : "retailer-label",
        managing ? `${gift.retailer} · add links` : gift.retailer));
    } else if (managing) {
      footer.append(make("span", "no-product-link", "Add a product link"));
    }
    card.append(footer);
    if (cardLink) {
      const anchor = make("a", "gift-card-link-overlay");
      anchor.href = cardLink;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.setAttribute("aria-label", productLink
        ? `View ${gift.title}${gift.retailer ? ` at ${gift.retailer}` : ""}`
        : `Visit ${gift.retailer || "retailer"} to find ${gift.title}`);
      card.append(anchor);
    }
    return card;
  }

  function makeExternalIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "external-mark");
    svg.setAttribute("viewBox", "0 0 12 12");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M7 1h4v4M10.75 1.25 5.5 6.5M9 6.5v3.75a.75.75 0 0 1-.75.75h-7A.75.75 0 0 1 .5 10.25v-7a.75.75 0 0 1 .75-.75H5");
    svg.append(path);
    return svg;
  }

  function makePlaceholder() {
    const placeholder = make("div", "image-placeholder");
    placeholder.setAttribute("role", "img");
    placeholder.setAttribute("aria-label", "Product image not available");
    placeholder.append(make("span", "placeholder-icon", "✳"));
    placeholder.append(make("span", "placeholder-caption", "A little surprise"));
    return placeholder;
  }

  function render() {
    renderCategories();
    const visible = visibleGifts();
    grid.replaceChildren(...visible.map(createCard));
    byId("gift-count").textContent = `${visible.length} ${visible.length === 1 ? "gift" : "gifts"}`;
    const priced = gifts.filter((gift) => typeof gift.price === "number");
    const sameCurrency = priced.length > 0 && priced.every((gift) => gift.currency === priced[0].currency);
    byId("known-total").textContent = sameCurrency
      ? `Known total · ${formatPrice({ price: priced.reduce((sum, gift) => sum + gift.price, 0), currency: priced[0].currency })}`
      : "";
    const empty = visible.length === 0;
    byId("empty-state").hidden = !empty;
    byId("empty-title").textContent = gifts.length ? "No gifts found." : "Your list is still a little blank.";
    byId("empty-copy").textContent = gifts.length
      ? "Try a different search or category."
      : "Open the menu to add your first gift.";
    byId("empty-add").hidden = !managing || gifts.length > 0;
    byId("add-button").hidden = !managing;
  }

  function openEditor(gift) {
    editingId = gift?.id ?? null;
    form.reset();
    byId("gift-name").value = gift?.title ?? "";
    byId("gift-description").value = gift?.description ?? "";
    byId("gift-category").value = gift?.category ?? "Miscellaneous";
    byId("gift-priority").value = gift?.priority ?? "would-love";
    byId("gift-price").value = gift?.price ?? "";
    byId("gift-currency").value = gift?.currency ?? "USD";
    byId("gift-image").value = gift?.imageUrl ?? "";
    byId("gift-url").value = gift?.productUrl ?? "";
    byId("gift-retailer").value = gift?.retailer ?? "";
    byId("gift-retailer-url").value = gift?.retailerUrl ?? "";
    byId("gift-featured").checked = Boolean(gift?.featured);
    byId("dialog-title").textContent = gift ? "Edit this gift" : "Add a little wish";
    byId("save-button").textContent = gift ? "Save changes" : "Add to my list";
    byId("delete-button").hidden = !gift;
    byId("form-error").hidden = true;
    byId("discovery-query").value = gift?.title ?? "";
    byId("discovery-message").hidden = true;
    byId("discovery-results").replaceChildren();
    modal.showModal();
    byId("gift-name").focus();
  }

  function closeEditor() {
    if (modal.open) modal.close();
  }

  function handleSave(event) {
    event.preventDefault();
    const title = byId("gift-name").value.trim();
    const rawPrice = byId("gift-price").value;
    const price = rawPrice === "" ? null : Number(rawPrice);
    const imageUrl = byId("gift-image").value.trim();
    const productUrl = byId("gift-url").value.trim();
    const retailerUrl = byId("gift-retailer-url").value.trim();
    if (!title) return showFormError("Add a name for this gift.");
    if (price !== null && (!Number.isFinite(price) || price < 0)) return showFormError("Enter a valid non-negative price.");
    if (imageUrl && !safeLink(imageUrl)) return showFormError("The image must use a valid HTTP or HTTPS URL.");
    if (productUrl && !safeLink(productUrl)) return showFormError("The product link must use a valid HTTP or HTTPS URL.");
    if (retailerUrl && !safeLink(retailerUrl)) return showFormError("The retailer website must use a valid HTTP or HTTPS URL.");

    const gift = {
      id: editingId || crypto.randomUUID(),
      title,
      description: byId("gift-description").value.trim(),
      category: byId("gift-category").value.trim() || "Miscellaneous",
      priority: byId("gift-priority").value,
      price,
      currency: byId("gift-currency").value,
      imageUrl,
      productUrl,
      retailerUrl,
      retailer: retailerFromUrl(productUrl) || byId("gift-retailer").value.trim(),
      featured: byId("gift-featured").checked,
    };
    if (gift.featured) gifts = gifts.map((item) => ({ ...item, featured: false }));
    if (editingId) gifts = gifts.map((item) => item.id === editingId ? gift : item);
    else gifts.unshift(gift);

    if (persist(editingId ? "Gift updated." : "Gift added to your list.")) closeEditor();
  }

  function showFormError(message) {
    const error = byId("form-error");
    error.textContent = message;
    error.hidden = false;
  }

  function retailerFromUrl(value) {
    if (!value) return "";
    try {
      return new URL(value).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }

  function deleteGift() {
    const gift = gifts.find((item) => item.id === editingId);
    if (!gift || !window.confirm(`Remove "${gift.title}" from this wishlist?`)) return;
    gifts = gifts.filter((item) => item.id !== editingId);
    if (persist("Gift removed from your list.")) closeEditor();
  }

  function exportList() {
    const contents = JSON.stringify(gifts, null, 2);
    const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "wishlist.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("List exported. Replace wishlist.json on your host to publish changes.");
  }

  async function importList(file) {
    try {
      const imported = validateList(JSON.parse(await file.text()));
      if (!window.confirm(`Replace this device's list with ${imported.length} imported gifts?`)) return;
      gifts = imported;
      activeCategory = "All";
      if (persist("Wishlist imported successfully.")) byId("import-input").value = "";
    } catch (error) {
      showToast(error instanceof Error ? error.message : "The wishlist file could not be imported.");
    }
  }

  function normalize(value) {
    return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(/\s+/).filter(Boolean);
  }

  function matchScore(query, candidate) {
    const queryWords = [...new Set(normalize(query))];
    const candidateWords = new Set(normalize(candidate));
    if (!queryWords.length) return 0;
    const overlap = queryWords.filter((word) => candidateWords.has(word)).length / queryWords.length;
    const phrase = normalize(candidate).join(" ").includes(normalize(query).join(" "));
    return Math.min(1, overlap * .7 + (phrase ? .3 : 0));
  }

  function getDiscoveryCache(query) {
    try {
      const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
      const entry = cache[query];
      return entry && Date.now() - entry.savedAt < CACHE_TTL ? entry.results : null;
    } catch {
      return null;
    }
  }

  function saveDiscoveryCache(query, results) {
    try {
      const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
      cache[query] = { savedAt: Date.now(), results };
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      showToast("Product lookup worked, but its local cache could not be saved.");
    }
  }

  async function searchBooks(query, signal) {
    const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=8&printType=books`, { signal });
    if (!response.ok) throw new Error("Google Books is unavailable.");
    const data = await response.json();
    return (data.items || []).map((book) => {
      const volume = book.volumeInfo || {};
      const sale = book.saleInfo || {};
      const price = sale.retailPrice || sale.listPrice;
      const title = [volume.title, volume.subtitle].filter(Boolean).join(": ");
      const details = [volume.authors?.join(", "), ...(volume.categories || [])].filter(Boolean).join(" · ");
      return {
        title,
        description: [volume.description || "", volume.authors?.length ? `By ${volume.authors.join(", ")}` : ""].filter(Boolean).join("\n\n").slice(0, 900),
        imageUrl: (volume.imageLinks?.thumbnail || volume.imageLinks?.smallThumbnail || "").replace(/^http:/, "https:"),
        price: price?.amount ?? null,
        currency: price?.currencyCode || "USD",
        productUrl: sale.buyLink || "",
        category: volume.categories?.[0]?.split("/")[0] || "Entertainment",
        retailer: sale.buyLink ? "Google Books" : "",
        source: "Google Books",
        detail: details || "Book",
      };
    }).filter((result) => result.title);
  }

  async function searchITunes(query, signal) {
    const response = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&limit=8&media=all`, { signal });
    if (!response.ok) throw new Error("iTunes Store search is unavailable.");
    const data = await response.json();
    return (data.results || []).map((item) => {
      const title = item.trackName || item.collectionName || "";
      const artwork = item.artworkUrl100 || "";
      const price = typeof item.trackPrice === "number" ? item.trackPrice
        : typeof item.collectionPrice === "number" ? item.collectionPrice : null;
      return {
        title,
        description: [item.artistName, item.primaryGenreName].filter(Boolean).join(" · "),
        imageUrl: artwork.replace(/100x100bb/, "600x600bb"),
        price,
        currency: item.currency || "USD",
        productUrl: item.trackViewUrl || item.collectionViewUrl || "",
        category: "Entertainment",
        retailer: item.trackViewUrl || item.collectionViewUrl ? "Apple" : "",
        source: "iTunes Store",
        detail: [item.artistName, item.primaryGenreName].filter(Boolean).join(" · ") || "Media",
      };
    }).filter((result) => result.title);
  }

  async function discover(query) {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    discoveryNote = "";
    const cached = getDiscoveryCache(normalizedQuery);
    if (cached) return cached;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const results = await Promise.allSettled([searchBooks(query, controller.signal), searchITunes(query, controller.signal)]);
      const successful = results.filter((result) => result.status === "fulfilled");
      const failed = results.filter((result) => result.status === "rejected");
      if (!successful.length) throw new Error("The free catalogs are unavailable. You can still add the gift manually.");
      const candidates = successful.flatMap((result) => result.value)
        .map((result) => ({ ...result, confidence: matchScore(query, `${result.title} ${result.description}`) }))
        .filter((result) => result.confidence >= .22)
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 8);
      saveDiscoveryCache(normalizedQuery, candidates);
      if (candidates.length && failed.length) {
        discoveryNote = "Showing matches from the available catalog; another catalog is temporarily unavailable.";
      }
      if (!candidates.length && failed.length) {
        setDiscoveryMessage("No close match was found. One catalog could not be reached; you can enter details manually.");
      } else if (!candidates.length) {
        setDiscoveryMessage("No close matches were found. You can still enter the gift manually.");
      }
      return candidates;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function setDiscoveryMessage(message, isError = false) {
    const node = byId("discovery-message");
    node.textContent = message;
    node.classList.toggle("error", isError);
    node.hidden = !message;
  }

  function renderResults(results) {
    discoveryResults.replaceChildren();
    results.forEach((result) => {
      const button = make("button", "discovery-result");
      button.type = "button";
      if (result.imageUrl) {
        const image = make("img", "result-cover");
        image.src = result.imageUrl;
        image.alt = "";
        image.addEventListener("error", () => image.remove(), { once: true });
        button.append(image);
      }
      const info = make("span", "result-info");
      info.append(make("span", "result-title", result.title));
      info.append(make("span", "result-detail", `${result.source} · ${Math.round(result.confidence * 100)}% name match`));
      button.append(info, make("span", "result-arrow", "›"));
      button.addEventListener("click", () => {
        byId("gift-name").value = result.title;
        if (result.description) byId("gift-description").value = result.description;
        if (result.imageUrl) byId("gift-image").value = result.imageUrl;
        if (result.price !== null) byId("gift-price").value = result.price;
        if (result.currency) byId("gift-currency").value = result.currency;
        if (result.productUrl) byId("gift-url").value = result.productUrl;
        if (result.category) byId("gift-category").value = result.category;
        setDiscoveryMessage("Catalog details added. Review the fields before saving.");
        discoveryResults.replaceChildren();
      });
      discoveryResults.append(button);
    });
  }

  async function runDiscovery() {
    const query = byId("discovery-query").value.trim();
    if (query.length < 2) {
      setDiscoveryMessage("Enter at least two characters to search.", true);
      return;
    }
    const button = byId("discover-button");
    button.disabled = true;
    button.textContent = "Searching…";
    discoveryResults.replaceChildren();
    setDiscoveryMessage("Searching the free book and media catalogs…");
    try {
      const results = await discover(query);
      if (results.length) {
        setDiscoveryMessage(discoveryNote);
        renderResults(results);
      } else if (!byId("discovery-message").textContent) {
        setDiscoveryMessage("No close matches found. You can still add the gift manually.");
      }
    } catch (error) {
      setDiscoveryMessage(error instanceof Error ? error.message : "Product search is unavailable. You can add the gift manually.", true);
    } finally {
      button.disabled = false;
      button.textContent = "Find details";
    }
  }

  async function copyWebsiteLink() {
    const shareUrl = new URL(window.location.href);
    shareUrl.hash = "";
    shareUrl.searchParams.delete("manage");
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl.toString());
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      const input = document.createElement("textarea");
      input.value = shareUrl.toString();
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      try {
        document.body.append(input);
        input.select();
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      } finally {
        input.remove();
      }
    }
    showToast(copied ? "Wishlist link copied." : "Couldn't copy automatically. Copy the page address from your browser.");
  }

  function toggleManage() {
    managing = !managing;
    const button = byId("manage-list-button");
    button.textContent = managing ? "Done managing" : "Manage list";
    button.classList.toggle("primary", managing);
    render();
    if (managing) showToast("Edits are saved only in this browser until you export and publish the list.");
  }

  function toggleToolsMenu() {
    const button = byId("tools-menu-toggle");
    const menu = byId("tools-menu");
    const open = menu.hidden;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }

  function closeToolsMenu() {
    byId("tools-menu").hidden = true;
    byId("tools-menu-toggle").setAttribute("aria-expanded", "false");
  }

  async function initialize() {
    updateCountdown();
    window.setInterval(updateCountdown, 60000);
    try {
      const stored = loadSavedList();
      if (stored) {
        gifts = stored;
      } else {
        const response = await fetch("./wishlist.json", { cache: "no-store" });
        if (!response.ok) throw new Error(`Wishlist data could not be loaded (${response.status}).`);
        gifts = validateList(await response.json());
      }
      render();
      if (managementRoute) {
        byId("tools-menu-toggle").hidden = false;
      }
    } catch (error) {
      gifts = [];
      render();
      if (managementRoute) {
        byId("tools-menu-toggle").hidden = false;
      }
      showToast(error instanceof Error ? error.message : "The wishlist could not be loaded.");
      byId("empty-title").textContent = "The wishlist could not be opened.";
      byId("empty-copy").textContent = "Check that wishlist.json is valid, then refresh this page.";
    }
  }

  byId("manage-toggle").addEventListener("click", copyWebsiteLink);
  byId("tools-menu-toggle").addEventListener("click", toggleToolsMenu);
  byId("copy-link-button").addEventListener("click", copyWebsiteLink);
  byId("manage-list-button").addEventListener("click", toggleManage);
  byId("search-input").addEventListener("input", render);
  byId("sort-select").addEventListener("change", render);
  byId("add-button").addEventListener("click", () => openEditor());
  byId("empty-add").addEventListener("click", () => openEditor());
  byId("close-dialog").addEventListener("click", closeEditor);
  byId("cancel-dialog").addEventListener("click", closeEditor);
  byId("delete-button").addEventListener("click", deleteGift);
  byId("discover-button").addEventListener("click", runDiscovery);
  byId("discovery-query").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      runDiscovery();
    }
  });
  byId("export-button").addEventListener("click", exportList);
  byId("import-button").addEventListener("click", () => byId("import-input").click());
  byId("import-input").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) void importList(file);
  });
  form.addEventListener("submit", handleSave);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeEditor();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.open) closeToolsMenu();
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".page-header")) closeToolsMenu();
  });

  void initialize();
})();
