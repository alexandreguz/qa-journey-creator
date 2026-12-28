import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { Providers } from "./app/Providers";
import { createAppRouter } from "./app/router";
import { fetchText } from "./app/services";
import { createBrowserFileAccess, openAppDb, ProjectRepository, requestPersistentStorage } from "./storage";

const services = {
  projects: new ProjectRepository(openAppDb()),
  files: createBrowserFileAccess(),
  fetchText,
};

void requestPersistentStorage();

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");

createRoot(root).render(
  <StrictMode>
    <Providers services={services}>
      <ErrorBoundary>
        <RouterProvider router={createAppRouter()} />
      </ErrorBoundary>
    </Providers>
  </StrictMode>,
);
