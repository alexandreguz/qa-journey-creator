import { MantineProvider } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
import type { ReactNode } from "react";
import { HeaderProvider } from "./HeaderProvider";
import type { Services } from "./services";
import { ServicesProvider } from "./ServicesProvider";
import { cssVariablesResolver, theme } from "./theme";

/** Everything a screen needs around it: theme, modals, notifications, services. */
export function Providers({ services, children }: { services: Services; children: ReactNode }) {
  return (
    <MantineProvider theme={theme} defaultColorScheme="auto" cssVariablesResolver={cssVariablesResolver}>
      <Notifications position="bottom-right" />
      <ModalsProvider>
        <ServicesProvider services={services}>
          <HeaderProvider>{children}</HeaderProvider>
        </ServicesProvider>
      </ModalsProvider>
    </MantineProvider>
  );
}
