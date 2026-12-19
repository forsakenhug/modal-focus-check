import assert from "node:assert/strict";
import { chromium } from "playwright";
import { after, before, test } from "node:test";
import { checkModalFocus } from "../modal-focus-check.mjs";

let browser;
before(async () => { browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined }); });
after(async () => { await browser?.close(); });

async function fixture(fn, { native = false, focus = true, closeOnTab = false, restore = false } = {}) {
  const page = await browser.newPage();
  const tag = native ? "dialog" : "div";
  try {
    await page.setContent(`<button id="launch">Open</button><button id="behind">Behind</button>
      <${tag} id="modal" role="dialog" aria-modal="true" aria-label="Project" ${native ? "" : "hidden"}>
      <button id="close">Close</button><input id="first"><button id="save">Save</button></${tag}>
      <script>
      const dialog = document.querySelector("#modal");
      document.querySelector("#launch").onclick = () => {
        if (${native}) dialog.showModal(); else dialog.hidden = false;
        if (${focus}) document.querySelector("#first").focus();
      };
      document.addEventListener("keydown", ev => {
        if (!${native} && (ev.key === "Escape" || (${closeOnTab} && ev.key === "Tab"))) {
          dialog.hidden = true;
          if (${restore}) document.querySelector("#launch").focus();
        }
      });
      </script>`);
    await page.locator("#launch").click();
    return await fn(page, page.locator("#modal"));
  } finally {
    await page.close();
  }
}

test("native modal keeps page controls isolated and restores opener on Escape", () =>
  fixture(async (page, dialog) => {
    const result = await checkModalFocus(page, dialog, { steps: 9, restoreTo: page.locator("#launch") });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.ok(result.stops.some(stop => stop.key === "Shift+Tab" && stop.where === "inside"));
  }, { native: true }));

test("ARIA-only modal leaks focus to a real background control in both directions", () =>
  fixture(async (page, dialog) => {
    const result = await checkModalFocus(page, dialog, { steps: 12 });
    assert.equal(result.ok, false);
    for (const key of ["Tab", "Shift+Tab"]) assert.ok(result.stops.some(stop => stop.key === key && stop.name === "#behind" && stop.where === "outside"));
  }));

test("reports opening without focus moving to the modal", () =>
  fixture(async (page, dialog) => {
    const result = await checkModalFocus(page, dialog);
    assert.match(result.failures[0], /^initial:.*#launch/);
  }, { focus: false }));

test("doesn't treat a modal that silently closes mid-probe as a pass", () =>
  fixture(async (page, dialog) => {
    assert.match((await checkModalFocus(page, dialog)).failures[0], /^Tab: dialog isn't visible/);
  }, { closeOnTab: true }));

test("reports a missed opener restore separately from containment", () =>
  fixture(async (page, dialog) => {
    const result = await checkModalFocus(page, dialog, { restoreTo: page.locator("#launch") });
    assert.ok(result.failures.includes("Escape: focus did not return to the opener"));
  }));
