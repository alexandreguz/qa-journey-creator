import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contentHash, validate } from "../domain";
import { demoText, minimalFile } from "../domain/fixtures.test-helpers";
import { openAppDb, requestPersistentStorage } from "./db";
import {
  canReadFolder,
  createBrowserFileAccess,
  folderValidationContext,
  readRelative,
  requestFolderAccess,
} from "./files";
import {
  blankProject,
  createAutosaver,
  displayName,
  projectFromText,
  ProjectRepository,
  suggestedFileName,
} from "./projects";

let dbCount = 0;
const freshRepo = (now?: () => Date) => new ProjectRepository(openAppDb(`test-${++dbCount}`), now);

describe("ProjectRepository", () => {
  it("stores, lists newest first, and refreshes counts and names", async () => {
    let t = 0;
    const repo = freshRepo(() => new Date(Date.UTC(2026, 0, 1, 0, 0, t++)));
    const a = await repo.put(blankProject("Alpha"));
    const b = await repo.put(projectFromText(demoText, "demo-shop.yaml"));
    expect((await repo.list()).map((p) => p.id)).toEqual([b.id, a.id]);
    await repo.put({ ...a, file: { ...a.file, title: "Alpha 2" } });
    const list = await repo.list();
    expect(list[0]?.name).toBe("Alpha 2");
    expect(b).toMatchObject({ name: "Demo Shop — staging E2E checklist", errorCount: 0, warningCount: 0 });
  });

  it("counts problems of an invalid file", async () => {
    const repo = freshRepo();
    const p = await repo.put(projectFromText("project: p\njourneys: []\nfoo: 1\n", "x.yaml"));
    expect(p.errorCount).toBe(2);
  });

  it("deletes a project and its runs", async () => {
    const db = openAppDb(`test-${++dbCount}`);
    const repo = new ProjectRepository(db);
    const p = await repo.put(blankProject("x"));
    await (await db).put("runs", { projectId: p.id, runId: "r1" });
    await (await db).put("runs", { projectId: "other", runId: "r1" });
    await repo.delete(p.id);
    expect(await repo.get(p.id)).toBeUndefined();
    expect(await (await db).count("runs")).toBe(1);
  });
});

describe("project factories", () => {
  it("builds from text with format, schema line, comments and hash", () => {
    const p = projectFromText(demoText, "demo.yaml");
    expect(p).toMatchObject({
      fileName: "demo.yaml",
      format: "yaml",
      hasComments: true,
      savedHash: contentHash(demoText),
      sourceText: demoText,
    });
    expect(p.schemaLine).toMatch(/^# yaml-language-server/);
    expect(projectFromText('{"project":"j"}', "a.json").format).toBe("json");
    expect(() => projectFromText("a: [", "x.yaml")).toThrow(/Invalid YAML/);
  });

  it("names and suggests file names", () => {
    expect(displayName({ title: " T " }, "f.yaml")).toBe("T");
    expect(displayName({ project: "p" }, null)).toBe("p");
    expect(displayName(null, "f.yaml")).toBe("f.yaml");
    expect(displayName({}, null)).toBe("Untitled");
    const blank = blankProject("My Shop");
    expect(blank).toMatchObject({ fileName: null, savedHash: "", sourceText: "" });
    expect(suggestedFileName(blank)).toBe("my-shop.yaml");
    expect(suggestedFileName({ ...blank, format: "json" })).toBe("my-shop.json");
    expect(suggestedFileName({ ...blank, fileName: "keep.yml" })).toBe("keep.yml");
  });
});

describe("createAutosaver", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("saves only the last value after the delay, and flush saves now", async () => {
    const saved: number[] = [];
    const s = createAutosaver(async (v: number) => void saved.push(v), 500);
    s.schedule(1);
    s.schedule(2);
    await vi.advanceTimersByTimeAsync(499);
    expect(saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(saved).toEqual([2]);
    s.schedule(3);
    await s.flush();
    expect(saved).toEqual([2, 3]);
    s.schedule(4);
    s.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    expect(saved).toEqual([2, 3]);
  });

  it("keeps going after a failed save", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const saved: number[] = [];
    const s = createAutosaver(async (v: number) => {
      if (v === 1) throw new Error("quota");
      saved.push(v);
    }, 10);
    s.schedule(1);
    await s.flush();
    s.schedule(2);
    await s.flush();
    expect(saved).toEqual([2]);
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });
});

/** In-memory stand-ins for the File System Access API. */
function fakeFileHandle(name: string, initial: string, permission: PermissionState = "granted") {
  let content = initial;
  const handle = {
    kind: "file",
    name,
    getFile: async () => ({ name, text: async () => content }),
    createWritable: async () => ({
      write: async (t: string) => void (content = t),
      close: async () => undefined,
    }),
    queryPermission: async () => permission,
    requestPermission: async () => permission,
  };
  return {
    handle: handle as unknown as FileSystemFileHandle,
    read: () => content,
    setDisk: (t: string) => void (content = t),
  };
}

function fakeDir(tree: Record<string, string>): FileSystemDirectoryHandle {
  const dir = (prefix: string): unknown => ({
    kind: "directory",
    queryPermission: async () => "granted",
    getDirectoryHandle: async (n: string) => {
      const p = `${prefix}${n}/`;
      if (!Object.keys(tree).some((k) => k.startsWith(p))) throw new DOMException("x", "NotFoundError");
      return dir(p);
    },
    getFileHandle: async (n: string) => {
      const p = `${prefix}${n}`;
      if (!(p in tree)) throw new DOMException("x", "NotFoundError");
      return { getFile: async () => ({ text: async () => tree[p] }) };
    },
  });
  return dir("") as FileSystemDirectoryHandle;
}

describe("createBrowserFileAccess", () => {
  const chromium = (saveHandle?: FileSystemFileHandle) =>
    ({
      document,
      showOpenFilePicker: vi.fn(),
      showSaveFilePicker: vi.fn(async () => saveHandle),
      showDirectoryPicker: vi.fn(async () => {
        throw new DOMException("cancelled", "AbortError");
      }),
    }) as unknown as Window;

  it("writes in place and returns the new hash", async () => {
    const f = fakeFileHandle("a.yaml", "old");
    const access = createBrowserFileAccess(chromium());
    expect(access.canSaveInPlace).toBe(true);
    const r = await access.saveFile(
      { suggestedName: "a.yaml", fileHandle: f.handle, savedHash: contentHash("old") },
      "new",
    );
    expect(r).toMatchObject({ status: "saved", fileName: "a.yaml", savedHash: contentHash("new") });
    expect(f.read()).toBe("new");
  });

  it("returns a conflict when the file changed on disk, and overwrites with force", async () => {
    const f = fakeFileHandle("a.yaml", "old");
    const access = createBrowserFileAccess(chromium());
    f.setDisk("edited elsewhere");
    const target = { suggestedName: "a.yaml", fileHandle: f.handle, savedHash: contentHash("old") };
    expect(await access.saveFile(target, "mine")).toEqual({
      status: "conflict",
      diskText: "edited elsewhere",
    });
    expect(f.read()).toBe("edited elsewhere");
    expect((await access.saveFile(target, "mine", { force: true })).status).toBe("saved");
    expect(f.read()).toBe("mine");
  });

  it("asks where to save a project without a file, and reports a denied permission as cancelled", async () => {
    const picked = fakeFileHandle("picked.yaml", "");
    const access = createBrowserFileAccess(chromium(picked.handle));
    expect(await access.saveFile({ suggestedName: "p.yaml", savedHash: "" }, "x")).toMatchObject({
      status: "saved",
      fileName: "picked.yaml",
    });
    const denied = fakeFileHandle("d.yaml", "", "denied");
    expect(
      await access.saveFile({ suggestedName: "d.yaml", fileHandle: denied.handle, savedHash: "" }, "x"),
    ).toEqual({ status: "cancelled" });
    expect(await access.linkFolder()).toBeNull();
  });

  it("downloads when the browser cannot save in place", async () => {
    const created = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const access = createBrowserFileAccess({ document } as unknown as Window);
    expect(access.canSaveInPlace).toBe(false);
    expect(await access.saveFile({ suggestedName: "p.yaml", savedHash: "" }, "x")).toEqual({
      status: "downloaded",
      fileName: "p.yaml",
      savedHash: contentHash("x"),
    });
    expect(click).toHaveBeenCalledOnce();
    expect(await access.linkFolder()).toBeNull();
    created.mockRestore();
    click.mockRestore();
  });
});

describe("folder reading", () => {
  const dir = fakeDir({ "docs/plan.md": "TC-1", "e2e/a.spec.ts": "test" });

  it("reads files inside the folder only", async () => {
    expect(await readRelative(dir, "docs/plan.md")).toBe("TC-1");
    expect(await readRelative(dir, "./e2e/../docs/plan.md")).toBe("TC-1");
    expect(await readRelative(dir, "missing.md")).toBeNull();
    expect(await readRelative(dir, "../outside.md")).toBeNull();
    expect(await readRelative(dir, "nope/plan.md")).toBeNull();
  });

  it("builds a validation context, empty without a folder", async () => {
    expect(await folderValidationContext(undefined)).toEqual({});
    expect(await (await folderValidationContext(dir)).readTestFile?.("e2e/a.spec.ts")).toBe("test");
  });

  it("does not report files as missing when the folder permission was dropped", async () => {
    let state: PermissionState = "prompt";
    const requestPermission = vi.fn(async () => (state = "granted"));
    const locked = Object.assign(fakeDir({ "a.ts": 'test("pays")' }), {
      queryPermission: async () => state,
      requestPermission,
    });
    const file = minimalFile(
      { refTypes: { plan: {} }, coverage: [{ refType: "plan", file: "plan.md" }] },
      { tests: ["a.ts › pays", "gone.ts › x"] },
    );
    const codes = async () =>
      (await validate(file, await folderValidationContext(locked))).map((i) => i.code);

    expect(await canReadFolder(locked)).toBe(false);
    expect(await codes()).toEqual(["coverage.fileUnavailable"]);
    expect(requestPermission).not.toHaveBeenCalled();

    expect(await requestFolderAccess(locked)).toBe(true);
    expect(await codes()).toEqual(["coverage.fileUnavailable", "test.fileNotFound"]);
  });
});

describe("requestPersistentStorage", () => {
  it("asks once and survives missing APIs", async () => {
    const persist = vi.fn(async () => true);
    const nav = { storage: { persisted: async () => false, persist } } as unknown as Navigator;
    expect(await requestPersistentStorage(nav)).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
    expect(await requestPersistentStorage({} as Navigator)).toBe(false);
    expect(await requestPersistentStorage(undefined)).toBe(false);
  });
});
