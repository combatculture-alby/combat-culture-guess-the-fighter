/**
 * Turns quiz answers plus data/products.json into a bag.
 * Affiliate URLs are copied off catalog products. This file never builds one.
 */

export const SPORTS = ["muay-thai", "boxing", "mma", "bjj"];
export const LEVELS = ["new", "regular", "competing"];
export const BUDGETS = ["lean", "solid", "loaded"];
export const OWN_KEYS = ["gloves", "wraps", "shins", "mouthguard", "headgear", "bag", "mma-gloves", "gi", "rashguard"];

const SPORT_ALIASES = { kickboxing: "muay-thai" };

const SPORT_LABEL = {
  "muay-thai": "Muay Thai / Kickboxing",
  boxing: "Boxing",
  mma: "MMA",
  bjj: "BJJ",
};

export const SPARS = ["no", "light", "hard"];
export const FREQS = ["1-2", "3-4", "5+"];
export const TRAVELS = ["walk", "bike", "car"];
export const HAVE_KEYS = ["gloves", "hand-wraps", "shorts", "shin-guards", "knee-pads", "elbow-pads", "groin", "mouthguard", "headgear", "gym-bag", "mma-gloves", "gi", "rashguard", "belt", "towel", "care", "recovery", "thai-pads"];

const HAVE_ALIAS = {
  gloves: "gloves",
  wraps: "hand-wraps",
  shins: "shin-guards",
  "shin-guards": "shin-guards",
  mouthguard: "mouthguard",
  headgear: "headgear",
  bag: "gym-bag",
  "gym-bag": "gym-bag",
  "mma-gloves": "mma-gloves",
  gi: "gi",
  rashguard: "rashguard",
  care: "care",
  recovery: "recovery",
  "hand-wraps": "hand-wraps",
  shorts: "shorts",
  "knee-pads": "knee-pads",
  "elbow-pads": "elbow-pads",
  groin: "groin",
  belt: "belt",
  towel: "towel",
  "thai-pads": "thai-pads",
};

const LEVEL_PHRASE = {
  new: "brand new",
  regular: "training regularly",
  competing: "competing",
};

const LEVEL_CHIP = {
  new: "Brand new",
  regular: "Training regularly",
  competing: "Competing",
};

const BUDGET_PHRASE = {
  lean: "lean",
  solid: "solid",
  loaded: "loaded",
};

const BUDGET_CHIP = {
  lean: "Lean budget",
  solid: "Solid budget",
  loaded: "Loaded budget",
};

const TIER_RANK = { budget: 0, mid: 1, premium: 2 };

function defaultSpar(level) {
  if (level === "competing") return "hard";
  if (level === "regular") return "light";
  return "no";
}

function defaultFreq(level) {
  if (level === "competing") return "5+";
  if (level === "regular") return "3-4";
  return "1-2";
}

export function withDefaults(answers) {
  const level = answers.level;
  return {
    sport: answers.sport,
    level,
    budget: answers.budget,
    spar: SPARS.includes(answers.spar) ? answers.spar : defaultSpar(level),
    freq: FREQS.includes(answers.freq) ? answers.freq : defaultFreq(level),
    travel: TRAVELS.includes(answers.travel) ? answers.travel : "car",
    have: answers.have || [],
  };
}

function parseHave(params) {
  const raw = params.has("have") ? params.get("have") : params.has("own") ? params.get("own") : null;
  if (raw == null) return [];
  const mapped = raw
    .split(",")
    .map((part) => HAVE_ALIAS[part.trim()])
    .filter((key) => HAVE_KEYS.includes(key));
  return HAVE_KEYS.filter((key) => mapped.includes(key));
}

export function parseAnswers(params) {
  const rawSport = params.get("sport");
  const sport = SPORT_ALIASES[rawSport] || rawSport;
  const level = params.get("level");
  const budget = params.get("budget");
  if (!SPORTS.includes(sport) || !LEVELS.includes(level) || !BUDGETS.includes(budget)) {
    return null;
  }
  const spar = params.get("spar");
  const freq = params.get("freq");
  const travel = params.get("travel");
  const have = parseHave(params);
  const quiz = withDefaults({
    sport,
    level,
    budget,
    spar: SPARS.includes(spar) ? spar : undefined,
    freq: FREQS.includes(freq) ? freq : undefined,
    travel: TRAVELS.includes(travel) ? travel : undefined,
    have,
  });
  quiz.submitted = params.get("view") === "recs" || ((params.has("have") || params.has("own")) && params.get("view") !== "list");
  return quiz;
}

export function toQuery(answers, view) {
  const params = new URLSearchParams();
  params.set("sport", answers.sport);
  params.set("level", answers.level);
  params.set("spar", answers.spar);
  params.set("freq", answers.freq);
  params.set("travel", answers.travel);
  params.set("budget", answers.budget);
  if (view === "recs" || view === "list") {
    params.set("have", (answers.have || []).join(","));
    params.set("view", view);
  }
  return params.toString();
}

function joinList(items) {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function byCheapest(a, b) {
  const priceA = statedPrice(a.priceNote);
  const priceB = statedPrice(b.priceNote);
  if (priceA != null && priceB != null && priceA !== priceB) return priceA - priceB;
  if (priceA != null && priceB == null) return -1;
  if (priceA == null && priceB != null) return 1;
  return byPriority(a, b);
}

function byPriority(a, b) {
  const nameA = a.product_name || a.name || "";
  const nameB = b.product_name || b.name || "";
  return b.priority - a.priority || (a.sort || 0) - (b.sort || 0) || nameA.localeCompare(nameB);
}

function tierAllowed(budget, tier) {
  if (budget === "loaded") return true;
  if (tier === "budget") return true;
  if (budget === "lean") return false;
  return tier === "mid";
}

const LEAN_BASE = {
  "muay-thai": ["gloves", "hand-wraps"],
  boxing: ["gloves", "hand-wraps"],
  mma: ["mma-gloves", "hand-wraps"],
  bjj: ["gi", "belt"],
};

const LOANER_NOTE = "Tight budget? Most gyms have loaner gear you can borrow for sparring at first.";

function leanSlots(answers) {
  const slots = [...(LEAN_BASE[answers.sport] || [])];
  if (answers.spar === "light" || answers.spar === "hard") {
    slots.push("mouthguard", "groin");
    if (answers.sport !== "bjj") slots.push("headgear");
    if (answers.sport === "muay-thai" || answers.sport === "mma") slots.push("shin-guards");
  }
  return slots;
}

function collapseGroups(list) {
  const ranked = list.slice().sort(byPriority);
  const seen = new Map();
  const out = [];
  for (const product of ranked) {
    if (!product.group) {
      out.push(product);
      continue;
    }
    const existing = seen.get(product.group);
    if (!existing) {
      const copy = { ...product, otherStores: [] };
      seen.set(product.group, copy);
      out.push(copy);
      continue;
    }
    const alternate = {
      url: product.url,
      store: product.store,
      buttonLabel: product.buttonLabel,
      discountCode: product.discount_code || null,
    };
    // Present verified Fairtex Store links first for these exact duplicate products.
    // Keep the original ranked product's identity, score, description and price.
    const directFairtex = ["fairtex-bgv1", "fairtex-bag9"].includes(product.group)
      && product.store === "Fairtex Store (US)" && existing.store === "Amazon"
      && product.url.includes("sca_ref=");
    if (directFairtex) {
      existing.otherStores.unshift({
        url: existing.url,
        store: existing.store,
        buttonLabel: existing.buttonLabel,
        discountCode: existing.discount_code || null,
      });
      existing.url = product.url;
      existing.store = product.store;
      existing.buttonLabel = product.buttonLabel;
      existing.discount_code = product.discount_code || null;
      existing.needs_tag = product.needs_tag;
    } else {
      existing.otherStores.push(alternate);
    }
  }
  return out;
}

function statedPrice(priceNote) {
  const match = String(priceNote || "").match(/\$(\d+)/);
  return match ? Number(match[1]) : null;
}

export function bagPriceRange(catalog, answers) {
  const bag = buildBag(catalog, answers);
  const bands = catalog.tierPriceBands || {};
  let min = 0;
  let max = 0;
  let priced = 0;
  let estimated = 0;
  const picks = bag.sections.flatMap((section) => section.items.filter((item) => item.kind === "product"));
  for (const item of picks) {
    const known = statedPrice(item.priceNote);
    if (known != null) {
      min += known;
      max += known;
      priced += 1;
      continue;
    }
    const band = bands[item.priceTier];
    if (!band) continue;
    min += band[0];
    max += band[1];
    estimated += 1;
  }
  return { min, max, priced, estimated };
}

function isBackpack(product) {
  return /battlepack|backpack/i.test(product.product_name || "");
}

function isBagGlove(product) {
  return /bag/i.test(product.bestFor || "");
}

const CARRY_LITERS = {
  gloves: 5,
  "mma-gloves": 4,
  "hand-wraps": 1,
  "shin-guards": 12,
  mouthguard: 1,
  headgear: 6,
  gi: 18,
  rashguard: 1,
  shorts: 1,
  "knee-pads": 1,
  "elbow-pads": 1,
  groin: 2,
  belt: 1,
  towel: 1,
};

const CLOTHES_LITERS = { new: 8, regular: 10, competing: 14 };

export function recommendBagSize(answers, slots) {
  const quiz = withDefaults(answers);
  let liters = CLOTHES_LITERS[quiz.level] || 10;
  for (const slot of slots) liters += CARRY_LITERS[slot] || 0;
  if (quiz.spar === "hard" && (slots.includes("gloves") || slots.includes("mma-gloves"))) liters += 4;
  let size = "small";
  if (liters > 42) size = "large";
  else if (liters > 28) size = "medium";
  const commute = quiz.travel === "walk" || quiz.travel === "bike";
  if (commute && size === "large") size = "medium";
  else if (commute && size === "medium") size = "small";
  const bulky = slots.includes("shin-guards") || slots.includes("gi");
  if (commute && size === "small" && bulky) {
    const carries = slots.includes("gi") && slots.includes("shin-guards")
      ? "shin guards or a gi"
      : slots.includes("gi")
        ? "a gi"
        : "shin guards";
    return finishSize({
      id: "compact",
      title: "Compact backpack",
      range: "30–40 L",
      note: `You are carrying this on a bike or on transit. Keep it a backpack, big enough for ${carries}, and smaller than a barrel bag.`,
    }, quiz);
  }
  if (commute) {
    return finishSize({
      id: "small",
      title: "Small backpack",
      range: "20–30 L",
      note: "You walk, take transit, or ride. A backpack you can carry beats a duffel.",
    }, quiz);
  }
  if (size === "large") {
    return finishSize({
      id: "large",
      title: "Large barrel bag",
      range: "55–70 L",
      note: "Shin guards, headgear, or a second pair of gloves need the room of a barrel bag, and the car can take it.",
    }, quiz);
  }
  let result;
  if (size === "medium") {
    result = {
      id: "medium",
      title: "Medium duffel",
      range: "35–50 L",
      note: "A duffel or barrel bag is fine when it rides in the car.",
    };
  } else {
    result = {
      id: "small-duffel",
      title: "Small duffel",
      range: "20–30 L",
      note: "Gloves and wraps don't need a barrel bag when the car is doing the carrying.",
    };
  }
  return finishSize(result, quiz);
}

function finishSize(result, quiz) {
  if (quiz.budget !== "lean") return result;
  return {
    ...result,
    note: `${result.note} Any bag you already have works. You don't need to buy one.`,
  };
}

export function buildBag(catalog, rawAnswers) {
  const answers = withDefaults(rawAnswers);
  const rules = catalog.rules || {};
  const sportSlots = (rules.sportSlots && rules.sportSlots[answers.sport]) || rules.slots || [];
  const slots = answers.budget === "lean" ? leanSlots(answers) : sportSlots;
  const suppressWhenOwned = rules.suppressWhenOwned || {};
  const alternateLimit = rules.alternateLimit ?? 2;
  const sectionsMeta = catalog.sections || [];
  const slotSections = catalog.slotSections || {};

  function profileOk(product) {
    if (!product.url) return false;
    const sports = product.sportTags || [];
    const wrapsForMma = answers.sport === "mma" && product.slot === "hand-wraps" && (sports.includes("boxing") || sports.includes("muay-thai"));
    if (!sports.includes(answers.sport) && !wrapsForMma) return false;
    const levelOk = (product.levelTags || []).includes(answers.level);
    const sparringGuard = product.slot === "mouthguard" && !product.alsoWhenOwned && (answers.spar === "light" || answers.spar === "hard");
    if (levelOk || sparringGuard) return true;
    return Boolean(product.alsoWhenOwned && answers.have.includes(product.alsoWhenOwned));
  }

  function toProductItem(product, stretch, alternates) {
    const extras = (product.extraNotes || [])
      .filter((note) => {
        const sportOk = !note.sports || note.sports.includes(answers.sport);
        const levelOk = !note.levels || note.levels.includes(answers.level);
        return sportOk && levelOk;
      })
      .map((note) => note.text);
    let note = [product.note, ...extras].filter(Boolean).join(" ");
    if (product.slot === "gloves" && answers.spar === "hard") {
      if (/16\s*oz/i.test(product.product_name || "")) {
        note += " This listing is 16 oz, the usual weight for hard sparring.";
      } else {
        note += " For hard sparring, 16 oz is the usual weight. This listing is not labeled 16 oz, so check the size list before you buy.";
      }
    }
    if (product.slot === "mma-gloves" && answers.spar === "hard") {
      note += " Hard sparring in MMA is usually 6 or 7 oz, not a 16 oz boxing glove.";
    }
    if (product.slot === "hand-wraps" && answers.budget !== "lean" && (answers.freq === "3-4" || answers.freq === "5+")) {
      note += " You train often enough to keep a second pair, so one pair can dry while you use the other.";
    }
    if (product.slot === "gym-bag" && (answers.travel === "walk" || answers.travel === "bike") && product.bagSize === "large") {
      note += " This is the backpack in the guides. The listing is a 66 L battlepack, so it is roomier than a small commute bag, and it is the one you can wear.";
    }
    if (stretch && catalog.stretchNote) note = `${note} ${catalog.stretchNote}`;
    return {
      kind: "product",
      id: product.id,
      slot: product.slot,
      category: product.category,
      section: slotSections[product.slot] || "train",
      title: product.product_name,
      brand: product.brand,
      store: product.store,
      note,
      bestFor: product.bestFor || null,
      priceNote: product.priceNote || null,
      priceTier: product.priceTier || null,
      url: product.url,
      buttonLabel: product.buttonLabel || (product.store === "Amazon" ? "View on Amazon" : `View at ${product.store}`),
      discountCode: product.discount_code || null,
      needsTag: Boolean(product.needs_tag),
      otherStores: product.otherStores || [],
      alternates: alternates || [],
      sources: product.sourceArticles || [],
      stretch,
      sort: product.sort ?? 0,
    };
  }

  function toAlternate(product) {
    return {
      id: product.id,
      title: product.product_name,
      bestFor: product.bestFor || null,
      url: product.url,
      store: product.store,
      buttonLabel: product.buttonLabel || (product.store === "Amazon" ? "View on Amazon" : `View at ${product.store}`),
      discountCode: product.discount_code || null,
      needsTag: Boolean(product.needs_tag),
      otherStores: product.otherStores || [],
    };
  }

  function pickFrom(primary, rest, stretch) {
    const peers = rest
      .filter((product) => product.id !== primary.id)
      .sort(byPriority)
      .slice(0, alternateLimit);
    return toProductItem(primary, stretch, peers.map(toAlternate));
  }

  function pickFit(pool, slot) {
    if (!pool.length) return null;
    const wantSmall = answers.budget === "lean" || answers.travel === "walk" || answers.travel === "bike";
    const preferred = pool.filter((product) => (product.fit === "small") === wantSmall);
    const other = pool.filter((product) => (product.fit === "small") !== wantSmall);
    const source = preferred.length ? preferred : pool;
    const primary = source.slice().sort(byCheapest)[0];
    const rest = answers.budget === "lean" ? source : (other.length ? other : pool);
    return pickFrom(primary, rest, !tierAllowed(answers.budget, primary.priceTier));
  }

  function pickCheapest(pool) {
    const budgeted = pool.filter((product) => product.priceTier === "budget");
    const rankedTiers = pool.slice().sort((a, b) => (TIER_RANK[a.priceTier] ?? 9) - (TIER_RANK[b.priceTier] ?? 9));
    const lowestTier = (budgeted[0] || rankedTiers[0]).priceTier;
    const tierPool = budgeted.length ? budgeted : pool.filter((product) => product.priceTier === lowestTier);
    const primary = tierPool.slice().sort(byCheapest)[0];
    return pickFrom(primary, tierPool, !tierAllowed(answers.budget, primary.priceTier));
  }

  function pickBag(pool) {
    if (!pool.length) return null;
    const commute = answers.travel === "walk" || answers.travel === "bike";
    const carried = slots.filter((slot) => {
      if (["gym-bag", "care", "recovery", "thai-pads"].includes(slot)) return false;
      if (slot === "headgear" && (answers.spar === "no" || answers.sport === "bjj")) return false;
      if (slot === "groin" && answers.spar === "no") return false;
      return true;
    });
    const size = recommendBagSize(answers, carried);
    let role = "medium";
    if (size.id === "large") role = "large";
    else if (size.id === "small" || size.id === "small-duffel") role = "small";
    else if (commute || size.id === "compact") role = "commute";
    const match = {
      small: (product) => product.bagSize === "small",
      commute: (product) => product.bagSize === "commute",
      medium: (product) => product.bagSize === "medium" || product.bagSize === "barrel",
      large: (product) => product.bagSize === "large" || product.bagSize === "barrel",
    }[role];
    let preferred = pool.filter(match);
    if (!preferred.length && role === "commute") preferred = pool.filter(isBackpack);
    if (role === "medium") {
      const sized = preferred.filter((product) => product.bagSize === (answers.budget === "lean" ? "medium" : "barrel"));
      if (sized.length) preferred = sized;
    }
    if (role === "large" && answers.budget === "loaded") {
      const big = preferred.filter((product) => product.bagSize === "large");
      if (big.length) preferred = big;
    }
    if (!preferred.length) return null;
    const primary = preferred.slice().sort(byPriority)[0];
    const rest = pool.filter((product) => product.id !== primary.id);
    return pickFrom(primary, rest, !tierAllowed(answers.budget, primary.priceTier));
  }

  function pickSlot(slot) {
    if (slot === "care" && answers.freq === "1-2") return null;
    if (slot === "recovery" && answers.budget === "lean" && answers.freq !== "5+") return null;
    if (slot === "headgear" && (answers.spar === "no" || answers.sport === "bjj")) return null;
    if (slot === "groin" && answers.spar === "no") return null;
    if (slot === "thai-pads" && answers.budget !== "loaded" && answers.level !== "competing") return null;
    let pool = catalog.products.filter((product) => product.slot === slot && profileOk(product));
    if (slot === "mouthguard" && answers.have.includes("mouthguard")) {
      pool = pool.filter((product) => product.alsoWhenOwned === "mouthguard");
    }
    pool = collapseGroups(pool);
    if (slot === "gym-bag") return pickBag(pool);
    if (slot === "shin-guards" || slot === "groin") return pickFit(pool, slot);
    if (slot === "headgear" && pool.length) {
      const pricey = pool.filter((product) => product.priceTier === "premium").sort(byPriority);
      const cheaper = pool.filter((product) => product.priceTier !== "premium").sort(byCheapest);
      const usePricey = answers.budget !== "lean" && answers.spar === "hard" && pricey.length;
      const primary = usePricey ? pricey[0] : (cheaper[0] || pricey[0]);
      const rest = usePricey ? pool : cheaper;
      return pickFrom(primary, rest, !tierAllowed(answers.budget, primary.priceTier));
    }
    if (!pool.length) return null;
    if (answers.budget === "lean") return pickCheapest(pool);
    const tiered = pool.filter((product) => tierAllowed(answers.budget, product.priceTier));
    let primary = null;
    let stretch = false;
    if (tiered.length) {
      let ranked = tiered.slice().sort(byPriority);
      if (slot === "gloves" && answers.spar === "hard") {
        const sparring = ranked.filter((product) => !isBagGlove(product));
        if (sparring.length) ranked = sparring;
      }
      primary = ranked[0];
    } else {
      primary = pool.slice().sort((a, b) => (TIER_RANK[a.priceTier] ?? 9) - (TIER_RANK[b.priceTier] ?? 9) || byPriority(a, b))[0];
      stretch = true;
    }
    const rest = pool.filter((product) => product !== primary && product.id !== primary.id);
    const peers = rest
      .filter((product) => tierAllowed(answers.budget, product.priceTier) || product.priceTier === primary.priceTier)
      .sort(byPriority);
    let alternates = peers.slice(0, alternateLimit);
    if (alternates.length < alternateLimit) {
      const higher = rest
        .filter((product) => !alternates.includes(product) && (TIER_RANK[product.priceTier] ?? 9) === (TIER_RANK[primary.priceTier] ?? 9) + 1)
        .sort(byPriority);
      alternates = alternates.concat(higher).slice(0, alternateLimit);
    }
    if (slot === "gloves" && answers.spar !== "hard") {
      const bagGlove = pool.filter(isBagGlove).sort(byPriority)[0];
      if (bagGlove && bagGlove.id !== primary.id && !alternates.some((product) => product.id === bagGlove.id)) {
        const kept = alternates.filter((product) => product.discount_code);
        const others = alternates.filter((product) => product.id !== bagGlove.id && !kept.includes(product));
        alternates = [bagGlove, ...kept, ...others].slice(0, alternateLimit);
      }
    }
    return toProductItem(primary, stretch, alternates.map(toAlternate));
  }

  const picked = slots.map(pickSlot).filter(Boolean);

  const tips = [];
  for (const tip of catalog.tips || []) {
    if (tip.showWhenOwned) continue;
    if (answers.budget === "lean" && (tip.slot === "gym-bag" || tip.showWith === "gym-bag" || (tip.slot && !slots.includes(tip.slot)))) continue;
    if (tip.sports && !tip.sports.includes(answers.sport)) continue;
    if (tip.showWith) {
      if (!picked.some((item) => item.slot === tip.showWith)) continue;
    } else if (tip.slot && picked.some((item) => item.slot === tip.slot)) {
      continue;
    } else if (tip.slot === "headgear") {
      if (answers.spar === "no" || answers.sport === "bjj") continue;
    } else if (tip.levels && !tip.levels.includes(answers.level)) continue;
    if (tip.fallbackFor && picked.some((item) => item.slot === tip.fallbackFor)) continue;
    let note = tip.note || "";
    if (tip.slot === "gym-bag" && (answers.travel === "walk" || answers.travel === "bike")) {
      note = "The guides don't list a compact backpack. Look for one you can carry on a bike or on transit, in the size above.";
    }
    if (tip.notesBySport && tip.notesBySport[answers.sport]) {
      note = tip.notesBySport[answers.sport];
    }
    if (tip.notesByLevel && tip.notesByLevel[answers.level] && tip.slot !== "gym-bag") {
      note = tip.notesByLevel[answers.level];
    }
    tips.push({
      kind: "tip",
      id: tip.id,
      slot: tip.slot || tip.category,
      category: tip.category || tip.slot,
      section: tip.section || "train",
      title: tip.title,
      note,
      bestFor: null,
      priceNote: null,
      priceTier: null,
      affiliateUrl: null,
      sources: [],
      stretch: false,
      sort: tip.sort ?? 0,
      checklist: tip.checklist !== false,
      showWith: tip.showWith || null,
    });
  }

  const items = [...picked, ...tips];
  const sections = [];
  for (const section of sectionsMeta) {
    const sectionItems = items
      .filter((item) => item.section === section.id)
      .sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
    if (!sectionItems.length) continue;
    sections.push({ id: section.id, title: section.title, lede: section.lede, items: sectionItems });
  }

  const checklistLabels = {
    ...(catalog.slotLabels || {}),
    care: "Glove deodorizer",
    recovery: "Recovery tool",
  };
  const checklist = [];
  const seenSlots = new Set();
  for (const section of sections) {
    for (const item of section.items) {
      if (item.checklist === false || item.showWith) continue;
      if (seenSlots.has(item.slot)) continue;
      seenSlots.add(item.slot);
      checklist.push({
        slot: item.slot,
        label: checklistLabels[item.slot] || item.title,
        kind: item.kind,
      });
    }
  }
  const summary = `A ${BUDGET_PHRASE[answers.budget]} ${SPORT_LABEL[answers.sport]} bag for someone ${LEVEL_PHRASE[answers.level]}.`;

  return {
    summary,
    chips: [SPORT_LABEL[answers.sport], LEVEL_CHIP[answers.level], BUDGET_CHIP[answers.budget]],
    size: recommendBagSize(answers, checklist.map((item) => item.slot)),
    loanerNote: answers.budget === "lean" && answers.spar !== "no" ? LOANER_NOTE : null,
    checklist,
    sections,
    counts: {
      products: items.filter((item) => item.kind === "product").length,
      alternates: items.reduce((sum, item) => sum + ((item.alternates || []).length), 0),
      tips: items.filter((item) => item.kind === "tip").length,
    },
  };
}
