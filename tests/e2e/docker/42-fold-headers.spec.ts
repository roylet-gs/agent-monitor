import { test, expect } from "@playwright/test";
import { RustTui, resetMock } from "./helpers/rust-tui";

// Project sections and ticket clusters fold like stacks (`collapsedHeaders`).
// The default linear-issue fixture puts every branch on ENG-123 in project
// "Dashboard Revamp", so with Linear project as the top sort key the list has
// `▾ ═ Dashboard Revamp ═` over `▾ — ENG-123 Implement dashboard feature —`.

const PROJECT_OPEN = /▾ ═ Dashboard Revamp ═/;
const PROJECT_FOLDED = /▸ ═ Dashboard Revamp ═ +\+\d+ hidden /;
const TICKET_OPEN = /▾ — ENG-123 Implement dashboard feature —/;
const TICKET_FOLDED = /▸ — ENG-123 Implement dashboard feature — +\+\d+ hidden /;

test.beforeEach(async () => {
  await resetMock();
});

async function openSortEditor(tui: RustTui) {
  await tui.openSetting("Criteria applied in order; first difference wins");
  await tui.sendKey("Enter");
  await tui.waitForText("Sort order — space on/off");
}

/** Linear project to the top of the sort order (on), or back (off). */
async function sortByProject(tui: RustTui, on: boolean) {
  await openSortEditor(tui);
  if (on) {
    await tui.press("j", 6);
    await tui.press("K", 6);
    await tui.waitForMatch(/▌\s*1\. \[ \] /);
    await tui.sendKey(" ");
    await tui.waitForMatch(/▌\s*1\. \[x\] /);
  } else {
    await tui.sendKey(" ");
    await tui.press("J", 6);
  }
  await tui.sendKey("Enter");
  await tui.sendKey("Escape");
  await tui.waitForGone("esc close");
}

test("project sections and ticket clusters fold with ←/→, clicks, and survive a restart", async ({ page }) => {
  const tui = new RustTui(page);
  await tui.open();
  await tui.waitForMatch(TICKET_OPEN, 15_000);
  await sortByProject(tui, true);

  try {
    await tui.waitForMatch(PROJECT_OPEN, 10_000);
    expect(await tui.getScreenText()).toMatch(TICKET_OPEN);
    await tui.screenshot("fold-headers-open");

    // ← on a row with no stack folds its ticket cluster, and the cursor
    // goes to the folded header…
    await tui.selectRow("feature/to-delete");
    await tui.sendKey("ArrowLeft");
    await tui.waitForMatch(TICKET_FOLDED);
    await tui.waitForGone("feature/to-delete");
    expect(await tui.selectedRow()).toMatch(/^│▌▸ — ENG-123/);
    await tui.screenshot("fold-headers-ticket-folded");
    // …where → unfolds it.
    await tui.sendKey("ArrowRight");
    await tui.waitForMatch(TICKET_OPEN);
    await tui.waitForText("feature/to-delete");

    // The cursor stops on the project header: ⏎ folds and unfolds it.
    await tui.sendKey("Home");
    await tui.waitForMatch(/^│▌▾ ═ Dashboard Revamp ═/m);
    expect(await tui.keyBar()).toContain("⏎ fold");
    expect(await tui.keyBar()).toContain("l project");
    await tui.sendKey("Enter");
    await tui.waitForMatch(/^│▌▸ ═ Dashboard Revamp ═ +\+\d+ hidden /m);
    await tui.waitForGone("feature/to-delete");
    await tui.screenshot("fold-headers-project-selected-folded");
    await tui.sendKey("Enter");
    await tui.waitForMatch(PROJECT_OPEN);
    await tui.waitForText("feature/to-delete");

    // A click on the project's arrow folds the whole section.
    await tui.selectRow("feature/to-delete");
    await tui.clickText("▾ ═ Dashboard Revamp");
    await tui.waitForMatch(PROJECT_FOLDED);
    await tui.waitForGone("feature/to-delete");
    await tui.screenshot("fold-headers-project-folded");

    // Remembered across a restart.
    await page.reload();
    await tui.open();
    await tui.waitForMatch(PROJECT_FOLDED, 20_000);
    expect(await tui.getScreenText()).not.toContain("feature/to-delete");

    // A click on the pill unfolds it.
    await tui.clickText(" hidden ");
    await tui.waitForMatch(PROJECT_OPEN);
    await tui.waitForText("feature/to-delete");
  } finally {
    // Never leave anything folded, or the sort changed, for later specs.
    let screen = await tui.getScreenText();
    for (let i = 0; i < 3 && /\+\d+ hidden /.test(screen); i++) {
      await tui.clickText(" hidden ");
      screen = await tui.getScreenText();
    }
    await sortByProject(tui, false);
    await tui.waitForGone("═ Dashboard Revamp ═", 10_000);
  }
});
