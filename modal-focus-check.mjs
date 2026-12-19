// Probe an already-open dialog with real keyboard input; never focus it for the app.
export async function checkModalFocus(page, dialog, { steps = 12, restoreTo } = {}) {
  if (!Number.isInteger(steps) || steps < 1 || steps > 200) throw new RangeError("steps must be 1–200 per direction");
  const stops = [];
  const failures = [];
  async function record(key) {
    if (!(await dialog.isVisible())) {
      failures.push(`${key}: dialog isn't visible`);
      return false;
    }
    const stop = await dialog.evaluate(el => {
      let active = el.ownerDocument.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      const name = active?.id ? `#${active.id}` : active?.localName ?? "(none)";
      if (active === el.ownerDocument.body || active === el.ownerDocument.documentElement) {
        return { where: "no-page-control", name };
      }
      let node = active;
      while (node && node !== el) node = node.parentNode ?? node.host;
      return { where: node ? "inside" : "outside", name };
    });
    stops.push({ key, ...stop });
    if (stop.where === "outside" || (key === "initial" && stop.where !== "inside")) {
      failures.push(`${key}: focus is ${stop.where} (${stop.name})`);
    }
    return true;
  }
  if (await record("initial")) {
    scan: for (const key of ["Tab", "Shift+Tab"]) {
      let inside = false;
      for (let i = 0; i < steps; i++) {
        await page.keyboard.press(key);
        if (!(await record(key))) break scan;
        inside ||= stops.at(-1).where === "inside";
      }
      if (!inside) failures.push(`${key}: no stop inside the dialog`);
      if (stops.at(-1).where === "no-page-control") {
        // Chromium may temporarily transfer focus to browser chrome on a native dialog wrap.
        await page.keyboard.press(key);
        if (await record(key) && stops.at(-1).where !== "inside") {
          failures.push(`${key}: focus did not return to the dialog`);
        }
      }
    }
  }
  if (restoreTo && (await dialog.isVisible())) {
    await page.keyboard.press("Escape");
    if (await dialog.isVisible()) failures.push("Escape: dialog stayed open");
    else if (!(await restoreTo.evaluate(el => el.getRootNode().activeElement === el))) {
      failures.push("Escape: focus did not return to the opener");
    }
  }
  return { ok: failures.length === 0, stops, failures };
}
