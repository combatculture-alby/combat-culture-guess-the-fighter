/**
 * Gift ideas from Alby's Gift Picks Sheet.
 * Tier comes from the sheet. A blank price stays blank.
 */

export const TIERS = [
  { id: "under-25", label: "Under $25", min: 0, max: 25 },
  { id: "25-50", label: "$25–$50", min: 25, max: 50 },
  { id: "50-75", label: "$50–$75", min: 50, max: 75 },
  { id: "75-150", label: "$75–$150", min: 75, max: 150 },
  { id: "150-200", label: "$150–$200", min: 150, max: 200 },
  { id: "200-300", label: "$200–$300", min: 200, max: 300 },
];

export function money(amount) {
  if (amount == null || Number.isNaN(amount)) return "Check price";
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(2)}`;
}

export function inTier(price, tier) {
  if (price == null) return false;
  if (tier.min === 0) return price > 0 && price <= tier.max;
  return price > tier.min && price <= tier.max;
}

function tierById(id) {
  return TIERS.find((tier) => tier.id === id);
}

function toGift(item) {
  return {
    id: item.id,
    name: item.name,
    price: item.price,
    priceLabel: money(item.price),
    url: item.url,
    linkType: item.linkType,
    why: item.why,
    promo: item.promo || "",
    note: item.note || "",
  };
}

function byPrice(a, b) {
  if (a.price == null && b.price == null) return a.name.localeCompare(b.name);
  if (a.price == null) return 1;
  if (b.price == null) return -1;
  return a.price - b.price || a.name.localeCompare(b.name);
}

export function packageTotal(catalog, pack) {
  const byId = new Map(catalog.items.map((item) => [item.id, item]));
  const items = pack.itemIds.map((id) => byId.get(id)).filter(Boolean);
  const missing = items.some((item) => item.price == null);
  const total = missing
    ? null
    : Math.round(items.reduce((sum, item) => sum + item.price, 0) * 100) / 100;
  return { items, total };
}

export function findGifts(catalog, answers) {
  const tier = tierById(answers.budget);
  if (answers.kind === "care") {
    const built = (catalog.packages || []).map((pack) => {
      const priced = packageTotal(catalog, pack);
      return {
        id: pack.id,
        name: pack.name,
        tier: pack.tier,
        total: priced.total,
        totalLabel: priced.total == null ? "" : money(priced.total),
        items: priced.items.map(toGift),
      };
    });
    const exact = built.filter((pack) => pack.tier === tier.id);
    const fitting = built.filter((pack) => pack.total != null && pack.total <= tier.max);
    const packs = exact.length ? exact : fitting.slice(-1);
    return { picks: [], packages: packs, tier, fallback: false };
  }

  const inBand = (catalog.items || []).filter((item) => item.headline && item.tier === tier.id);
  const sportMatch = inBand.filter((item) => (item.sports || []).includes(answers.sport));
  const kindMatch = sportMatch.filter(
    (item) => answers.kind === "surprise" || (item.kinds || []).includes(answers.kind),
  );
  const chosen = kindMatch.length ? kindMatch : sportMatch;
  const picks = chosen.slice().sort(byPrice).map(toGift);
  return { picks, packages: [], tier, fallback: kindMatch.length === 0 && sportMatch.length > 0 };
}

export function tierCounts(catalog) {
  return TIERS.map((tier) => {
    const items = (catalog.items || []).filter((item) => item.tier === tier.id);
    return {
      id: tier.id,
      label: tier.label,
      count: items.length,
      affiliate: items.filter((item) => item.linkType === "affiliate").length,
      plain: items.filter((item) => item.linkType === "plain").length,
      unpriced: items.filter((item) => item.price == null).length,
      items,
    };
  });
}
