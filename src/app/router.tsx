import { createHashRouter, type RouteObject } from "react-router";
import { HomePage } from "../features/projects/HomePage";
import { ProjectPage } from "../features/projects/ProjectPage";
import { RunPlaceholderPage } from "../features/run/RunPlaceholderPage";
import { AppLayout } from "./AppLayout";
import { RouteError } from "./ErrorBoundary";
import { NotFound } from "./NotFound";

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "p/:projectId/edit/*", element: <ProjectPage /> },
      { path: "p/:projectId/run", element: <RunPlaceholderPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
];

/** Hash URLs (#/p/…) because GitHub Pages cannot rewrite paths to index.html. */
export const createAppRouter = () => createHashRouter(routes);
