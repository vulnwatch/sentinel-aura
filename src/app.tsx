import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { I18nProvider } from "react-aria-components";
import type { AppRouter } from "./router";

interface AppProps {
  router: AppRouter;
  queryClient: QueryClient;
}

// The locale is that of the texts of the UI (docs/behaviors.md, Style).
// Without it, React Aria takes the language of the browser for the names, the
// descriptions, and the announcements that it adds, for the search of an
// option by its first letters, and for the direction of the arrow keys and of
// the popovers. The date fields set their own (src/components/date-field.tsx).
export function App({ router, queryClient }: AppProps) {
  return (
    <I18nProvider locale="en-US">
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>
  );
}
