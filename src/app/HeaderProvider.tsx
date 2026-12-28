import { useState, type ReactNode } from "react";
import { HeaderContext, type HeaderProject } from "./header";

export function HeaderProvider({ children }: { children: ReactNode }) {
  const [project, setProject] = useState<HeaderProject | null>(null);
  return <HeaderContext.Provider value={{ project, setProject }}>{children}</HeaderContext.Provider>;
}
