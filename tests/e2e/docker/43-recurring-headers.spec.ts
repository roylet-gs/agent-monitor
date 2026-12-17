import { test, expect } from "@playwright/test";
import { RustTui, resetMock } from "./helpers/rust-tui";

// With Linear project as the top sort key, the same project header heads a
// section in every repo group. The default linear-issue fixture puts every
// branch on ENG-123 in "Dashboard Revamp", so tracking the seeded untracked
// `/home/user/other-repo` as well gives two `═ Dashboard Revamp ═` headers.
// j/k must walk the list top to bottom and back in order: the cursor on the
// second header must not jump back to the first (the old loop).

const PROJECT = "═ Dashboard Revamp ═";
const GROUP = "other-repo ─";
const REPOS_HELP = "Add or stop tracking repositories, edit their startup and review scripts";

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

/** Settings → Repositories… → stop tracking other-repo (when tracked). */
async function untrackOtherRepo(tui: RustTui): Promise<void> {
  await tui.openSetting(REPOS_HELP);
  await tui.sendKey("Enter");
  await tui.waitForText("Repositories — a add · x remove");
  if (/other-repo\s+\S*other-repo\s+\d+ worktree/.test(await tui.getScreenText())) {
    for (let i = 0; i < 10 && !(await tui.lines()).some((l) => l.includes("▌") && l.includes("other-repo")); i++) {
      await tui.sendKey("j");
    }
    await tui.sendKey("x");
    await tui.waitForText("Stop tracking other-repo?");
    await tui.sendKey("y");
    await tui.waitForText("Stopped tracking other-repo");
  }
  await tui.sendKey("Escape");
  await tui.sendKey("Escape");
  await tui.waitForGone("esc close");
}

/** Index of the selected (`│▌`) line, and its text. */
async function cursor(tui: RustTui): Promise<{ at: number; text: string }> {
  const lines = await tui.lines();
  const at = lines.findIndex((l) => l.startsWith("│▌"));
  return { at, text: lines[at] ?? "" };
}

/** Press `key` and wait for the cursor to move; returns where it is now
 *  (unchanged once it is at the end of the list). */
async function step(tui: RustTui, key: string, from: number): Promise<{ at: number; text: string }> {
  await tui.sendKey(key);
  const start = Date.now();
  let now = await cursor(tui);
  while (Date.now() - start < 800 && now.at === from) {
    await new Promise((r) => setTimeout(r, 20));
    now = await cursor(tui);
  }
  return now;
}

const count = (s: string, needle: string) => s.split(needle).length - 1;

test("j/k walk recurring project headers across repo groups in order", async ({ page }) => {
  const tui = new RustTui(page);
  await tui.open();
  await tui.waitForMatch(/— ENG-123 Implement dashboard feature —/, 15_000);

  let added = false;
  let sorted = false;
  try {
    if (!(await tui.getScreenText()).includes(GROUP)) {
      await tui.sendKey("A");
      await tui.waitForText("Add repository ");
      await tui.type("/home/user/other-repo");
      await tui.sendKey("Enter");
      await tui.waitForGone("Add repository ", 10_000);
    }
    added = true;
    await tui.waitForText(GROUP, 10_000);

    await sortByProject(tui, true);
    sorted = true;
    // Both groups carry the project header once other-repo's ticket arrives.
    const start = Date.now();
    while (Date.now() - start < 20_000 && count(await tui.getScreenText(), PROJECT) < 2) {
      await page.waitForTimeout(250);
    }
    expect(count(await tui.getScreenText(), PROJECT)).toBeGreaterThanOrEqual(2);

    // Down: every j moves the cursor further down, through both headers,
    // until the bottom of the list.
    await tui.sendKey("Home");
    await tui.waitForMatch(/^│▌▾ ═ Dashboard Revamp ═/m);
    let here = await cursor(tui);
    const top = here.at;
    const down = [here];
    for (let i = 0; i < 40; i++) {
      const next = await step(tui, "j", here.at);
      if (next.at === here.at) break;
      expect(next.at, `j went up from line ${here.at} to ${next.at}`).toBeGreaterThan(here.at);
      down.push(next);
      here = next;
      if (next.text.includes(PROJECT) && next.at !== top) {
        await tui.screenshot("recurring-headers-second-project");
      }
    }
    const headers = down.filter((c) => c.text.includes(PROJECT)).map((c) => c.at);
    expect(new Set(headers).size).toBeGreaterThanOrEqual(2);
    const lines = await tui.lines();
    const group = lines.findIndex((l) => l.includes(GROUP));
    // The cursor reached other-repo's own header and the rows after it.
    expect(headers.some((h) => h > group)).toBe(true);
    expect(down[down.length - 1].at).toBeGreaterThan(group);
    await tui.screenshot("recurring-headers-bottom");

    // Up: every k moves it further up, back to the first header.
    for (let i = 0; i < 40; i++) {
      const next = await step(tui, "k", here.at);
      if (next.at === here.at) break;
      expect(next.at, `k went down from line ${here.at} to ${next.at}`).toBeLessThan(here.at);
      here = next;
    }
    expect(here.at).toBe(top);
  } finally {
    if (sorted) await sortByProject(tui, false);
    if (added) {
      await untrackOtherRepo(tui);
      await tui.waitForGone(GROUP);
    }
  }
});
