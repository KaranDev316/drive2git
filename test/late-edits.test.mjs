import assert from "node:assert/strict";
import test from "node:test";
import { createMockDrive, createMockDriveFile, createMockGitHub, loadScript } from "./helpers.mjs";

const MINUTE = 60_000;
const START = Date.parse("2026-12-05T10:00:00.000Z");

// A folder whose search leaves out the IDs in `hidden`, as if Drive had not indexed their last edit yet.
function setUp(names, minutesAgo = () => 24 * 60) {
  let now = START;
  const hidden = new Set();
  const reads = [];
  const failing = new Set();
  const drive = createMockDrive("FOLDER_PLACEHOLDER");
  const { getFolderById } = drive.DriveApp;
  drive.DriveApp.getFolderById = (id) => ({
    searchFiles(query) {
      const files = drive.files.splice(0);
      drive.files.push(...files.filter((file) => !hidden.has(file.getId())));
      const found = getFolderById(id).searchFiles(query);
      drive.files.splice(0, Infinity, ...files);
      return found;
    },
  });
  const add = (id, lastUpdated) => {
    const file = createMockDriveFile({ id, name: id, content: "first\n", mimeType: "text/plain", lastUpdated });
    const { getBlob } = file;
    file.getBlob = () => {
      reads.push(id);
      if (failing.has(id)) throw new Error("Drive is not available");
      return getBlob();
    };
    drive.addFile(file);
  };
  names.forEach((id, index) => add(id, START - minutesAgo(index) * MINUTE));
  const github = createMockGitHub();
  const { ctx } = loadScript({ driveApp: drive.DriveApp, github: github.fetch, nowFn: () => now });
  return {
    ctx, hidden, add,
    now: () => now,
    fail: (id) => failing.add(id),
    wait: (minutes) => { now += minutes * MINUTE; },
    edit(id, text) {
      const file = drive.files.find((entry) => entry.getId() === id);
      file._state.content = Buffer.from(text);
      file._state.lastUpdated = new Date(now);
    },
    copied: (id) => github.getBranchFiles("drive2git-sync")[`aistudio/pastes/${id.toLowerCase()}--${id}.txt`].toString(),
    // One sync: its summary, the IDs whose content was read, and the number of GitHub writes.
    sync() {
      reads.length = 0;
      const before = github.calls.length;
      const summary = ctx.syncChats();
      const writes = github.calls.slice(before).filter((req) => req.method !== "get").length;
      return { summary, reads: [...reads], writes };
    },
  };
}

const names = (count) => Array.from({ length: count }, (_, index) => `ID${String(index).padStart(3, "0")}`);

test("an edit that Drive search returns after a newer one is still copied", () => {
  const x = setUp(["A", "B"]);
  x.sync();

  x.edit("A", "late\n");
  x.hidden.add("A");
  x.wait(1);
  x.edit("B", "newer\n");
  x.wait(1);
  assert.equal(x.sync().summary.written, 1);
  assert.equal(x.copied("B"), "newer\n");

  x.hidden.clear();
  x.wait(15);
  assert.equal(x.sync().summary.written, 1);
  assert.equal(x.copied("A"), "late\n");
});

test("an edit that Drive search returns late is copied up to two hours after a newer one", () => {
  for (const [minutes, written] of [[118, 1], [121, 0]]) {
    const x = setUp(["A", "B"]);
    x.sync();
    x.edit("A", "late\n");
    x.hidden.add("A");
    x.wait(1);
    x.edit("B", "newer\n");
    x.sync();
    x.hidden.clear();
    x.wait(minutes);
    assert.equal(x.sync().summary.written, written, `${minutes} minutes`);
  }
});

test("only files modified in the hour before the copy position are read again", () => {
  const x = setUp(["OLD", "EDGE", "RECENT", "LAST"], (index) => [62, 61, 30, 1][index]);
  assert.equal(x.sync().summary.written, 4);
  x.wait(15);
  const again = x.sync();
  assert.deepEqual(again.reads.sort(), ["EDGE", "RECENT"]);
  assert.equal(again.summary.written, 0);
  assert.equal(again.summary.skipped, 2);
  assert.equal(again.writes, 0);
});

test("a folder without changes in the last two hours is not read again", () => {
  const x = setUp(["A", "B", "C"], (index) => 2 - index);
  x.sync();
  x.wait(119);
  assert.deepEqual(x.sync().reads, ["A", "B"]);
  x.wait(1);
  assert.deepEqual(x.sync().reads, []);
});

test("one run reads at most 50 recent files again and still sees the copy position's own millisecond", () => {
  const x = setUp(names(70), (index) => 40 - index / 2);
  assert.equal(x.sync().summary.written, 70);
  const last = x.now() - (40 - 69 / 2) * MINUTE;
  x.sync(); // completes the daily check for missing files, which would also find the next one
  x.add("AAA", last);
  x.wait(15);
  const again = x.sync();
  assert.equal(again.reads.length, 51);
  assert.equal(again.summary.written, 1);
  assert.equal(x.copied("AAA"), "first\n");
});

test("a late edit and a new file are copied in the same run", () => {
  const x = setUp(["A", "B"]);
  x.sync();
  x.edit("A", "late\n");
  x.hidden.add("A");
  x.wait(1);
  x.edit("B", "newer\n");
  x.sync();
  x.hidden.clear();
  x.wait(15);
  x.edit("B", "newest\n");
  const run = x.sync();
  assert.equal(run.summary.written, 2);
  assert.deepEqual(run.reads, ["A", "B"]);
  assert.equal(x.copied("A"), "late\n");
  assert.equal(x.copied("B"), "newest\n");
});

test("a run that needs several batches reads each recent file once", () => {
  const x = setUp(names(12), (index) => 30 - index);
  x.ctx.MAX_DISCOVERY_BATCH_BYTES = 150;
  const run = x.sync();
  assert.equal(run.summary.written, 12);
  assert.deepEqual(run.reads, names(12));
  x.wait(15);
  for (const id of ["NEW1", "NEW2", "NEW3", "NEW4", "NEW5", "NEW6"]) {
    x.wait(1);
    x.add(id, x.now());
  }
  const next = x.sync();
  assert.equal(next.summary.written, 6);
  assert.equal(next.reads.length, new Set(next.reads).size);
});

test("a recent file that failed is tried once in each run", () => {
  const x = setUp(["A", "B"], (index) => 2 - index);
  x.sync();
  x.edit("A", "broken\n");
  x.fail("A");
  x.wait(1);
  x.edit("B", "newer\n");
  assert.equal(x.sync().summary.failed, 1);
  x.wait(15);
  const again = x.sync();
  assert.deepEqual(again.reads, ["A"]);
  assert.equal(again.summary.failed, 1);
  assert.equal(again.summary.remainingRetries, 1);
});
