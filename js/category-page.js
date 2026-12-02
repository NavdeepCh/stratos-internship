import { getInternshipCategory } from "./internship-catalog.js?v=dp1";

const categoryId = document.body.dataset.categoryId;
const category = getInternshipCategory(categoryId);
const app = document.querySelector("#categoryApp");
const selectionStorageKey = `stratosCategorySelection:${categoryId}`;
const headings = {
  "short-term": ["Build Real Skills.", "Make Every Week Count."],
  "long-term": ["Build Expertise.", "Create Your Career Advantage."],
  summer: ["Turn Your Summer Into", "a Career Advantage."]
};
const themeColors = { green: "#4d8060", blue: "#5476a8", amber: "#c27b1f" };
const filters = [
  { id: "all", label: "All Domains" },
  { id: "CSE / IT", label: "CSE / IT" },
  { id: "AI / Data Science", label: "AI / Data Science" },
  { id: "ECE", label: "ECE" },
  { id: "EEE", label: "EEE" },
  { id: "Mechanical", label: "Mechanical" },
  { id: "Civil", label: "Civil" },
  { id: "Business", label: "Business" },
  { id: "Creative", label: "Creative" }
];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function htmlList(items = []) {
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function formatPrice(pricePaise) {
  return pricePaise === 0 ? "FREE" : `₹${(pricePaise / 100).toLocaleString("en-IN")}`;
}

function formatDuration(weeks) {
  return `${weeks} ${weeks === 1 ? "week" : "weeks"}`;
}

function planById(id) {
  return category.plans.find((plan) => plan.id === id) || null;
}

function domainById(id) {
  return category.domains.find((domain) => domain.id === id) || null;
}

function renderDomain(item) {
  const skills = (item.skills || []).join(" · ");
  const branches = item.branches || [item.branch].filter(Boolean);
  const details = [
    item.overview && `<p>${escapeHtml(item.overview)}</p>`,
    item.objectives?.length && `<h4>Learning objectives</h4>${htmlList(item.objectives)}`,
    item.milestones?.length && `<h4>Example milestones</h4>${htmlList(item.milestones)}`,
    item.deliverables?.length && `<h4>Expected deliverables</h4>${htmlList(item.deliverables)}`,
    item.evaluationCriteria?.length && `<h4>Evaluation criteria</h4>${htmlList(item.evaluationCriteria)}`,
    item.specializations?.length && `<p><strong>Specializations:</strong> ${item.specializations.map(escapeHtml).join(" · ")}</p>`
  ].filter(Boolean).join("");
  const searchable = [
    item.name, item.description, item.project, skills, ...(item.keywords || []), ...branches,
    ...(item.objectives || []), ...(item.projectRequirements || [])
  ].join(" ").toLowerCase();
  return `<article class="domain-card" data-domain-card="${escapeHtml(item.id)}" data-domain-search="${escapeHtml(searchable)}" data-domain-branches="${escapeHtml(branches.join("|"))}">
    <div class="domain-card-content">
      <span class="domain-icon" aria-hidden="true">${escapeHtml(item.emoji)}</span>
      <h3>${escapeHtml(item.name)}</h3>
      <p class="domain-branch-tags">${branches.map((branch) => `<span>${escapeHtml(branch)}</span>`).join("")}</p>
      <p class="domain-description">${escapeHtml(item.description)}</p>
      <p class="domain-project"><strong>Project:</strong> ${escapeHtml(item.project)}</p>
      <p class="domain-card-value"><strong>Skills:</strong> ${escapeHtml(skills)}</p>
      ${details ? `<details class="domain-more"><summary>Project brief, objectives and evaluation</summary><div>${details}</div></details>` : ""}
      <button class="button button-outline domain-select" type="button" data-select-domain="${escapeHtml(item.id)}" aria-pressed="false">Select domain</button>
    </div>
  </article>`;
}

function renderFormPlan(plan, index) {
  const isFree = plan.pricePaise === 0;
  const duration = formatDuration(plan.weeks);
  return `<label class="package-option${index === 0 ? " package-option-selected" : ""}" data-package-option="${escapeHtml(plan.id)}">
    <input type="radio" name="plan" value="${escapeHtml(plan.id)}"${index === 0 ? " checked" : ""} required>
    <span class="package-option-copy"><strong>${escapeHtml(plan.name)}</strong><small>${duration}</small></span>
    <strong class="package-option-price">${formatPrice(plan.pricePaise)}</strong>
  </label>`;
}

function renderPlan(plan) {
  const isPremium = plan.id.endsWith("-premium");
  const isFree = plan.pricePaise === 0;
  const label = isFree ? "Select Basic — Free" : `Select ${escapeHtml(plan.name)}`;
  const badges = [
    plan.recommended && `<span class="plan-recommendation">${escapeHtml(plan.recommendationLabel || "Recommended")}</span>`,
    isPremium && `<span class="premium-badge">Premium benefits</span>`
  ].filter(Boolean).join("");
  return `<article class="plan-card${plan.recommended ? " plan-card-recommended" : ""}${isPremium ? " plan-card-premium" : ""}${isFree ? " plan-card-free" : ""}" data-plan-card="${escapeHtml(plan.id)}">
    <div class="plan-badges">${badges}</div>
    <p class="eyebrow">${escapeHtml(plan.level)}</p>
    <h3>${escapeHtml(plan.name)}</h3>
    <p class="plan-duration">${formatDuration(plan.weeks)}</p>
    <p class="plan-price">${formatPrice(plan.pricePaise)}${!isFree ? '<span> one-time</span>' : ""}</p>
    <p class="plan-scope">${escapeHtml(plan.projectScope)}</p>
    <p class="plan-meta">${plan.milestones ? `${plan.milestones} project milestones` : "Project-based internship"} · ${plan.evaluationPriority ? "Priority evaluation" : "Standard evaluation"}</p>
    <ul>${plan.benefits.map((benefit) => `<li>${escapeHtml(benefit)}</li>`).join("")}</ul>
    <p class="plan-no-hidden">No hidden charges</p>
    <button class="button ${isPremium ? "button-premium" : isFree ? "button-free" : "button-plan"}" type="button" data-select-plan="${escapeHtml(plan.id)}">${label}</button>
  </article>`;
}

function comparisonValue(plan, feature) {
  switch (feature) {
    case "Price": return plan.pricePaise === 0 ? "₹0" : formatPrice(plan.pricePaise);
    case "Duration": return formatDuration(plan.weeks);
    case "Project scope": return plan.level;
    case "Milestones": return plan.milestones ? `${plan.milestones} milestones` : "Project submission";
    case "Evaluation": return plan.evaluationPriority ? "Detailed feedback · priority queue" : plan.pricePaise === 0 ? "Completion evaluation" : "Evaluation feedback";
    case "Completion certificate": return "After successful evaluation and approval";
    case "Enrollment PDF": return plan.instantPdfIncluded ? "After verified payment" : "Not included";
    case "QR verification": return plan.certificateIncluded ? "Included with issued certificate" : "Not included";
    default: return "Included";
  }
}

function renderComparison() {
  const features = ["Price", "Duration", "Project scope", "Milestones", "Evaluation", "Completion certificate", "Enrollment PDF", "QR verification", "No hidden charges"];
  return `<div class="comparison-table-wrap"><table class="comparison-table">
    <caption class="sr-only">${escapeHtml(category.name)} plan comparison</caption>
    <thead><tr><th scope="col">Plan feature</th>${category.plans.map((plan) => `<th scope="col">${escapeHtml(plan.name)}</th>`).join("")}</tr></thead>
    <tbody>${features.map((feature) => `<tr><th scope="row">${feature}</th>${category.plans.map((plan) => `<td>${escapeHtml(comparisonValue(plan, feature))}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

function startCountAnimations() {
  const counters = app.querySelectorAll("[data-count-target]");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animate = (element) => {
    const target = Number(element.dataset.countTarget);
    if (reduceMotion || !Number.isFinite(target)) {
      element.textContent = String(target);
      return;
    }
    const started = performance.now();
    const tick = (now) => {
      const progress = Math.min((now - started) / 650, 1);
      element.textContent = String(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if (!("IntersectionObserver" in window)) {
    counters.forEach(animate);
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        animate(entry.target);
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.3 });
  counters.forEach((element) => observer.observe(element));
}

if (!category || !app || !headings[categoryId]) {
  throw new Error(`Unknown internship category: ${categoryId || "(missing)"}`);
}

document.documentElement.style.setProperty("--category-accent", themeColors[category.theme]);
document.body.classList.add("category-page", `category-${category.theme}`);
document.title = `${category.name} Programs | Stratos Global Education`;

const durationRange = category.plans.map((plan) => plan.weeks);
const durationText = `${Math.min(...durationRange)}–${Math.max(...durationRange)} weeks`;
const activeDomains = category.domains.filter((item) =>
  item.enabled && item.availabilityStatus === "available" && !item.reviewRequired
);
const reviewDomains = category.domains.length - activeDomains.length;
const heroIcon = categoryId === "short-term" ? "🌱" : categoryId === "long-term" ? "🧭" : "☀️";
const categoryLinks = [
  { href: "/#pricing", label: "Instant Internship" },
  { href: "/short-term-internships/", label: "Short-Term" },
  { href: "/long-term-internships/", label: "Long-Term" },
  { href: "/summer-internships/", label: "Summer" }
];
const categoryLinkMarkup = categoryLinks.map(({ href, label }) =>
  `<a href="${href}"${href === category.route ? ' aria-current="page"' : ""}>${label}</a>`
).join("");

app.innerHTML = `
  <div class="announcement-strip">
    <span>${escapeHtml(category.name)} · ${category.domains.length} catalogued project domains · virtual learning</span>
    <span>Availability checked securely before registration</span>
  </div>
  <header class="site-header">
    <a class="brand" href="/" aria-label="Stratos Global Education home">
      <img src="/stratos-logo.svg" alt="" width="44" height="44">
      <span>STRATOS<small>GLOBAL EDUCATION</small></span>
    </a>
    <nav class="desktop-nav" aria-label="Main navigation">
      <a href="/">Home</a>
      <details class="program-menu"><summary>Programs</summary><div class="program-menu-list">${categoryLinkMarkup}</div></details>
      <a href="#domains">Domains</a><a href="#plans">Plans</a><a href="#how">How it works</a>
      <a href="/my-internships">My Internships</a>
      <a class="button button-primary" href="#domains">Explore Domains</a>
    </nav>
    <nav class="mobile-nav" aria-label="Quick navigation">
      <a href="/">Home</a>${categoryLinkMarkup}<a href="#domains">Domains</a><a href="#plans">Plans</a><a href="/my-internships">My Internships</a><a href="#domains">Apply</a>
    </nav>
  </header>

  <main>
    <section class="hero">
      <div class="hero-content">
        <p class="release-version-tag" data-release-version="DP 1">Deployment check · DP 1</p>
        <p class="eyebrow">${escapeHtml(category.name)} · VIRTUAL PROGRAM</p>
        <h1><span>${headings[categoryId][0]}</span><em>${headings[categoryId][1]}</em></h1>
        <p class="hero-description">${escapeHtml(category.description)} Explore domains and compare plans before choosing a project.</p>
        <div class="hero-facts">
          <span>${durationText}</span>          <span>${category.domains.length} catalogued domains</span><span>Virtual · project-based</span><span>Free plan listed</span>
        </div>
        <div class="hero-actions">
          <a class="button button-primary" href="#domains">Explore Domains <span aria-hidden="true">→</span></a>
          <a class="button button-secondary" href="#plans">View Plans</a>
        </div>
        <p class="availability-message" id="availabilityMessage" role="status" aria-live="polite">Registration and checkout availability are confirmed securely when you submit. No payment is started until the backend approves the selected plan.</p>
      </div>
      <aside class="overview-card" aria-label="${escapeHtml(category.name)} overview">
        <div class="overview-card-heading">
          <div><p class="eyebrow">${escapeHtml(category.name)} OVERVIEW</p><h2>Learn by building.</h2></div>
          <span class="overview-icon" aria-hidden="true">${heroIcon}</span>
        </div>
        <div class="overview-duration"><span>Program duration</span><strong>${durationText}</strong></div>
        <ul class="overview-features">
          <li><span aria-hidden="true">▦</span><span><strong>${activeDomains.length} reviewed project briefs</strong><small>${reviewDomains} additional domains are still under review</small></span></li>
          <li><span aria-hidden="true">◈</span><span><strong>3 internship plans</strong><small>One free option and two paid options</small></span></li>
          <li><span aria-hidden="true">⌘</span><span><strong>Virtual internship</strong><small>Project-based learning</small></span></li>
          <li><span aria-hidden="true">✓</span><span><strong>Completion certificate</strong><small>After successful project evaluation and approval</small></span></li>
        </ul>
        <a class="button overview-cta" href="#domains">Explore available domains <span aria-hidden="true">→</span></a>
      </aside>
    </section>

    <section class="stats-strip" aria-label="Program statistics">
      <div><strong data-count-target="${category.domains.length}">0</strong><span>Catalogued domains</span></div>
      <div><strong data-count-target="${activeDomains.length}">0</strong><span>Reviewed project briefs</span></div>
      <div><strong data-count-target="3">0</strong><span>Internship plans</span></div>
      <div><strong>${durationText}</strong><span>Program duration</span></div>
    </section>

    <section class="section domains-section" id="domains" aria-labelledby="domains-title">
      <div class="section-heading">
        <p class="eyebrow">${category.domains.length} CATALOGUED DOMAINS</p>
        <h2 id="domains-title">Explore a project that fits</h2>
        <p>Search and filter the available domains. Each includes example skills and project work; your selection is saved on this device until enrollment.</p>
      </div>
      <div class="domain-tools">
        <label class="domain-search">Search domains
          <input type="search" id="domainSearch" placeholder="Try web development or data science" autocomplete="off">
        </label>
        <div class="domain-filters" role="group" aria-label="Filter domains">
          ${filters.map((filter, index) => `<button type="button" class="domain-filter" data-domain-filter="${filter.id}" aria-pressed="${index === 0}">${filter.label}</button>`).join("")}
          <button type="button" class="text-button" data-clear-domain-filters>Clear filters</button>
        </div>
      </div>
      <p class="domain-results" id="domainResults" role="status" aria-live="polite"></p>
      <div class="domains-grid">${category.domains.map(renderDomain).join("")}</div>
      <p class="no-domain-results" hidden>No domains match your search. Try another term or choose All domains.</p>
      <button class="button button-secondary show-more-domains" type="button" data-show-more-domains hidden>Show more domains</button>
      <p class="selection-summary" aria-live="polite">Selected domain: <strong data-selected-domain>Choose a domain</strong><button class="text-button" type="button" data-change-domain hidden>Change selection</button></p>
      <p class="domain-status" id="domainStatus" role="status" aria-live="polite"></p>
    </section>

    <section class="section plans-section" id="plans" aria-labelledby="plans-title">
      <div class="section-heading">
        <p class="eyebrow">TRANSPARENT PLAN OPTIONS</p>
        <h2 id="plans-title">Choose your internship plan</h2>
        <p>Every plan includes project evaluation and a completion certificate after successful evaluation and approval. Premium plans also include an enrollment-confirmation PDF after payment verification.</p>
      </div>
      <div class="selected-domain-panel" aria-live="polite">
        <span>Selected domain</span><strong data-plan-domain>Choose a domain above</strong>
        <button class="text-button" type="button" data-change-domain>Change domain</button>
      </div>
      <div class="plans-grid">${category.plans.map(renderPlan).join("")}</div>
      <p class="plan-footnote">All listed prices are one-time amounts in Indian rupees. The free plan has no payment requirement. Certificate issuance follows evaluation and approval; no hidden charges apply.</p>
    </section>

    <section class="section comparison-section" aria-labelledby="comparison-title">
      <div class="section-heading"><p class="eyebrow">COMPARE BEFORE YOU CHOOSE</p><h2 id="comparison-title">Plan comparison</h2></div>
      ${renderComparison()}
    </section>

    <section class="section benefits-section" aria-labelledby="benefits-title">
      <div class="section-heading"><p class="eyebrow">A PRACTICAL LEARNING PATH</p><h2 id="benefits-title">What every plan is built around</h2><p>Clear project requirements, deliverables, and evaluation standards.</p></div>
      <div class="benefit-grid">
        <article class="benefit-card"><span aria-hidden="true">01</span><h3>Focused learning</h3><p>Choose one domain and work through a project scope aligned with your plan.</p></article>
        <article class="benefit-card"><span aria-hidden="true">02</span><h3>Clear deliverables</h3><p>Receive project guidelines and submit the required work and documentation.</p></article>
        <article class="benefit-card"><span aria-hidden="true">03</span><h3>Reviewed work</h3><p>Completion is determined by evaluation of submitted project requirements, not payment alone.</p></article>
        <article class="benefit-card"><span aria-hidden="true">04</span><h3>Certificate eligibility</h3><p>All plans are eligible for a completion certificate after successful evaluation and approval.</p></article>
      </div>
    </section>

    <section class="section workflow-section" id="how" aria-labelledby="workflow-title">
      <div class="section-heading"><p class="eyebrow">HOW IT WORKS</p><h2 id="workflow-title">A clear project journey</h2></div>
      <ol class="workflow-grid">
        <li><span>01</span><h3>Choose a domain</h3><p>Compare the available subjects and select one focus for your internship.</p></li>
        <li><span>02</span><h3>Enroll in a plan</h3><p>Confirm your verified account, project choice, duration, and payment amount if applicable.</p></li>
        <li><span>03</span><h3>Receive project requirements</h3><p>Project scope and deliverables are provided after enrollment is confirmed.</p></li>
        <li><span>04</span><h3>Submit your project</h3><p>Use the project submission form when the program team shares its configured link.</p></li>
        <li><span>05</span><h3>Complete evaluation</h3><p>Certificates become available only after successful evaluation and approval.</p></li>
      </ol>
    </section>

    <section class="section submission-section" aria-labelledby="submission-title">
      <div class="submission-panel">
        <div><p class="eyebrow">PROJECT SUBMISSION</p><h2 id="submission-title">Your work is reviewed by the program team</h2>
          <p>Project submission uses a category-specific Google Form shared by the program team. The form URL is not configured yet, so submissions are temporarily unavailable. Opening a form link never marks work as submitted; the team records submission and evaluation status separately.</p>
        </div>
        <div><h3>What happens next</h3><ol><li>Receive your project brief and requirements at the start of the internship.</li><li>Submit the required work through the form link shared with you.</li><li>The program team records receipt, review, and any requested corrections.</li><li>Successful evaluation and approval determine certificate eligibility.</li></ol></div>
      </div>
    </section>

    <section class="section certificate-section" aria-labelledby="certificate-title">
      <div class="certificate-panel">
        <p class="eyebrow">CERTIFICATE AND DOCUMENTS</p>
        <h2 id="certificate-title">Completion is earned through evaluated work</h2>
        <p>Every plan includes a digital completion certificate after successful project completion, evaluation, and approval. Issued certificates include QR-based verification and a download from My Internships. Premium plans additionally include an enrollment confirmation PDF after verified payment; it is not a completion certificate and does not replace project requirements.</p>
      </div>
    </section>

    <section class="section faq-section" aria-labelledby="faq-title">
      <div class="section-heading"><p class="eyebrow">FAQ</p><h2 id="faq-title">Common questions</h2></div>
      <div class="faq-list">
        <details><summary>What is included in the free plan?</summary><p>The Basic plan includes the listed project, guidelines, submission, evaluation, and completion tracking. A completion certificate is issued after successful evaluation and approval.</p></details>
        <details><summary>When is a completion certificate issued?</summary><p>Only after required project work is completed, evaluated, and approved. Registration or payment alone does not qualify.</p></details>
        <details><summary>What does the Premium enrollment PDF mean?</summary><p>It is an enrollment confirmation generated after successful payment verification. It is not a completion certificate and does not bypass completion or evaluation requirements.</p></details>
        <details><summary>Can I enroll in this category now?</summary><p>Enrollment is available only when the secure backend confirms support for the chosen domain, plan, and required services.</p></details>
        <details><summary>Are the listed project examples guaranteed assignments?</summary><p>No. Examples illustrate the type of work; the assigned project brief and requirements must be confirmed when enrollment is available.</p></details>
        <details><summary>How do I submit my project?</summary><p>The program team shares the relevant Google Form URL. A form URL has not yet been configured for this category, so submissions are temporarily unavailable.</p></details>
        <details><summary>Are deadlines or seat limits active?</summary><p>Deadlines and capacity are only shown when configured and enforced by the enrollment service. No seat counts or limited-time offers are fabricated.</p></details>
        <details><summary>Does this internship guarantee employment?</summary><p>No. The program provides project-based learning and does not promise employment or placement.</p></details>
        ${categoryId === "summer" ? `<details><summary>When does the summer batch start?</summary><p>Summer enrollment dates have not been configured, so no batch date is being advertised.</p></details>` : ""}
      </div>
    </section>

    <section class="section application-section" id="application" aria-labelledby="application-title">
      <div class="application-panel">
        <p class="eyebrow">APPLICATION STATUS</p>
        <h2 id="application-title">Enrollment & registration</h2>
        <p>Sign in with your Stratos account and complete the form. The registration service verifies category, domain, plan, and price before payment is considered.</p>
        <p class="application-selection">Selected plan: <strong data-selected-plan>None yet</strong> · Selected domain: <strong data-application-domain>None yet</strong></p>
        <p class="availability-message" role="status">No registration is created and no payment is started until the backend approves your selection.</p>
        <form id="enrollForm" class="enroll-form">
          <label>Full name<input name="fullName" required maxlength="120" autocomplete="name"></label>
          <label>Email<input name="email" type="email" required autocomplete="email"></label>
          <label>Mobile number (10 digits)<input name="phone" required pattern="[0-9]{10}" inputmode="numeric" autocomplete="tel-national"></label>
          <label>College / university<input name="college" required maxlength="180" autocomplete="organization"></label>
          <label>Academic branch<select name="academicBranch" required><option value="">Choose branch</option>${filters.slice(1).map((filter) => `<option value="${escapeHtml(filter.id)}">${escapeHtml(filter.label)}</option>`).join("")}</select></label>
          <label>Academic year<select name="academicYear" required><option value="">Choose year</option><option value="1">Year 1</option><option value="2">Year 2</option><option value="3">Year 3</option><option value="4">Year 4</option><option value="Graduate">Graduate</option></select></label>
          <label>Category<input value="${escapeHtml(category.name)}" readonly></label>
          <label>Domain<input id="formDomain" readonly required></label>
          <label>Package<input id="formPlan" readonly required></label>
          <label>Start date<input name="startDate" type="date" required></label>
          <label>End date<input id="endDate" name="endDate" type="date" readonly required></label>
          <label class="consent"><input type="checkbox" name="consent" required> I agree to project evaluation and processing of my registration details. Read the <a href="/privacy-policy">Privacy Policy</a> and <a href="/terms-and-conditions">Terms</a>.</label>
          <button class="button button-primary" type="submit">Continue securely</button>
          <p id="enrollStatus" role="status" aria-live="polite"></p>
        </form>
        <a class="button button-secondary" href="/sign-in?next=${encodeURIComponent(category.route + "#application")}">Sign in</a>
      </div>
    </section>
  </main>
  <aside class="mobile-apply-bar" aria-label="Internship actions">
    <span data-mobile-selection>Choose a domain to get started</span>
    <a class="button button-primary" href="#domains">Explore</a>
  </aside>
  <footer class="site-footer">
    <a class="brand" href="/"><img src="/stratos-logo.svg" alt="" width="40" height="40"><span>STRATOS<small>GLOBAL EDUCATION</small></span></a>
    <nav aria-label="Internship categories"><a href="/">Home</a><a href="/short-term-internships/">Short-Term</a><a href="/long-term-internships/">Long-Term</a><a href="/summer-internships/">Summer</a><a href="/my-internships">My Internships</a><a href="/certificate-verification">Verify document</a><a href="/about">About</a><a href="/contact">Contact</a><a href="/privacy-policy">Privacy</a><a href="/terms-and-conditions">Terms</a><a href="/refund-policy">Refund policy</a><a href="/certificate-eligibility-policy">Certificate eligibility</a><a href="/payment-and-delivery-policy">Payment and delivery</a></nav>
    <p>© ${new Date().getFullYear()} Stratos Global Education</p>
  </footer>`;

const main = app.querySelector("main");
const hero = main.querySelector(".hero");
const domainsSection = main.querySelector(".domains-section");
const applicationSection = main.querySelector(".application-section");
const registrationLayout = document.createElement("section");
registrationLayout.className = "registration-first";
registrationLayout.setAttribute("aria-label", `${category.name} registration`);
const registrationLeft = document.createElement("div");
registrationLeft.className = "registration-left";
main.insertBefore(registrationLayout, hero);
registrationLayout.append(registrationLeft, applicationSection);
registrationLeft.append(hero, domainsSection);
hero.classList.add("category-intro");
hero.querySelector(".overview-card")?.remove();
hero.querySelector(".hero-description").textContent = category.description;
hero.querySelector(".hero-facts").innerHTML = `
  <span>${durationText}</span>
  <span>${activeDomains.length} project domains</span>
  <span>Virtual · project-based</span>
  <span>Completion certificate after evaluation</span>`;
hero.querySelector(".hero-actions").innerHTML = `
  <a class="button button-primary" href="#application">Apply now <span aria-hidden="true">→</span></a>
  <a class="button button-secondary" href="#plans">Compare packages</a>`;
hero.querySelector("#availabilityMessage").textContent =
  "Choose a project and package here. Secure registration and payment availability are checked when you submit.";
app.querySelector(".desktop-nav .button").href = "#application";
app.querySelector(".desktop-nav .button").textContent = "Apply Now";
app.querySelector(".mobile-nav a:last-child").href = "#application";
app.querySelector(".mobile-nav a:last-child").textContent = "Apply Now";
domainsSection.querySelector(".section-heading").innerHTML = `
  <p class="eyebrow">${activeDomains.length} AVAILABLE PROJECT DOMAINS</p>
  <h2 id="domains-title">Choose your project</h2>
  <p>Search by subject or branch. Selecting a card updates the application form without clearing your details.</p>`;
domainsSection.querySelector(".domains-grid").innerHTML = activeDomains.map(renderDomain).join("");
domainsSection.querySelector("[data-selected-domain]").textContent = "Choose a domain";
main.querySelector("[data-plan-domain]").textContent = "Choose a domain";
main.querySelector(".stats-strip [data-count-target]")?.setAttribute("data-count-target", String(activeDomains.length));
main.querySelector(".stats-strip [data-count-target]").textContent = String(activeDomains.length);
main.querySelector(".stats-strip [data-count-target] + span").textContent = "Available project domains";
main.querySelectorAll(".stats-strip [data-count-target]")[1]?.setAttribute("data-count-target", String(activeDomains.length));
main.querySelectorAll(".stats-strip [data-count-target]")[1].textContent = String(activeDomains.length);
main.querySelectorAll(".stats-strip [data-count-target] + span")[1].textContent = "Supported domains";
app.querySelector(".mobile-apply-bar a").href = "#application";
app.querySelector(".mobile-apply-bar a").textContent = "Apply Now";
applicationSection.innerHTML = `
  <div class="application-panel">
    <p class="eyebrow">${escapeHtml(category.name)} · ENROLLMENT</p>
    <h2 id="application-title">Apply now</h2>
    <p class="application-intro">Complete one form to register. You can browse domains beside this form or search for one here.</p>
    <p class="application-selection" aria-live="polite">Selected: <strong data-selected-plan>Basic · ${formatDuration(category.plans[0].weeks)}</strong><span> · </span><strong data-application-domain>Choose a domain</strong></p>
    <form id="enrollForm" class="category-enrollment-form">
      <div class="registration-fields">
        <label>Full name<input name="fullName" required maxlength="120" autocomplete="name"></label>
        <label class="phone-field">Mobile number <span class="phone-prefix" id="mobilePrefix">+91</span><input name="phone" required pattern="[0-9]{10}" inputmode="numeric" maxlength="10" autocomplete="tel-national" aria-describedby="mobilePrefix"></label>
        <label>Email address<input name="email" type="email" required maxlength="254" autocomplete="email"></label>
        <label>College / institution<input name="college" required maxlength="180" autocomplete="organization"></label>
        <label>Academic branch<select name="academicBranch" required><option value="">Select branch</option>${filters.slice(1).map((filter) => `<option value="${escapeHtml(filter.id)}">${escapeHtml(filter.label)}</option>`).join("")}</select></label>
        <label>Academic year<select name="academicYear" required><option value="">Select year</option><option value="1">Year 1</option><option value="2">Year 2</option><option value="3">Year 3</option><option value="4">Year 4</option><option value="Graduate">Graduate</option></select></label>
        <label class="form-domain-field">Internship domain
          <input name="domain" id="formDomain" list="categoryDomainOptions" placeholder="Search or type a domain" required autocomplete="off">
          <datalist id="categoryDomainOptions">${activeDomains.map((domain) => `<option value="${escapeHtml(domain.name)}"></option>`).join("")}</datalist>
        </label>
      </div>
      <fieldset class="package-picker">
        <legend>Select package</legend>
        <div class="package-options">${category.plans.map(renderFormPlan).join("")}</div>
      </fieldset>
      <div class="date-fields">
        <label>Start date<input name="startDate" type="date" required></label>
        <label>End date<input id="endDate" name="endDate" type="date" readonly required></label>
      </div>
      <div class="payment-summary" aria-live="polite">
        <span>Amount payable</span><strong data-payment-total>${formatPrice(category.plans[0].pricePaise)}</strong>
        <small data-payment-duration>${formatDuration(category.plans[0].weeks)} · completion certificate after successful evaluation</small>
      </div>
      <label class="consent"><input type="checkbox" name="consent" required> I agree to the program terms and processing of my registration details. Read the <a href="/privacy-policy">Privacy Policy</a> and <a href="/terms-and-conditions">Terms</a>.</label>
      <button class="button button-primary enrollment-submit" type="submit" data-submit-button>Register for Free</button>
      <p class="availability-message form-auth-note">You can complete this form before signing in. If secure account verification is needed, your entries will be kept for this browser session.</p>
      <div class="mobile-verification-panel" data-mobile-verification hidden>
        <p>Verify the same mobile number you entered above. This protects your account and registration.</p>
        <label>6-digit verification code<input data-mobile-code inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"></label>
        <div><button class="button button-secondary" type="button" data-confirm-mobile>Verify mobile</button><button class="text-button" type="button" data-resend-mobile>Send a new code</button></div>
      </div>
      <div id="phoneAuthRecaptcha" class="phone-auth-recaptcha" aria-hidden="true"></div>
      <p id="enrollStatus" class="enrollment-status" role="status" aria-live="polite"></p>
      <div class="enrollment-recovery-actions" data-enrollment-actions hidden>
        <button class="button button-secondary" type="button" data-retry-payment>Retry payment</button>
        <button class="button button-outline" type="button" data-check-payment>Check payment status</button>
        <a class="button button-outline" href="/my-internships">View My Internships</a>
      </div>
    </form>
    <section class="enrollment-confirmation" data-enrollment-confirmation hidden aria-live="polite">
      <p class="confirmation-mark" aria-hidden="true">✓</p>
      <p class="eyebrow">REGISTRATION CONFIRMED</p>
      <h3>You’re enrolled</h3>
      <dl>
        <div><dt>Student</dt><dd data-confirmation-name></dd></div>
        <div><dt>Registration ID</dt><dd data-confirmation-id></dd></div>
        <div><dt>Internship</dt><dd data-confirmation-category></dd></div>
        <div><dt>Domain</dt><dd data-confirmation-domain></dd></div>
        <div><dt>Package</dt><dd data-confirmation-plan></dd></div>
        <div><dt>Duration</dt><dd data-confirmation-duration></dd></div>
        <div><dt>Dates</dt><dd data-confirmation-dates></dd></div>
        <div><dt>Payment status</dt><dd data-confirmation-payment></dd></div>
      </dl>
      <p data-confirmation-next-steps></p>
      <a class="button button-primary" href="/my-internships">View My Internships</a>
      <a class="button button-secondary" href="/">Return to homepage</a>
    </section>
  </div>`;

let selectedDomain = null;
let selectedPlan = category.plans[0];
let activeFilter = "all";
let showAllDomains = false;

function persistSelection(resumeEnrollment = false) {
  if (!selectedDomain && !selectedPlan) return;
  localStorage.setItem(selectionStorageKey, JSON.stringify({
    categoryId,
    domainId: selectedDomain?.id || null,
    planId: selectedPlan?.id || null,
    resumeEnrollment
  }));
}

function updateSelectionUI() {
  const domainName = selectedDomain?.name || "Choose a domain";
  app.querySelectorAll("[data-selected-domain]").forEach((node) => { node.textContent = domainName; });
  app.querySelectorAll("[data-plan-domain]").forEach((node) => {
    node.textContent = selectedDomain?.name || "Choose a domain";
  });
  app.querySelectorAll("[data-application-domain]").forEach((node) => { node.textContent = domainName; });
  app.querySelectorAll("[data-selected-plan]").forEach((node) => {
    node.textContent = selectedPlan
      ? `${selectedPlan.name} · ${formatDuration(selectedPlan.weeks)}`
      : "Choose a package";
  });
  app.querySelector("[data-mobile-selection]").textContent = selectedDomain
    ? `${selectedDomain.name}${selectedPlan ? ` · ${selectedPlan.name}` : ""}`
    : `${selectedPlan?.name || "Choose a package"} · choose a domain`;
  const domainInput = app.querySelector("#formDomain");
  if (domainInput && domainInput.value !== (selectedDomain?.name || "")) {
    domainInput.value = selectedDomain?.name || "";
  }
  const total = app.querySelector("[data-payment-total]");
  const duration = app.querySelector("[data-payment-duration]");
  const submitButton = app.querySelector("[data-submit-button]");
  if (selectedPlan) {
    total.textContent = formatPrice(selectedPlan.pricePaise);
    duration.textContent = `${formatDuration(selectedPlan.weeks)} · completion certificate after successful evaluation`;
    submitButton.textContent = selectedPlan.pricePaise === 0
      ? "Register for Free"
      : `Register & Pay ${formatPrice(selectedPlan.pricePaise)}`;
  }
  app.querySelectorAll("[data-domain-card]").forEach((card) => {
    const isSelected = card.dataset.domainCard === selectedDomain?.id;
    card.classList.toggle("domain-card-selected", isSelected);
    const button = card.querySelector("[data-select-domain]");
    button.setAttribute("aria-pressed", String(isSelected));
    button.textContent = isSelected ? "Selected" : "Select domain";
  });
  app.querySelectorAll("[data-plan-card]").forEach((card) => {
    const isSelected = card.dataset.planCard === selectedPlan?.id;
    card.classList.toggle("plan-card-selected", isSelected);
    const button = card.querySelector("[data-select-plan]");
    button.setAttribute("aria-pressed", String(isSelected));
    if (isSelected) button.setAttribute("aria-label", `${button.textContent}, selected`);
    else button.removeAttribute("aria-label");
  });
  app.querySelectorAll('input[name="plan"]').forEach((input) => {
    input.checked = input.value === selectedPlan?.id;
    input.closest(".package-option")?.classList.toggle("package-option-selected", input.checked);
  });
  app.querySelectorAll("[data-change-domain]").forEach((button) => { button.hidden = !selectedDomain; });
}

function filterDomains() {
  const query = app.querySelector("#domainSearch").value.trim().toLowerCase();
  const matching = [];
  app.querySelectorAll("[data-domain-card]").forEach((card) => {
    const matchesSearch = !query || card.dataset.domainSearch.includes(query);
    const matchesFilter = activeFilter === "all" || card.dataset.domainBranches.split("|").includes(activeFilter);
    if (matchesSearch && matchesFilter) matching.push(card);
  });
  const shown = showAllDomains ? matching.length : Math.min(matching.length, 6);
  matching.forEach((card, index) => {
    card.hidden = index >= shown;
  });
  app.querySelectorAll("[data-domain-card]").forEach((card) => {
    if (!matching.includes(card)) card.hidden = true;
  });
  app.querySelector("#domainResults").textContent = `${matching.length} matching ${matching.length === 1 ? "domain" : "domains"} · showing ${shown}.`;
  app.querySelector(".no-domain-results").hidden = matching.length !== 0;
  const showMore = app.querySelector("[data-show-more-domains]");
  showMore.hidden = matching.length <= shown;
  showMore.textContent = showAllDomains ? "Show fewer domains" : `Show ${matching.length - shown} more`;
}

function restoreSelection() {
  try {
    const stored = JSON.parse(localStorage.getItem(selectionStorageKey) || "null");
    if (stored?.categoryId !== categoryId) return false;
    selectedDomain = domainById(stored.domainId);
    if (selectedDomain?.enabled === false || selectedDomain?.reviewRequired) selectedDomain = null;
    selectedPlan = planById(stored.planId) || category.plans[0];
    updateSelectionUI();
    return stored.resumeEnrollment === true && selectedDomain && selectedPlan;
  } catch {
    return false;
  }
}

app.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const domainButton = target?.closest("[data-select-domain]");
  const planButton = target?.closest("[data-select-plan]");
  const changeButton = target?.closest("[data-change-domain]");

  if (changeButton) {
    app.querySelector("#domains").scrollIntoView({ behavior: "smooth", block: "start" });
    app.querySelector("#domainSearch").focus({ preventScroll: true });
    return;
  }

  if (domainButton) {
    selectedDomain = domainById(domainButton.dataset.selectDomain);
    if (!selectedDomain || selectedDomain.enabled === false || selectedDomain.reviewRequired) return;
    updateSelectionUI();
    app.querySelector("#domainStatus").textContent = `${selectedDomain.name} selected.`;
    persistSelection();
    return;
  }

  if (planButton) {
    selectedPlan = planById(planButton.dataset.selectPlan);
    if (!selectedPlan) return;
    updateSelectionUI();
    persistSelection();
    updateEndDate();
  }
});

app.querySelector("#domainSearch").addEventListener("input", filterDomains);
app.querySelectorAll("[data-domain-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.domainFilter;
    showAllDomains = false;
    app.querySelectorAll("[data-domain-filter]").forEach((filterButton) => {
      filterButton.setAttribute("aria-pressed", String(filterButton === button));
    });
    filterDomains();
  });
});
app.querySelector("[data-clear-domain-filters]").addEventListener("click", () => {
  activeFilter = "all";
  showAllDomains = false;
  app.querySelector("#domainSearch").value = "";
  app.querySelectorAll("[data-domain-filter]").forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === 0));
  });
  filterDomains();
});
app.querySelector("[data-show-more-domains]").addEventListener("click", (event) => {
  showAllDomains = !showAllDomains;
  filterDomains();
  event.currentTarget.focus();
});

const form = app.querySelector("#enrollForm");
const startDateInput = form.elements.namedItem("startDate");
const endDateInput = form.elements.namedItem("endDate");
const formDomainInput = form.elements.namedItem("domain");
const status = app.querySelector("#enrollStatus");
const recoveryActions = app.querySelector("[data-enrollment-actions]");
const pendingRegistrationKey = `stratosPendingCategoryRegistration:${categoryId}`;
let pendingPaymentRegistrationId = "";
try {
  pendingPaymentRegistrationId = sessionStorage.getItem(pendingRegistrationKey) || "";
} catch {
  setStatus("This browser cannot restore a previous payment attempt. Keep the current page open while continuing.", "error");
}
const today = new Date();
const todayLocal = new Date(today.getTime() - today.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
startDateInput.min = todayLocal;
startDateInput.value = todayLocal;

function saveFormDraft() {
  const values = Object.fromEntries(new FormData(form));
  try {
    sessionStorage.setItem(`stratosCategoryFormDraft:${categoryId}`, JSON.stringify(values));
  } catch {
    status.textContent = "Your browser could not save this form for recovery. Keep this page open while continuing.";
    status.dataset.kind = "error";
  }
}

function restoreFormDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`stratosCategoryFormDraft:${categoryId}`) || "null");
    if (!saved || typeof saved !== "object") return;
    for (const [name, value] of Object.entries(saved)) {
      const field = form.elements.namedItem(name);
      if (field && typeof value === "string" && name !== "plan") field.value = value;
      if (name === "consent" && value === "on") form.elements.namedItem("consent").checked = true;
      if (name === "plan") selectedPlan = planById(value) || selectedPlan;
    }
    const restoredDomain = domainById(saved.domainId) || activeDomains.find((item) => item.name === saved.domain);
    if (restoredDomain && activeDomains.some(({ id }) => id === restoredDomain.id)) selectedDomain = restoredDomain;
    updateSelectionUI();
  } catch {
    status.textContent = "A saved draft could not be restored. Your current entries remain available.";
    status.dataset.kind = "error";
  }
}

function setStatus(message, kind = "info") {
  status.textContent = message;
  status.dataset.kind = kind;
}

function setPendingRegistration(registrationId) {
  if (!registrationId) return;
  pendingPaymentRegistrationId = registrationId;
  try {
    sessionStorage.setItem(pendingRegistrationKey, registrationId);
  } catch {
    setStatus(`Registration ${registrationId} is saved. Keep this page open so you can finish or recover it.`, "error");
  }
  formDomainInput.disabled = true;
  app.querySelectorAll('input[name="plan"], [data-select-domain], [data-select-plan]').forEach((control) => {
    control.disabled = true;
  });
  form.querySelector("[data-submit-button]").disabled = true;
  form.querySelector("[data-submit-button]").textContent = "Registration saved · use options below";
  recoveryActions.hidden = true;
}

function showRecoveryActions(registrationId) {
  if (registrationId) setPendingRegistration(registrationId);
  if (pendingPaymentRegistrationId) {
    const paymentRequired = selectedPlan?.pricePaise > 0;
    app.querySelector("[data-retry-payment]").hidden = !paymentRequired;
    app.querySelector("[data-check-payment]").hidden = !paymentRequired;
    recoveryActions.hidden = false;
  }
}

function renderConfirmation(result, fields) {
  const registration = result.registration || result;
  app.querySelector("[data-confirmation-name]").textContent = fields.fullName;
  app.querySelector("[data-confirmation-id]").textContent = registration.registrationId;
  app.querySelector("[data-confirmation-category]").textContent = category.name;
  app.querySelector("[data-confirmation-domain]").textContent = selectedDomain?.name || fields.domain;
  app.querySelector("[data-confirmation-plan]").textContent = selectedPlan.name;
  app.querySelector("[data-confirmation-duration]").textContent = formatDuration(selectedPlan.weeks);
  app.querySelector("[data-confirmation-dates]").textContent = `${fields.startDate} – ${fields.endDate}`;
  app.querySelector("[data-confirmation-payment]").textContent = selectedPlan.pricePaise === 0
    ? "Not required"
    : "Paid · verified by the payment service";
  app.querySelector("[data-confirmation-next-steps]").textContent = selectedPlan.pricePaise === 0
    ? "Your registration is saved. View My Internships for project requirements and next steps."
    : selectedPlan.instantPdfIncluded
      ? "Payment is verified. Your enrollment confirmation PDF is separate from the completion certificate, which is earned after project evaluation."
      : "Payment is verified. View My Internships for project requirements and next steps.";
  form.hidden = true;
  app.querySelector("[data-enrollment-confirmation]").hidden = false;
  recoveryActions.hidden = true;
  pendingPaymentRegistrationId = "";
  try {
    sessionStorage.removeItem(pendingRegistrationKey);
    sessionStorage.removeItem(`stratosCategoryFormDraft:${categoryId}`);
  } catch {
    setStatus("Registration is confirmed. Clear this tab’s saved form data when you finish.", "error");
  }
}

function updateEndDate() {
  const startDate = startDateInput.value;
  if (!startDate || !selectedPlan) {
    endDateInput.value = "";
    return;
  }
  const endDate = new Date(`${startDate}T12:00:00`);
  endDate.setDate(endDate.getDate() + (selectedPlan.weeks * 7) - 1);
  endDateInput.value = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;
  endDateInput.min = startDate;
}

startDateInput.addEventListener("change", updateEndDate);
form.addEventListener("input", saveFormDraft);
form.addEventListener("change", (event) => {
  if (event.target === formDomainInput) {
    selectedDomain = activeDomains.find((item) => item.name.toLowerCase() === formDomainInput.value.trim().toLowerCase()) || null;
    updateSelectionUI();
    persistSelection();
    app.querySelector("#domainStatus").textContent = selectedDomain
      ? `${selectedDomain.name} selected.`
      : "Choose a domain from the suggestions.";
    if (selectedDomain) {
      activeFilter = "all";
      showAllDomains = false;
      app.querySelector("#domainSearch").value = selectedDomain.name;
      app.querySelectorAll("[data-domain-filter]").forEach((button, index) => {
        button.setAttribute("aria-pressed", String(index === 0));
      });
    }
    filterDomains();
  }
  if (event.target.name === "plan") {
    selectedPlan = planById(event.target.value);
    if (selectedPlan) {
      updateSelectionUI();
      persistSelection();
      updateEndDate();
    }
  }
  saveFormDraft();
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  if (!selectedDomain) {
    selectedDomain = activeDomains.find((item) =>
      item.name.toLowerCase() === formDomainInput.value.trim().toLowerCase()
    ) || null;
    if (selectedDomain) updateSelectionUI();
  }
  if (!selectedDomain) {
    setStatus("Select an internship domain from the suggestions or the project cards.", "error");
    formDomainInput.focus();
    return;
  }
  if (!form.reportValidity() || button.disabled) return;
  saveFormDraft();
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  recoveryActions.hidden = true;
  setStatus("Checking secure registration availability…");
  const fields = Object.fromEntries(new FormData(form));
  try {
    const { enroll } = await import("./category-checkout.js?v=dp1");
    const result = await enroll({
      category,
      domain: selectedDomain,
      plan: selectedPlan,
      fields
    }, {
      statusNode: status,
      onProgress: (message) => setStatus(message),
      onRegistrationCreated: (registration) => setPendingRegistration(registration.registrationId),
      onMobileVerificationRequired: () => {
        app.querySelector("[data-mobile-verification]").hidden = false;
        app.querySelector("[data-mobile-code]").focus();
      }
    });
    renderConfirmation(result, fields);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Enrollment is unavailable. Please try again.", "error");
    if (pendingPaymentRegistrationId) showRecoveryActions();
  } finally {
    button.disabled = Boolean(pendingPaymentRegistrationId);
    button.removeAttribute("aria-busy");
  }
});

app.querySelector("[data-confirm-mobile]").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  setStatus("Verifying your mobile number…");
  try {
    const { confirmMobileSignIn } = await import("./firebase.js?v=dp1");
    const user = await confirmMobileSignIn(app.querySelector("[data-mobile-code]").value);
    if (user.phoneNumber !== `+91${String(form.elements.namedItem("phone").value).replace(/\D/g, "")}`) {
      throw new Error("The verified mobile number does not match this registration.");
    }
    app.querySelector("[data-mobile-verification]").hidden = true;
    app.querySelector("[data-mobile-code]").value = "";
    if (pendingPaymentRegistrationId) {
      showRecoveryActions();
      setStatus("Mobile verified. Use the payment recovery options to continue your saved registration.", "success");
      return;
    }
    setStatus("Mobile verified. Continuing your saved registration…", "success");
    form.requestSubmit();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Mobile verification failed. Request a new code.", "error");
  } finally {
    button.disabled = false;
  }
});

app.querySelector("[data-resend-mobile]").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const { beginMobileSignIn } = await import("./firebase.js?v=dp1");
    await beginMobileSignIn(form.elements.namedItem("phone").value);
    setStatus("A new verification code was sent to your mobile.", "success");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Could not send a new verification code.", "error");
  } finally {
    button.disabled = false;
  }
});

app.querySelector("[data-retry-payment]").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  if (!pendingPaymentRegistrationId || button.disabled) return;
  button.disabled = true;
  setStatus(`Retrying payment for registration ${pendingPaymentRegistrationId}…`);
  try {
    const { recoverEnrollmentPayment } = await import("./category-checkout.js?v=dp1");
    const result = await recoverEnrollmentPayment(pendingPaymentRegistrationId, status, form.elements.namedItem("phone").value, () => {
      app.querySelector("[data-mobile-verification]").hidden = false;
    });
    if (result?.confirmed) renderConfirmation(result, Object.fromEntries(new FormData(form)));
    else setStatus(result?.message || "Payment remains unverified. Check the status before trying again.", "error");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Payment retry is unavailable. Your registration is preserved.", "error");
    showRecoveryActions();
  } finally {
    button.disabled = false;
  }
});

app.querySelector("[data-check-payment]").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  if (!pendingPaymentRegistrationId || button.disabled) return;
  button.disabled = true;
  setStatus(`Checking payment status for ${pendingPaymentRegistrationId}…`);
  try {
    const { checkEnrollmentPayment } = await import("./category-checkout.js?v=dp1");
    const result = await checkEnrollmentPayment(pendingPaymentRegistrationId, form.elements.namedItem("phone").value, () => {
      app.querySelector("[data-mobile-verification]").hidden = false;
    });
    if (result.confirmed) {
      renderConfirmation(result, Object.fromEntries(new FormData(form)));
    } else {
      setStatus(result.message || "Payment is not verified yet. Do not retry while verification is pending.", "error");
      showRecoveryActions();
    }
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Could not check payment status.", "error");
    showRecoveryActions();
  } finally {
    button.disabled = false;
  }
});

filterDomains();
startCountAnimations();
restoreSelection();
restoreFormDraft();
updateEndDate();
updateSelectionUI();
if (pendingPaymentRegistrationId) showRecoveryActions();
if (window.location.hash === "#application") {
  app.querySelector("#application").scrollIntoView({ block: "start" });
}
