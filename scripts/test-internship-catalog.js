import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  domainCatalog,
  getAvailableDomains,
  getInternshipCategory,
  getInternshipPlan
} from "../js/internship-catalog.js";

const expectedPlans = {
  "short-term": [
    ["short-basic", 0, 2],
    ["short-professional", 9900, 4],
    ["short-premium", 29900, 6]
  ],
  "long-term": [
    ["long-basic", 0, 8],
    ["long-professional", 19900, 12],
    ["long-premium", 39900, 16]
  ],
  summer: [
    ["summer-basic", 0, 4],
    ["summer-professional", 14900, 6],
    ["summer-premium", 34900, 8]
  ]
};
const expectedAvailableDomainCounts = {
  "short-term": 60,
  "long-term": 59,
  summer: 62
};

assert.ok(domainCatalog.length >= 100, "catalog includes the expanded set of unique domains");
assert.equal(new Set(domainCatalog.map(({ id }) => id)).size, domainCatalog.length, "domain IDs are unique");
assert.ok(domainCatalog.every(({ id, name, branches, enabled, availabilityStatus }) =>
  id && name && Array.isArray(branches) && typeof enabled === "boolean" && availabilityStatus
), "each domain has stable identifying and availability fields");
assert.ok(domainCatalog.filter(({ enabled, availabilityStatus }) =>
  enabled && availabilityStatus === "available"
).length >= 36, "active catalog domains remain available across the platform");
assert.ok(domainCatalog.filter(({ enabled, availabilityStatus }) =>
  !enabled && availabilityStatus === "planned"
).length > 0, "planned domains remain disabled until their resources are ready");

for (const [categoryId, plans] of Object.entries(expectedPlans)) {
  const category = getInternshipCategory(categoryId);
  assert.ok(category, `${categoryId} category exists`);
  assert.equal(getAvailableDomains(categoryId).length, expectedAvailableDomainCounts[categoryId],
    `${categoryId} exposes the complete supported domain catalog`);
  assert.ok(category.domains.length >= 36, `${categoryId} has at least 36 catalogued domains`);
  assert.deepEqual(category.plans.map(({ id, pricePaise, weeks }) => [id, pricePaise, weeks]), plans);
  assert.equal(category.enrollment.enabled, true, `${categoryId} enrollment interface remains available`);
  assert.equal(category.payment.checkoutEnabled, true, `${categoryId} checkout interface remains available`);
  assert.ok(category.plans.every((plan) => plan.certificateIncluded && plan.durationDays === plan.weeks * 7));
  assert.deepEqual(category.plans.map(({ instantPdfIncluded }) => instantPdfIncluded), [false, false, true]);
  assert.ok(category.domains.every((domain) =>
    domain.project && domain.projectRequirements?.length && domain.evaluationCriteria?.length
  ), `${categoryId} catalog domains have a project brief and evaluation criteria`);
  assert.ok(getAvailableDomains(categoryId).every((domain) =>
    domain.projectBrief?.requirements?.length && domain.projectBrief?.evaluationCriteria?.length
  ), `${categoryId} selectable domains have a complete project brief and rubric`);
  assert.ok(category.domains.filter((domain) => domain.reviewRequired).every((domain) =>
    domain.enabled === false && domain.availabilityStatus === "planned"
  ), `${categoryId} review-required domains are not enrollable`);
  for (const [planId] of plans) {
    assert.equal(getInternshipPlan(categoryId, planId)?.id, planId);
  }
  assert.equal(category.plans.length, 3, `${categoryId} must define 3 plans`);
  assert.equal(new Set(category.plans.map(({ id }) => id)).size, 3);
  assert.equal(category.plans.filter(({ recommended }) => recommended).length, 1);
}

const categoryPageSource = await readFile(new URL("../js/category-page.js", import.meta.url), "utf8");
assert.doesNotMatch(categoryPageSource, /additional domains are still under review/i,
  "category pages do not expose internal domain-review status");
assert.match(categoryPageSource, /startStatsCounters\(app\)/,
  "category pages use the shared statistics counter");
const statsCounterSource = await readFile(new URL("../js/stats-counter.js", import.meta.url), "utf8");
assert.match(statsCounterSource, /prefers-reduced-motion/);
assert.match(statsCounterSource, /IntersectionObserver/);

const instant = getInternshipCategory("instant");
assert.equal(instant.payment.currentLiveAmountPaise, 100, "Instant checkout keeps its existing ₹1 charge");
assert.deepEqual(instant.plans.map(({ id, displayPriceINR }) => [id, displayPriceINR]), [
  ["instant-basic", 99],
  ["instant-qr", 199],
  ["instant-vip", 299]
]);

for (const [categoryId, path] of [
  ["short-term", "../short-term-internships/index.html"],
  ["long-term", "../long-term-internships/index.html"],
  ["summer", "../summer-internships/index.html"]
]) {
  const html = await readFile(new URL(path, import.meta.url), "utf8");
  assert.match(html, new RegExp(`<body[^>]*data-category-id="${categoryId}"`), `${categoryId} page is wired to its category`);
  assert.match(html, /category-page\.js/, `${categoryId} page loads the shared category storefront`);
}

console.log(`Catalog checks passed: ${domainCatalog.length} domains, ${Object.keys(expectedPlans).length} categories.`);
