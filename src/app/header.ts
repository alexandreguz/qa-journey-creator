/** Lets a page show its project in the app header. */
import { createContext, useContext, useEffect } from "react";

export interface HeaderProject {
  name: string;
  /** Where saves go, e.g. "Saving to file: demo.yaml". */
  storage: string;
  /** True when saves overwrite a file in place. */
  inPlace: boolean;
}

export type Setter = (p: HeaderProject | null) => void;
export const HeaderContext = createContext<{ project: HeaderProject | null; setProject: Setter }>({
  project: null,
  setProject: () => undefined,
});

export const useHeaderProject = () => useContext(HeaderContext).project;

/** Shows `project` in the header while the calling page is mounted. */
export function useShowProjectInHeader(project: HeaderProject | null) {
  const { setProject } = useContext(HeaderContext);
  const key = project ? `${project.name}\u0000${project.storage}\u0000${String(project.inPlace)}` : "";
  useEffect(() => {
    setProject(project);
    return () => setProject(null);
    // `key` captures every field of `project`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, setProject]);
}
