# Modal Focus Check

A small Playwright helper that finds keyboard focus escaping behind an open dialog. It drives real Tab and Shift+Tab keystrokes and reports the elements they reached. Optional Escape checking verifies focus returns to the opener.

```js
import { checkModalFocus } from "./modal-focus-check.mjs";

// In an existing Playwright test, after navigating to your own app:
const opener = page.getByRole("button", { name: "New project" });
await opener.click();
const result = await checkModalFocus(page, page.getByRole("dialog", { name: "New project" }), {
  steps: 12,
  restoreTo: opener,
});
expect(result.ok, JSON.stringify(result)).toBe(true);
```

Use a step count that covers a full cycle in both directions for your dialog. The helper does not set initial focus, fix missing traps, test screen readers, or click/activate background controls. It observes the top-level document's focus path and does not inspect inside iframes. A momentary browser-chrome stop isn't reported as a background control; focus must still visit the dialog in both directions. Escape is only sent when you opt in with `restoreTo`; allow for app-specific transition timing before using this helper.

## Verify the helper

```sh
npm ci
npx playwright install chromium
npm test
```

Tests cover a native dialog and a custom ARIA-only dialog with a real Tab leak, plus missing initial focus, accidental dismissal, and missing focus restoration.
