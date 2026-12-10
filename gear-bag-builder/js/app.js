import { bagPriceRange, buildBag, parseAnswers, toQuery } from "./recommend.js";

const QUESTIONS = [
  {
    key: "sport",
    title: "What do you train?",
    options: [
      { value: "muay-thai", title: "Muay Thai / Kickboxing" },
      { value: "boxing", title: "Boxing" },
      { value: "mma", title: "MMA" },
      { value: "bjj", title: "BJJ" },
    ],
  },
  {
    key: "level",
    title: "How far along are you?",
    options: [
      { value: "new", title: "Brand new" },
      { value: "regular", title: "Training regularly" },
      { value: "competing", title: "Competing" },
    ],
  },
  {
    key: "spar",
    title: "Do you spar?",
    bjjTitle: "Do you roll?",
    options: [
      { value: "no", title: "No" },
      { value: "light", title: "Light" },
      { value: "hard", title: "Hard" },
    ],
  },
  {
    key: "freq",
    title: "How many times a week do you train?",
    options: [
      { value: "1-2", title: "1–2" },
      { value: "3-4", title: "3–4" },
      { value: "5+", title: "5+" },
    ],
  },
  {
    key: "travel",
    title: "How do you get to the gym?",
    options: [
      { value: "walk", title: "Walk or transit" },
      { value: "bike", title: "Bike" },
      { value: "car", title: "Car" },
    ],
  },
  {
    key: "budget",
    title: "What should this bag cost?",
    options: [
      { value: "lean", title: "Lean" },
      { value: "solid", title: "Solid" },
      { value: "loaded", title: "Loaded" },
    ],
  },
];

const TIER_LABEL = { budget: "Budget", mid: "Mid", premium: "Premium" };

const state = {
  catalog: null,
  screen: "start",
  step: 0,
  started: false,
  answers: blankAnswers(),
  timer: 0,
};

function blankAnswers() {
  return { sport: null, level: null, spar: null, freq: null, travel: null, budget: null, have: [], submitted: false };
}

const EMBEDDED = /(?:^|[?&])embed=1(?:&|$)/.test(window.location.search || "");

function track(event, data) {
  const payload = data && typeof data === "object" ? data : {};
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(Object.assign({ event }, payload));
  if (typeof window.gtag === "function") {
    window.gtag("event", event, payload);
  }
}

function postParent(message) {
  if (!window.parent || window.parent === window) return;
  window.parent.postMessage(message, "*");
}

function parentEvent(event, extra) {
  postParent(Object.assign({ type: "cc-gear-bag-event", event }, extra || {}));
}

let heightQueued = false;
let lastHeight = 0;

function postHeight() {
  if (!EMBEDDED) return;
  if (heightQueued) return;
  heightQueued = true;
  requestAnimationFrame(() => {
    heightQueued = false;
    const app = document.getElementById("app");
    if (!app || !window.parent || window.parent === window) return;
    const height = Math.ceil(app.getBoundingClientRect().height) + 8;
    if (!height || height === lastHeight || height > 20000) return;
    lastHeight = height;
    postParent({ type: "cc-gear-bag-resize", height });
  });
}

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  const props = attrs || {};
  Object.keys(props).forEach((key) => {
    const value = props[key];
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else node.setAttribute(key, value);
  });
  const list = Array.isArray(children) ? children : children == null ? [] : [children];
  list.forEach((child) => {
    if (child == null || child === false) return;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  });
  return node;
}

function brandBar() {
  const site = state.catalog.links.site;
  return el("header", { class: "top" }, [
    el("a", { class: "brand", href: site, target: "_blank", rel: "noopener noreferrer" }, "Combat Culture"),
    el("span", { class: "tool-name" }, "Gear Bag"),
  ]);
}

function progress(fraction) {
  return el("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(fraction * 100)) }, [
    el("span", { style: `width:${Math.round(fraction * 100)}%` }),
  ]);
}

function render() {
  const app = document.getElementById("app");
  app.replaceChildren();
  if (state.screen === "start") app.append(renderStart());
  else if (state.screen === "question") app.append(renderQuestion());
  else app.append(renderResults());
  postHeight();
}

function renderStart() {
  const root = el("div", { class: "screen start" });
  root.append(brandBar());
  root.append(el("p", { class: "kicker" }, "Gear Bag Builder"));
  root.append(el("h1", {}, "Pack your bag"));
  root.append(
    el(
      "p",
      { class: "lead" },
      "Six questions. A training bag for Muay Thai, kickboxing, boxing, MMA, or BJJ.",
    ),
  );

  const steps = el("ol", { class: "steps" }, [
    stepItem("01", "Sport"),
    stepItem("02", "Experience"),
    stepItem("03", "Sparring"),
    stepItem("04", "Week"),
    stepItem("05", "Travel"),
    stepItem("06", "Budget"),
  ]);
  root.append(steps);

  root.append(
    el(
      "button",
      { class: "btn btn-start", type: "button", onClick: begin },
      "Build my bag",
    ),
  );
  return root;
}

function stepItem(num, label) {
  return el("li", { class: "step" }, [
    el("span", { class: "step-num" }, num),
    el("span", { class: "step-label" }, label),
  ]);
}

function begin() {
  if (!state.started) {
    state.started = true;
    track("quiz_start", {});
    parentEvent("quiz_start");
  }
  state.step = 0;
  state.screen = "question";
  render();
  focusHeading();
}

function questionTitle(question) {
  if (question.bjjTitle && state.answers.sport === "bjj") return question.bjjTitle;
  return question.title;
}

function renderQuestion() {
  const root = el("div", { class: "screen question" });
  root.append(brandBar());
  const total = QUESTIONS.length;
  root.append(progress((state.step + 1) / total));
  const question = QUESTIONS[state.step];
  const title = questionTitle(question);
  root.append(el("p", { class: "kicker" }, `Question ${state.step + 1} of ${total}`));
  root.append(el("h1", {}, title));
  const cols = question.options.length > 3 ? "choices cols-4" : "choices cols-3";
  const group = el("div", { class: cols, role: "radiogroup", "aria-label": title });
  question.options.forEach((option) => {
    const checked = state.answers[question.key] === option.value;
    const input = el("input", { type: "radio", name: question.key, value: option.value });
    if (checked) input.checked = true;
    input.addEventListener("change", () => choose(question.key, option.value));
    const labelText = question.key === "budget" ? budgetLabel(option) : option.title;
    const titleNode = el("span", { class: "choice-title" });
    if (question.key === "budget") {
      titleNode.append(option.title);
      titleNode.append(el("span", { class: "choice-range" }, budgetLabel(option)));
    } else {
      titleNode.textContent = labelText;
    }
    group.append(el("label", { class: "choice choice-plain" }, [input, titleNode]));
  });
  root.append(group);
  root.append(el("div", { class: "nav" }, [
    el("button", { class: "linkish", type: "button", onClick: back }, "Back"),
  ]));
  return root;
}

function money(amount) {
  return `$${amount.toLocaleString("en-US")}`;
}

function budgetLabel(option) {
  if (!state.catalog || !state.answers.sport || !state.answers.level || !state.answers.spar || !state.answers.freq || !state.answers.travel) {
    return "";
  }
  const range = bagPriceRange(state.catalog, {
    sport: state.answers.sport,
    level: state.answers.level,
    spar: state.answers.spar,
    freq: state.answers.freq,
    travel: state.answers.travel,
    budget: option.value,
    have: [],
  });
  if (!range.max) return "";
  const figure = range.min === range.max ? `about ${money(range.min)}` : `about ${money(range.min)}–${money(range.max)}`;
  return ` · ${figure}`;
}

function choose(key, value) {
  state.answers[key] = value;
  clearTimeout(state.timer);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.timer = setTimeout(() => {
    if (state.step < QUESTIONS.length - 1) {
      state.step += 1;
      render();
      focusHeading();
    } else {
      finishQuiz();
    }
  }, reduce ? 0 : 160);
  render();
}

function back() {
  clearTimeout(state.timer);
  if (state.step === 0) state.screen = "start";
  else state.step -= 1;
  render();
  focusHeading();
}

function finishQuiz() {
  track("quiz_complete", {
    sport: state.answers.sport,
    level: state.answers.level,
    spar: state.answers.spar,
    freq: state.answers.freq,
    travel: state.answers.travel,
    budget: state.answers.budget,
  });
  state.answers.have = [];
  state.answers.submitted = false;
  state.screen = "results";
  writeShareUrl("quiz");
  parentEvent("results_view", { view: "list" });
  render();
  focusHeading();
}

function keepEmbed(search) {
  const params = new URLSearchParams(search);
  if (EMBEDDED) params.set("embed", "1");
  const text = params.toString();
  return text ? `?${text}` : "";
}

function writeShareUrl(view) {
  const url = new URL(window.location.href);
  url.search = keepEmbed(toQuery(state.answers, view));
  url.hash = "";
  window.history.replaceState({ bag: true }, "", url);
  return url.toString();
}

function shareUrl() {
  const view = state.answers.submitted ? "recs" : state.screen === "results" ? "list" : "quiz";
  const url = new URL(window.location.href);
  url.search = keepEmbed(toQuery(state.answers, view === "quiz" ? undefined : view));
  url.hash = "";
  return url.toString();
}

function renderResults() {
  const bag = buildBag(state.catalog, state.answers);
  const root = el("div", { class: "screen results" });
  root.append(brandBar());
  root.append(progress(1));
  root.append(el("p", { class: "kicker" }, "Your bag"));
  root.append(el("h1", {}, bag.chips[0]));
  const chips = el("ul", { class: "chips" });
  bag.chips.slice(1).forEach((chip) => chips.append(el("li", {}, chip)));
  root.append(chips);
  root.append(shareBox());

  if (!state.answers.submitted) root.append(renderChecklist(bag));
  else root.append(renderRecs(bag));

  root.append(el("button", { class: "linkish start-over", type: "button", onClick: startOver }, "Start over"));
  return root;
}

function renderChecklist(bag) {
  const block = el("div", { class: "checklist-step" });
  block.append(el("h2", {}, "Here's what we recommend"));
  block.append(sizeCard(bag.size));
  if (bag.loanerNote) block.append(el("p", { class: "note loaner" }, bag.loanerNote));
  block.append(el("h2", {}, "What do you already have?"));
  const list = el("div", { class: "check-list" });
  bag.checklist.forEach((item) => {
    const on = state.answers.have.includes(item.slot);
    const box = el("input", { type: "checkbox", "data-slot": item.slot });
    box.checked = on;
    box.addEventListener("change", () => toggleHave(item.slot));
    list.append(el("label", { class: on ? "check-item is-on" : "check-item", "data-slot": item.slot }, [
      box,
      el("span", {}, item.label),
    ]));
  });
  block.append(list);
  block.append(el("button", { class: "btn submit-have", type: "button", onClick: submitChecklist }, "Submit"));
  return block;
}

function renderRecs(bag) {
  const missing = bag.checklist.filter((item) => !state.answers.have.includes(item.slot));
  const block = el("div", { class: "recs-step" });
  block.append(el("button", { class: "linkish", type: "button", onClick: backToChecklist }, "Change what you have"));
  if (bag.loanerNote) block.append(el("p", { class: "note loaner" }, bag.loanerNote));
  if (!missing.length) {
    block.append(el("h2", {}, "Fantastic, you have everything you need. You're good."));
    block.append(socialRow());
    return block;
  }
  const bySlot = new Map();
  bag.sections.forEach((section) => section.items.forEach((item) => bySlot.set(item.slot, item)));
  const bags = missing.filter((item) => item.slot === "gym-bag");
  const rest = missing.filter((item) => item.slot !== "gym-bag");
  if (bags.length) {
    block.append(el("h2", {}, "Bags"));
    bags.forEach((item) => block.append(card(bySlot.get(item.slot))));
    bag.sections.forEach((section) => {
      section.items.filter((item) => item.showWith === "gym-bag").forEach((item) => block.append(card(item)));
    });
  }
  if (rest.length) {
    block.append(el("h2", {}, "Still to get"));
    rest.forEach((item) => block.append(card(bySlot.get(item.slot))));
  }
  const linked = missing.some((item) => bySlot.get(item.slot) && bySlot.get(item.slot).kind === "product");
  if (linked) block.append(el("p", { class: "disclosure" }, state.catalog.disclosure));
  block.append(socialRow());
  return block;
}

function sizeCard(size) {
  return el("section", { class: "bag-size" }, [
    el("p", { class: "kicker" }, "Bag size"),
    el("h2", {}, size.title),
    el("p", { class: "price" }, `About ${size.range}`),
    el("p", { class: "note" }, size.note),
  ]);
}

function shareBox() {
  const share = el("div", { class: "share" });
  share.append(el("p", { class: "share-label" }, "Share this bag"));
  const row = el("div", { class: "share-row" });
  const input = el("input", {
    id: "share-url",
    readonly: "readonly",
    spellcheck: "false",
    "aria-label": "Share link",
    value: shareUrl(),
  });
  const copyBtn = el("button", { class: "btn btn-ghost", type: "button" }, "Copy link");
  copyBtn.addEventListener("click", () => copyLink(copyBtn));
  row.append(input, copyBtn);
  share.append(row);
  return share;
}

function socialRow() {
  const social = el("div", { class: "social" });
  social.append(outbound(state.catalog.links.youtube, state.catalog.links.youtubeLabel, "youtube_click"));
  social.append(outbound(state.catalog.links.instagram, state.catalog.links.instagramLabel, "instagram_click"));
  return social;
}

function toggleHave(slot) {
  const next = new Set(state.answers.have);
  if (next.has(slot)) next.delete(slot);
  else next.add(slot);
  state.answers.have = [...next];
  writeShareUrl(state.answers.submitted ? "recs" : "list");
  render();
}

function submitChecklist() {
  const bag = buildBag(state.catalog, state.answers);
  const missing = bag.checklist.filter((item) => !state.answers.have.includes(item.slot)).length;
  track("checklist_submit", {
    missing,
    sport: state.answers.sport,
    level: state.answers.level,
    spar: state.answers.spar,
    freq: state.answers.freq,
    travel: state.answers.travel,
    budget: state.answers.budget,
  });
  parentEvent("checklist_submit", { missing });
  parentEvent("results_view", { view: "recs" });
  state.answers.submitted = true;
  writeShareUrl("recs");
  render();
  focusHeading();
}

function backToChecklist() {
  state.answers.submitted = false;
  writeShareUrl("list");
  render();
  focusHeading();
}

function card(item) {
  const labels = state.catalog.slotLabels || {};
  const categoryLabel = labels[item.slot] || item.category || item.slot;
  const titleIsCategory = categoryLabel.trim().toLowerCase() === item.title.trim().toLowerCase();
  const node = el("article", { class: item.kind === "product" ? "card product" : "card tip" });
  const top = el("div", { class: "card-top" });
  const badgeText = item.kind === "tip" ? "Tip" : item.stretch ? "Best available" : TIER_LABEL[item.priceTier] || "";
  if (titleIsCategory) {
    top.append(el("h3", {}, item.title));
    if (badgeText) top.append(el("span", { class: "badge" }, badgeText));
    node.append(top);
  } else {
    top.append(el("span", { class: "eyebrow" }, categoryLabel));
    if (badgeText) top.append(el("span", { class: "badge" }, badgeText));
    node.append(top);
    node.append(el("h3", {}, item.title));
  }
  if (item.bestFor) node.append(el("p", { class: "best-for" }, item.bestFor));
  if (item.priceNote) node.append(el("p", { class: "price" }, item.priceNote));
  node.append(el("p", { class: "note" }, item.note));
  if (item.discountCode) node.append(codeChip(item.discountCode));
  if (item.kind === "product" && item.url) node.append(partnerLink(item));
  (item.otherStores || []).forEach((store) => {
    node.append(partnerLink({ ...item, url: store.url, buttonLabel: store.buttonLabel, store: store.store }));
    if (store.discountCode) node.append(codeChip(store.discountCode));
  });
  if (item.sources && item.sources.length) {
    const sources = el("p", { class: "sources" }, "From ");
    item.sources.forEach((source, index) => {
      if (index) sources.append(index === item.sources.length - 1 ? " and " : ", ");
      sources.append(
        el(
          "a",
          { href: source.url, target: "_blank", rel: "noopener noreferrer" },
          source.title,
        ),
      );
    });
    node.append(sources);
  }
  if (item.alternates && item.alternates.length) node.append(alternatesBlock(item.alternates));
  return node;
}

function codeChip(code) {
  return el("p", { class: "code" }, `Use code ${code}`);
}

function partnerLink(item) {
  const label = item.buttonLabel || "View on Amazon";
  const link = el("a", { class: label === "View on Amazon" ? "btn btn-amazon" : "btn btn-ghost", href: item.url, target: "_blank" }, label);
  link.rel = "sponsored nofollow noopener";
  const eventName = item.store === "Amazon" || label === "View on Amazon" ? "amazon_click" : "partner_click";
  link.addEventListener("click", () => {
    track(eventName, { productId: item.id, store: item.store || "" });
    parentEvent("outbound_click", { product: item.title || label });
  });
  return link;
}

function alternatesBlock(alternates) {
  const block = el("div", { class: "alts" }, [el("p", { class: "alts-label" }, "Also consider")]);
  alternates.forEach((alt) => {
    const row = el("div", { class: "alt" });
    const copy = el("div", { class: "alt-copy" });
    copy.append(el("p", { class: "alt-name" }, alt.title));
    if (alt.bestFor) copy.append(el("p", { class: "best-for" }, alt.bestFor));
    if (alt.discountCode) copy.append(codeChip(alt.discountCode));
    row.append(copy);
    const actions = el("div", { class: "alt-actions" });
    actions.append(partnerLink(alt));
    (alt.otherStores || []).forEach((store) => {
      actions.append(partnerLink({ ...alt, url: store.url, buttonLabel: store.buttonLabel, store: store.store }));
    });
    row.append(actions);
    block.append(row);
  });
  return block;
}

function outbound(url, label, eventName) {
  const link = el("a", { class: "btn btn-ghost", href: url, target: "_blank", rel: "noopener noreferrer" }, label);
  link.addEventListener("click", () => {
    track(eventName, { url });
    parentEvent("outbound_click", { product: label });
  });
  return link;
}

async function copyLink(button) {
  const url = shareUrl();
  const input = document.getElementById("share-url");
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(url);
    } else {
      input.focus();
      input.select();
      const ok = document.execCommand("copy");
      if (!ok) throw new Error("copy failed");
    }
    button.textContent = "Link copied";
  } catch {
    input.focus();
    input.select();
    button.textContent = "Select the link and copy";
  }
  setTimeout(() => {
    button.textContent = "Copy link";
  }, 2000);
}

function startOver() {
  clearTimeout(state.timer);
  state.screen = "start";
  state.step = 0;
  state.started = false;
  state.answers = blankAnswers();
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  window.history.replaceState({}, "", url);
  render();
  focusHeading();
}

function focusHeading() {
  const heading = document.querySelector("#app h1");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function renderError() {
  const app = document.getElementById("app");
  app.replaceChildren(
    el("div", { class: "screen" }, [
      el("h1", {}, "Gear Bag Builder"),
      el(
        "p",
        { class: "lead" },
        "The product list didn't load. Serve this folder with a static server instead of opening the file directly.",
      ),
    ]),
  );
  postHeight();
}

async function main() {
  const app = document.getElementById("app");
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(() => postHeight());
    observer.observe(app);
  }
  window.addEventListener("resize", postHeight);
  try {
    const response = await fetch(new URL("../data/products.json", import.meta.url));
    if (!response.ok) throw new Error(String(response.status));
    state.catalog = await response.json();
  } catch {
    renderError();
    return;
  }
  const restored = parseAnswers(new URLSearchParams(window.location.search));
  if (restored) {
    state.answers = restored;
    state.screen = "results";
    parentEvent("results_view", { view: restored.submitted ? "recs" : "list" });
  }
  render();
}

main();
