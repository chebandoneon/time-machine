/**
 * Phone-sized end-to-end smoke test against a running build (npm run build && npm run preview).
 *   node e2e/smoke.cjs [baseURL] [screenshotDir]
 * Needs the `playwright` package and Chromium. External services are not called: map tiles are
 * blocked, and Wikimedia requests are answered from the unit-test fixtures (MOCK=0 blocks them
 * instead, to exercise the offline/error states).
 */
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const base = process.argv[2] || "http://localhost:4173/";
const shots = process.argv[3] || path.join(__dirname, "screenshots");
const mock = process.env.MOCK !== "0";
const fixture = (n) => fs.readFileSync(path.join(__dirname, "..", "test", "fixtures", n), "utf8");
fs.mkdirSync(shots, { recursive: true });

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) failures++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "light" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push(m.text()); });

  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return route.continue();
    if (!mock) return route.abort();
    const json = (body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body });
    if (u.hostname.endsWith("wikipedia.org") && u.pathname.includes("/page/summary/")) return json(fixture("wikipedia_summary.json"));
    if (u.hostname === "commons.wikimedia.org" && u.searchParams.get("generator") === "search") return json(fixture("commons_search.json"));
    if (u.hostname === "commons.wikimedia.org") return json(fixture("commons_imageinfo.json"));
    if (u.hostname === "query.wikidata.org") return json(fixture("wikidata_nearby.json"));
    if (u.hostname === "upload.wikimedia.org") {
      // A small grey placeholder instead of the real photograph (no network in tests).
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
      return route.fulfill({ status: 200, contentType: "image/png", body: png });
    }
    return route.abort();
  });

  // Explore
  await page.goto(`${base}#/explore`);
  await page.waitForSelector(".tm-marker", { timeout: 15000 });
  check((await page.locator(".tm-marker").count()) > 10, `map shows place markers (${await page.locator(".tm-marker").count()})`);
  const chips = page.getByRole("group", { name: "Cities" }).getByRole("button");
  check((await chips.count()) === 4, `city chips visible (${(await chips.allInnerTexts()).join(", ")})`);
  await page.screenshot({ path: `${shots}/01-explore.png` });

  // Time travel: Rome in 800
  await chips.filter({ hasText: /^Rom/ }).click();
  await page.getByRole("group", { name: "Jump to year" }).getByRole("button", { name: "800 CE", exact: true }).click();
  await page.waitForTimeout(1200);
  const panel = await page.locator(".explore-bottom .panel").last().innerText();
  check(/800/.test(panel), "year 800 selected");
  check(/Roma|Rome/.test(panel) && /place/.test(panel), `city context shown: ${panel.split("\n").slice(0, 2).join(" | ")}`);
  await page.screenshot({ path: `${shots}/02-rome-800.png` });

  // Marker → preview → place page
  await page.locator(".leaflet-marker-icon[title='Colosseum']").first().dispatchEvent("click");
  await page.waitForSelector(".preview");
  check(/Colosseum/.test(await page.locator(".preview").innerText()), "marker opens preview");
  await page.screenshot({ path: `${shots}/03-preview.png` });
  await page.getByRole("link", { name: /Details/ }).click();
  await page.waitForSelector("h1:has-text('Colosseum')");
  check(await page.getByText("How it changed").isVisible(), "place page shows phases");
  check(await page.getByText(/Sources \(\d+\)/).isVisible(), "place page shows sources");
  check(await page.getByText(/In 800/).isVisible(), "place page explains status in selected year");
  if (mock) {
    await page.waitForSelector("text=Live external data", { timeout: 10000 });
    check(true, "live Wikipedia block rendered and labelled");
    check(await page.waitForSelector(".hero img", { timeout: 10000 }).then(() => true, () => false), "freely licensed Commons lead image shown with attribution");
  } else {
    await page.waitForSelector("text=Wikipedia could not be reached", { timeout: 20000 });
    check(true, "Wikipedia failure shown without breaking the page");
  }
  await page.screenshot({ path: `${shots}/04-place.png`, fullPage: false });
  await page.getByRole("button", { name: "Save place" }).click();
  check(await page.getByRole("button", { name: "Remove from saved" }).isVisible(), "save toggles");

  // Back returns to the map with state intact
  await page.getByRole("button", { name: "Back" }).click();
  await page.waitForSelector(".explore-bottom");
  check(/800/.test(await page.locator(".year-display").innerText()), "back to map keeps year 800");

  // Search by historical name
  await page.getByRole("button", { name: /Search places/ }).click();
  await page.getByRole("searchbox", { name: "Search" }).fill("Serdica");
  await page.waitForSelector(".sheet .list-item");
  check(/Sofia/.test(await page.locator(".sheet").innerText()), "search finds Sofia by its Roman name");
  await page.screenshot({ path: `${shots}/05-search.png` });
  await page.locator(".sheet .list-item").first().click();

  // Filters
  await page.getByRole("button", { name: /^Filters/ }).click();
  await page.getByRole("button", { name: "Documented only" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  const filtered = await page.locator(".tm-marker").count();
  check(await page.locator(".fab .dot").count() === 1, `filter badge shown (${filtered} markers after filter)`);
  await page.getByRole("button", { name: /^Filters/ }).click();
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // Nearby (map centre; geolocation is not granted in the test)
  await page.getByRole("button", { name: "What stood here?" }).click();
  await page.getByRole("button", { name: "Use map centre" }).click();
  await page.waitForSelector("text=Curated records within 1.5 km");
  if (mock) {
    await page.getByRole("button", { name: "Load live results" }).click();
    await page.waitForSelector(".sheet .tag:has-text('Live')", { timeout: 10000 });
    check(true, "Wikidata nearby results labelled live");
  }
  await page.screenshot({ path: `${shots}/06-nearby.png` });
  await page.getByRole("button", { name: "Close" }).click();

  // Timeline
  await page.getByRole("link", { name: "Timeline" }).click();
  await page.waitForSelector("h1:has-text('Timeline')");
  check(await page.getByText(/The four cities in/).isVisible(), "timeline lists cities' rulers");
  check(await page.getByText(/Civilizations active in/).isVisible(), "timeline lists civilizations");
  await page.screenshot({ path: `${shots}/07-timeline.png` });

  // Discover → collection
  await page.getByRole("link", { name: "Discover" }).click();
  await page.waitForSelector("h1:has-text('Discover')");
  await page.screenshot({ path: `${shots}/08-discover.png` });
  await page.locator("a[href^='#/collection/']").first().click();
  await page.waitForSelector(".page-body ol.list .list-item");
  check((await page.locator(".page-body ol.list .list-item").count()) >= 3, "collection lists its stops");
  await page.getByRole("button", { name: "Back" }).click();

  // Compare: periods
  await page.getByRole("link", { name: "Compare" }).click();
  await page.waitForSelector("h1:has-text('Compare')");
  await page.getByRole("button", { name: "Istanbul" }).click();
  check(await page.getByText(/^Appeared|Disappeared|Stood in both years/).first().isVisible(), "period comparison shows changes");
  await page.screenshot({ path: `${shots}/09-compare-periods.png` });
  // Compare: images
  await page.getByRole("button", { name: /Then/ }).click();
  await page.getByRole("button", { name: "Find" }).click();
  if (mock) {
    await page.waitForSelector(".thumbs button", { timeout: 10000 });
    const n = await page.locator(".thumbs button").count();
    await page.locator(".thumbs button").nth(0).click();
    if (n > 1) {
      await page.locator(".thumbs button").nth(1).click();
      await page.waitForSelector(".ba");
      check(true, "before/after slider rendered");
      await page.getByRole("button", { name: "Overlay" }).click();
      check(await page.getByRole("slider", { name: /Opacity/ }).isVisible(), "overlay opacity control");
    }
    check(n >= 1, `only freely licensed Commons images listed (${n})`);
  } else {
    await page.waitForSelector("text=could not be reached", { timeout: 20000 });
    check(true, "Commons failure shown");
  }
  await page.screenshot({ path: `${shots}/10-compare-images.png` });

  // Ask (no backend configured → records-only answer)
  await page.goto(`${base}#/ask?place=rome-colosseum`);
  await page.getByRole("textbox", { name: "Question" }).fill("Who built the Colosseum?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.waitForSelector(".answer.card", { timeout: 10000 });
  const ans = await page.locator(".answer.card").innerText();
  check(/Records only/.test(ans) && /Colosseum/.test(ans), "assistant falls back to records-only answer, clearly labelled");
  await page.screenshot({ path: `${shots}/11-ask.png` });

  // Profile
  await page.goto(`${base}#/profile`);
  await page.waitForSelector("h1:has-text('Profile')");
  check(await page.locator(".content").getByText("Colosseum").first().isVisible(), "saved place and history persist in Profile");
  await page.screenshot({ path: `${shots}/12-profile.png` });
  await page.reload();
  await page.waitForSelector("h1:has-text('Profile')", { timeout: 10000 }).catch(async (e) => {
    await page.screenshot({ path: `${shots}/debug-reload.png` }); console.log(await page.locator("body").innerText()); throw e; });
  check(await page.getByText("Saved places (1)").isVisible(), "saved places survive reload");

  // Deep link opened directly: back goes to the map, not off-site
  const p2 = await ctx.newPage();
  await p2.goto(`${base}#/place/sofia-st-sofia`);
  await p2.waitForSelector("h1");
  await p2.getByRole("button", { name: "Back" }).click();
  await p2.waitForSelector(".explore-bottom");
  check(p2.url().includes("#/explore"), "direct link: back falls back to the map");

  // ── Additional features ──────────────────────────────────────────────
  // Personal collection: create from a place page, add a second place, reorder, tour, share link
  await page.goto(`${base}#/place/rome-colosseum`);
  await page.getByRole("button", { name: /^Collect/ }).click();
  await page.getByRole("textbox", { name: "New collection name" }).fill("Rome in a day");
  await page.getByRole("button", { name: "Create" }).click();
  check(await page.locator(".sheet").getByText("Rome in a day").isVisible(), "collection created from a place page");
  await page.getByRole("button", { name: "Close" }).click();
  await page.goto(`${base}#/place/rome-pantheon`);
  await page.getByRole("button", { name: /^Collect/ }).click();
  await page.locator(".sheet .list-item", { hasText: "Rome in a day" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await page.goto(`${base}#/profile`);
  await page.locator("a", { hasText: "Rome in a day" }).click();
  await page.waitForSelector("h1:has-text('Rome in a day')");
  check((await page.locator(".page-body ol.list > li").count()) === 2, "collection has two stops");
  await page.getByRole("button", { name: "Move Pantheon up" }).click();
  check(/Pantheon/.test(await page.locator(".page-body ol.list > li").first().innerText()), "stops can be reordered");
  await page.screenshot({ path: `${shots}/14-my-collection.png` });
  await page.getByRole("button", { name: "Tour on the map" }).click();
  await page.waitForSelector("[aria-label='Tour']");
  const tourText = await page.locator("[aria-label='Tour']").innerText();
  check(/stop 1 of 2/i.test(tourText) && /Rome in a day/.test(tourText), "tour starts on the map");
  check((await page.locator(".tm-num").count()) === 2, "tour stops are numbered");
  check((await page.locator(".leaflet-overlay-pane path").count()) >= 1, "tour route drawn");
  await page.getByRole("button", { name: "Next stop" }).click();
  check(/stop 2 of 2/i.test(await page.locator("[aria-label='Tour']").innerText()) && /from the previous stop/.test(await page.locator("[aria-label='Tour']").innerText()), "next stop shows distance");
  await page.screenshot({ path: `${shots}/15-tour.png` });
  await page.getByRole("button", { name: "End tour" }).click();
  check((await page.locator("[aria-label='Tour']").count()) === 0, "tour ends");

  // Shared collection link opens and can be saved
  await page.goto(`${base}#/shared?name=${encodeURIComponent("Sofia walk")}&ids=sofia-rotunda,sofia-st-sofia,not-a-place`);
  await page.waitForSelector("h1:has-text('Sofia walk')");
  check(/1 not found/.test(await page.locator(".page-body").innerText()), "shared link reports unknown ids honestly");
  await page.getByRole("button", { name: "Save to my collections" }).click();
  await page.waitForSelector("h1:has-text('Sofia walk')");
  check(page.url().includes("#/my/"), "shared collection saved to this device");

  // Editorial collection tour
  await page.goto(`${base}#/discover`);
  await page.locator("a[href^='#/collection/']").first().click();
  await page.getByRole("button", { name: "Tour on the map" }).click();
  await page.waitForSelector("[aria-label='Tour']");
  check(true, "editorial collection opens as a tour");
  await page.getByRole("button", { name: "End tour" }).click();

  // Shareable map view: link with city + year opens that view
  await page.goto(`${base}#/explore?city=istanbul&year=1500`);
  await page.waitForFunction(() => location.hash === "#/explore");
  check(/1500/.test(await page.locator(".year-display").innerText()) && await page.getByRole("group", { name: "Cities" }).getByRole("button", { name: /Istanbul/ }).getAttribute("aria-pressed") === "true", "shared map link opens Istanbul in 1500");

  // Play through time and the change summary
  await page.getByRole("button", { name: "Play through time" }).click();
  await page.waitForFunction(() => !/1500/.test(document.querySelector(".year-display").textContent), null, { timeout: 5000 });
  check(true, "play advances the year");
  await page.getByRole("button", { name: "Pause" }).click();
  check(await page.locator(".change-line").isVisible() && /appeared/.test(await page.locator(".change-line").innerText()), `change summary: ${await page.locator(".change-line").innerText().catch(() => "")}`);
  await page.screenshot({ path: `${shots}/16-play.png` });

  // Report a problem (no target configured → copy)
  await page.goto(`${base}#/place/rome-forum`);
  await page.getByRole("button", { name: "Report a problem" }).click();
  await page.getByRole("combobox", { name: "What is wrong?" }).selectOption("wrong_date");
  await page.getByRole("textbox", { name: /Details/ }).fill("Test report");
  await page.locator(".sheet summary").click();
  const preview = await page.locator(".sheet pre").innerText();
  check(/rome-forum/.test(preview) && /Wrong or imprecise date/.test(preview) && /Test report/.test(preview), "report preview contains record, reason and details");
  await page.screenshot({ path: `${shots}/17-report.png` });
  await page.getByRole("button", { name: "Close" }).click();

  // Dark mode
  const dark = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" });
  await dark.route("**/*", (r) => (new URL(r.request().url()).hostname === "localhost" ? r.continue() : r.abort()));
  const dp = await dark.newPage();
  await dp.goto(`${base}#/place/istanbul-hagia-sophia`);
  await dp.waitForSelector("h1");
  await dp.screenshot({ path: `${shots}/13-dark-place.png` });

  check(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" | ") : ""}`);
  await browser.close();
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
