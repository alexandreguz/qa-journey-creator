import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages serves the app from /<repo>/.
  base: process.env.VITE_BASE ?? "/qa-journey-creator/",
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Libraries change less often than the app: separate chunks stay cached across releases.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: "mantine", test: /node_modules[\\/](@mantine|@floating-ui|react-remove-scroll|@tabler)/ },
            { name: "format", test: /node_modules[\\/](zod|yaml)[\\/]/ },
          ],
        },
      },
    },
  },
});
