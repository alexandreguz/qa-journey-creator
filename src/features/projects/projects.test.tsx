import "fake-indexeddb/auto";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Providers } from "../../app/Providers";
import { routes } from "../../app/router";
import type { Services } from "../../app/services";
import type { JourneysFile } from "../../domain";
import { demoText, minimalFile } from "../../domain/fixtures.test-helpers";
import {
  blankProject,
  openAppDb,
  projectFromText,
  ProjectRepository,
  type FileAccess,
  type ProjectRecord,
} from "../../storage";

let dbCount = 0;

interface SetupOptions {
  files?: Partial<FileAccess>;
  fetchText?: Services["fetchText"];
  /** Projects stored before the app renders. */
  seed?: ProjectRecord[];
  /** Folder linked to every project read from the database (fakes cannot be stored in it). */
  linkedDir?: FileSystemDirectoryHandle;
  /** Initial route; receives the stored seed projects. */
  path?: (seeded: ProjectRecord[]) => string;
}

async function setup(opts: SetupOptions = {}) {
  const projects = new ProjectRepository(openAppDb(`ui-${++dbCount}`));
  const seeded: ProjectRecord[] = [];
  for (const p of opts.seed ?? []) seeded.push(await projects.put(p));
  const { linkedDir } = opts;
  if (linkedDir) {
    const get = projects.get.bind(projects);
    vi.spyOn(projects, "get").mockImplementation(async (id) => {
      const p = await get(id);
      return p && { ...p, linkedDir };
    });
  }
  const files: FileAccess = {
    canSaveInPlace: false,
    canLinkFolder: false,
    openFile: vi.fn(async () => null),
    saveFile: vi.fn<FileAccess["saveFile"]>(async () => ({
      status: "downloaded",
      fileName: "x.yaml",
      savedHash: "h",
    })),
    linkFolder: vi.fn(async () => null),
    ...opts.files,
  };
  const services: Services = { projects, files, fetchText: opts.fetchText ?? vi.fn(async () => "") };
  const router = createMemoryRouter(routes, { initialEntries: [opts.path?.(seeded) ?? "/"] });
  const user = userEvent.setup();
  render(
    <Providers services={services}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { projects, files, router, user, seeded };
}

const editPath = ([p]: ProjectRecord[]) => `/p/${p?.id ?? ""}/edit`;

describe("home", () => {
  it("creates a project and opens it", async () => {
    const { user, router } = await setup();
    expect(await screen.findByText("No projects yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /New project/ }));
    await user.type(await screen.findByLabelText(/Project name/), "My Shop");
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("heading", { name: "My Shop" })).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/p\/[\w-]+\/edit$/);
    expect(screen.getByText("Browser only: use Save to download")).toBeInTheDocument();
  });

  it("shows line and column when a file cannot be parsed", async () => {
    const { user } = await setup({
      files: {
        openFile: vi.fn(async () => ({ name: "bad.yaml", text: "project: p\nlist: [\n  a: b: c\n" })),
      },
    });
    await user.click(await screen.findByRole("button", { name: /Open file/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /bad\.yaml, line \d+, column \d+: Invalid YAML/,
    );
  });

  it("imports from a URL and reports download errors in the dialog", async () => {
    const fetchText = vi.fn(async (url: string) => {
      if (url.includes("missing")) throw new Error("Could not download the file (HTTP 404).");
      return demoText;
    });
    const { user } = await setup({ fetchText });
    await user.click(await screen.findByRole("button", { name: /Import from URL/ }));
    const input = await screen.findByLabelText(/File URL/);
    await user.type(input, "https://example.com/missing.yaml");
    await user.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByText(/HTTP 404/)).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "https://example.com/demo.yaml");
    await user.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByRole("heading", { name: /Demo Shop/ })).toBeInTheDocument();
  });

  it("lists projects with their problems and deletes after confirmation", async () => {
    const broken = blankProject("Broken");
    const { user, projects } = await setup({
      seed: [
        projectFromText(demoText, "demo-shop.yaml"),
        { ...broken, file: { ...broken.file, journeys: [] } },
      ],
    });
    const table = await screen.findByRole("table");
    expect(
      within(table)
        .getByRole("link", { name: /Demo Shop/ })
        .closest("tr"),
    ).toHaveTextContent("No errors");
    expect(within(table).getByRole("link", { name: "Broken" }).closest("tr")).toHaveTextContent("1 error");

    await user.click(within(table).getByRole("button", { name: "Delete Broken" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Files on your disk are not touched");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Broken" })).not.toBeInTheDocument());
    expect(await projects.list()).toHaveLength(1);
  });

  it("opens the example with no problems", async () => {
    const { user } = await setup();
    await user.click(await screen.findByRole("button", { name: /Open example/ }));
    expect(await screen.findByText("No problems")).toBeInTheDocument();
    expect(screen.getByText("Cases").previousElementSibling).toHaveTextContent("6");
  });
});

describe("project page", () => {
  it("asks before dropping comments, then downloads and stores the new state", async () => {
    const { user, projects, files } = await setup({
      seed: [projectFromText(demoText, "demo-shop.yaml")],
      path: editPath,
    });
    await user.click(await screen.findByRole("button", { name: /Save/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Comments will be removed");
    await user.click(within(dialog).getByRole("button", { name: "Save anyway" }));
    await waitFor(() => expect(files.saveFile).toHaveBeenCalledOnce());
    const [target, text] = vi.mocked(files.saveFile).mock.calls[0] ?? [];
    expect(target).toMatchObject({ suggestedName: "demo-shop.yaml" });
    expect(text).toMatch(/^# yaml-language-server: \$schema=/);
    expect(await screen.findByText(/Downloaded x\.yaml/)).toBeInTheDocument();
    expect((await projects.list())[0]).toMatchObject({
      fileName: "x.yaml",
      hasComments: false,
      savedHash: "h",
      sourceText: text,
    });
  });

  it("saves nothing when the comment warning is cancelled", async () => {
    const { user, files } = await setup({
      seed: [projectFromText(demoText, "demo-shop.yaml")],
      path: editPath,
    });
    await user.click(await screen.findByRole("button", { name: /Save/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(files.saveFile).not.toHaveBeenCalled();
  });

  it("overwrites after a conflict when asked", async () => {
    const saveFile = vi
      .fn<FileAccess["saveFile"]>()
      .mockResolvedValueOnce({ status: "conflict", diskText: "project: other\n" })
      .mockResolvedValueOnce({ status: "downloaded", fileName: "p.yaml", savedHash: "h2" });
    const { user } = await setup({ files: { saveFile }, seed: [blankProject("P")], path: editPath });
    await user.click(await screen.findByRole("button", { name: /Save/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Overwrite" }));
    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(2));
    expect(saveFile.mock.calls[1]?.[2]).toEqual({ force: true });
  });

  it("reloads from disk after a conflict when asked", async () => {
    const saveFile = vi.fn<FileAccess["saveFile"]>().mockResolvedValueOnce({
      status: "conflict",
      diskText: "project: other\ntitle: From disk\njourneys: []\n",
    });
    const { user } = await setup({ files: { saveFile }, seed: [blankProject("P")], path: editPath });
    await user.click(await screen.findByRole("button", { name: /Save/ }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Reload from disk" }),
    );
    expect(await screen.findByRole("heading", { name: "From disk" })).toBeInTheDocument();
    expect(saveFile).toHaveBeenCalledOnce();
  });

  it("asks to allow a linked folder again instead of reporting its files as missing", async () => {
    let state: PermissionState = "prompt";
    const answers: PermissionState[] = ["denied", "granted"];
    const linkedDir = {
      name: "shop",
      queryPermission: async () => state,
      requestPermission: async () => (state = answers.shift() ?? "denied"),
      getFileHandle: async () => {
        throw new DOMException("x", "NotFoundError");
      },
    } as unknown as FileSystemDirectoryHandle;
    const file = minimalFile({}, { tests: ["gone.ts › x"] }) as JourneysFile;
    const { user } = await setup({ seed: [{ ...blankProject("P"), file }], path: editPath, linkedDir });

    const allow = await screen.findByRole("button", { name: "Allow access" });
    expect(screen.getByText("No problems")).toBeInTheDocument();
    await user.click(allow);
    expect(await screen.findByText(/The folder was not allowed/)).toBeInTheDocument();
    await user.click(allow);
    expect(await screen.findByText('Test file "gone.ts" was not found.')).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Allow access" })).not.toBeInTheDocument();
  });

  it("says when a project does not exist", async () => {
    await setup({ path: () => "/p/nope/edit" });
    expect(await screen.findByText("Project not found")).toBeInTheDocument();
  });
});
