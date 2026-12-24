import { findGifts } from "./gifts.js";

const EMBEDDED = /(?:^|[?&])embed=1(?:&|$)/.test(window.location.search || "");

const QUESTIONS = [
  {
    key: "sport",
    title: "What do they train?",
    options: [
      { value: "muay-thai", title: "Muay Thai" },
      { value: "boxing", title: "Boxing" },
      { value: "bjj", title: "BJJ" },
      { value: "mma", title: "MMA" },
      { value: "kickboxing", title: "Kickboxing" },
      { value: "unsure", title: "Not sure" },
    ],
  },
  {
    key: "level",
    title: "How long have they trained?",
    options: [
      { value: "new", title: "Just started" },
      { value: "regular", title: "A while" },
      { value: "competing", title: "Years, or they compete" },
    ],
  },
  {
    key: "budget",
    title: "What's your budget?",
    options: [
      { value: "under-25", title: "Under $25" },
      { value: "25-50", title: "$25–$50" },
      { value: "50-75", title: "$50–$75" },
      { value: "75-150", title: "$75–$150" },
      { value: "150-200", title: "$150–$200" },
      { value: "200-300", title: "$200–$300" },
    ],
  },
  {
    key: "kind",
    title: "What kind of gift?",
    options: [
      { value: "gear", title: "Gear they'll use" },
      { value: "practical", title: "Something practical" },
      { value: "care", title: "A care package" },
      { value: "surprise", title: "Surprise me" },
    ],
  },
];

const SPORT_LABEL = {
  "muay-thai": "Muay Thai",
  boxing: "Boxing",
  bjj: "BJJ",
  mma: "MMA",
  kickboxing: "Kickboxing",
  unsure: "Not sure",
};

const LEVEL_LABEL = {
  new: "Just started",
  regular: "A while",
  competing: "Years",
};

const BUDGET_LABEL = {
  "under-25": "Under $25",
  "25-50": "$25–$50",
  "50-75": "$50–$75",
  "75-150": "$75–$150",
  "150-200": "$150–$200",
  "200-300": "$200–$300",
};

const state = {
  catalog: null,
  screen: "start",
  step: 0,
  started: false,
  answers: { sport: null, level: null, budget: null, kind: null },
  timer: 0,
};

function postParent(message) {
  if (!window.parent || window.parent === window) return;
  window.parent.postMessage(message, "*");
}

function parentEvent(event, product) {
  postParent({ type: "cc-gift-finder-event", event, product: product || "" });
}

let heightQueued = false;
let lastHeight = 0;

function postHeight() {
  if (!EMBEDDED || heightQueued) return;
  heightQueued = true;
  requestAnimationFrame(() => {
    heightQueued = false;
    const app = document.getElementById("app");
    if (!app || !window.parent || window.parent === window) return;
    const height = Math.ceil(app.getBoundingClientRect().height) + 8;
    if (!height || height === lastHeight || height > 20000) return;
    lastHeight = height;
    postParent({ type: "cc-gift-finder-resize", height });
  });
}

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value);
  });
  const list = Array.isArray(children) ? children : children == null ? [] : [children];
  list.forEach((child) => {
    if (child == null || child === false) return;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  });
  return node;
}

function render() {
  const app = document.getElementById("app");
  app.replaceChildren();
  if (state.screen === "start") app.append(renderStart());
  else if (state.screen === "question") app.append(renderQuestion());
  else app.append(renderResults());
  postHeight();
}

function brandBar() {
  const site = (state.catalog && state.catalog.links && state.catalog.links.site) || "https://combatcultureusa.com/";
  return el("header", { class: "top" }, [
    el("a", { class: "brand", href: site, target: "_blank", rel: "noopener noreferrer" }, "Combat Culture"),
    el("span", { class: "tool-name" }, "Gift Finder"),
  ]);
}

function renderStart() {
  const root = el("div", { class: "screen start" });
  root.append(brandBar());
  root.append(el("p", { class: "kicker" }, "Gift Finder"));
  root.append(el("h1", {}, "Find a gift"));
  root.append(el("p", { class: "lead" }, "A few taps for someone who trains. You don't need to know the sport."));
  root.append(el("button", { class: "btn btn-start", type: "button", onClick: begin }, "Start"));
  return root;
}

function begin() {
  if (!state.started) {
    state.started = true;
    parentEvent("quiz_start");
  }
  state.step = 0;
  state.screen = "question";
  render();
  focusHeading();
}

function renderQuestion() {
  const question = QUESTIONS[state.step];
  const root = el("div", { class: "screen question" });
  root.append(brandBar());
  root.append(el("div", { class: "progress" }, [el("span", { style: `width:${Math.round(((state.step + 1) / QUESTIONS.length) * 100)}%` })]));
  root.append(el("p", { class: "kicker" }, `Question ${state.step + 1} of ${QUESTIONS.length}`));
  root.append(el("h1", {}, question.title));
  const group = el("div", { class: "choices", role: "radiogroup", "aria-label": question.title });
  question.options.forEach((option) => {
    const input = el("input", { type: "radio", name: question.key, value: option.value });
    input.addEventListener("change", () => choose(question.key, option.value));
    group.append(el("label", { class: "choice" }, [input, el("span", { class: "choice-title" }, option.title)]));
  });
  root.append(group);
  root.append(el("div", { class: "nav" }, [el("button", { class: "linkish", type: "button", onClick: back }, "Back")]));
  return root;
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
      state.screen = "results";
      parentEvent("results_view");
      render();
      focusHeading();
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

function renderResults() {
  const gifts = findGifts(state.catalog, state.answers);
  const root = el("div", { class: "screen results" });
  root.append(brandBar());
  root.append(el("p", { class: "kicker" }, "Gift ideas"));
  root.append(el("h1", {}, state.answers.kind === "care" ? "A care package" : "They'll actually use these"));
  const chips = el("ul", { class: "chips" });
  [SPORT_LABEL[state.answers.sport], LEVEL_LABEL[state.answers.level], BUDGET_LABEL[state.answers.budget]].forEach((chip) => {
    chips.append(el("li", {}, chip));
  });
  root.append(chips);
  if (gifts.packages.length) {
    gifts.packages.forEach((pack) => root.append(packageCard(pack)));
  } else if (!gifts.picks.length) {
    root.append(el("p", { class: "lead" }, "Alby's list has no gift in this range for that sport. Try Surprise me, a care package, or another budget."));
  } else {
    if (gifts.fallback) {
      root.append(el("p", { class: "lead" }, "Closest gifts in this budget for that sport."));
    }
    gifts.picks.forEach((gift) => root.append(card(gift)));
  }
  root.append(
    el(
      "p",
      { class: "fit-note" },
      "Gloves, shin guards, and gis fit differently on everybody. A gift receipt, or an easy exchange, is the safe move.",
    ),
  );
  root.append(
    el(
      "p",
      { class: "disclosure" },
      "Disclosure: As an Amazon Associate, Combat Culture earns from qualifying purchases. Some links are affiliate links. Others are plain product pages, with no affiliate tag yet.",
    ),
  );
  root.append(el("button", { class: "linkish", type: "button", onClick: startOver }, "Start over"));
  return root;
}

function linkButton(gift) {
  const affiliate = gift.linkType === "affiliate";
  const amazon = /(?:link\.amazon|amazon\.com|amzn\.to)/.test(gift.url || "");
  const link = el(
    "a",
    { class: affiliate ? "btn btn-amazon" : "btn btn-plain", href: gift.url, target: "_blank" },
    amazon ? "View on Amazon" : "View product",
  );
  link.rel = affiliate ? "sponsored nofollow noopener" : "noopener noreferrer";
  link.addEventListener("click", () => parentEvent("outbound_click", gift.name));
  return link;
}

function card(gift) {
  const node = el("article", { class: "card" });
  node.append(el("h3", {}, gift.name));
  node.append(el("p", { class: gift.price == null ? "price check" : "price" }, gift.priceLabel || "Check price"));
  if (gift.promo) node.append(el("p", { class: "promo" }, gift.promo));
  if (gift.note) node.append(el("p", { class: "note" }, gift.note));
  node.append(el("p", { class: "why" }, gift.why));
  node.append(el("p", { class: "link-kind" }, gift.linkType === "affiliate" ? "Affiliate link" : "Product link"));
  node.append(linkButton(gift));
  return node;
}

function packageCard(pack) {
  const node = el("article", { class: "card package" });
  node.append(el("h3", {}, pack.name));
  node.append(el("p", { class: "why" }, "A few small things they will use. Prices are current shelf prices."));
  const list = el("ul", { class: "pack-list" });
  pack.items.forEach((item) => {
    const row = el("li", {});
    row.append(el("span", { class: "pack-name" }, item.name));
    row.append(el("span", { class: "pack-price" }, item.priceLabel || "Check price"));
    row.append(linkButton(item));
    list.append(row);
  });
  node.append(list);
  if (pack.totalLabel) node.append(el("p", { class: "total" }, `Total ${pack.totalLabel}`));
  return node;
}

function startOver() {
  state.screen = "start";
  state.step = 0;
  state.answers = { sport: null, level: null, budget: null, kind: null };
  render();
}

function focusHeading() {
  const heading = document.querySelector("#app h1");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function renderError() {
  const app = document.getElementById("app");
  app.replaceChildren(el("div", { class: "screen" }, [
    el("h1", {}, "Gift Finder"),
    el("p", { class: "lead" }, "The product list didn't load. Open this page from the site, not as a loose file."),
  ]));
  postHeight();
}

async function main() {
  const app = document.getElementById("app");
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => postHeight()).observe(app);
  window.addEventListener("resize", postHeight);
  try {
    const response = await fetch(new URL("../data/gifts.json", import.meta.url));
    if (!response.ok) throw new Error(String(response.status));
    state.catalog = await response.json();
  } catch {
    renderError();
    return;
  }
  render();
}

main();
