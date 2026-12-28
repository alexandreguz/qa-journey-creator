/** App-wide services, provided through context so tests can swap them for fakes. */
import { createContext, useContext } from "react";
import type { FileAccess } from "../storage/files";
import type { ProjectRepository } from "../storage/projects";

export interface Services {
  projects: ProjectRepository;
  files: FileAccess;
  /** Downloads a text file from a public http(s) URL. */
  fetchText(url: string): Promise<string>;
}

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const s = useContext(ServicesContext);
  if (!s) throw new Error("useServices must be used inside <ServicesProvider>");
  return s;
}

export async function fetchText(url: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Enter a full URL, starting with https://");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
    throw new Error("Only http and https URLs are supported.");
  const res = await fetch(parsed, {
    headers: { Accept: "text/plain, application/yaml, application/json, */*" },
  });
  if (!res.ok) throw new Error(`Could not download the file (HTTP ${res.status}).`);
  return res.text();
}
