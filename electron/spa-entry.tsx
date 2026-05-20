import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createRouter, createMemoryHistory } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { routeTree } from "../src/routeTree.gen";
import { Toaster } from "../src/components/ui/sonner";
import { AppSidebar } from "../src/components/AppSidebar";
import "../src/styles.css";

// We bypass the SSR shell (__root.tsx html/body) by mounting a custom root.
// Instead, we render the router and wrap with our own providers + layout chrome.
const queryClient = new QueryClient();

const router = createRouter({
  routeTree,
  context: { queryClient },
  history: createMemoryHistory({ initialEntries: ["/"] }),
  defaultPreload: "intent",
  scrollRestoration: true,
  // Disable the SSR root shell for desktop — we provide our own.
  defaultPendingMinMs: 0,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Override: render router inside our own desktop layout, skipping <html>/<body> from __root.
function DesktopApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex h-screen w-full bg-background text-foreground">
        <AppSidebar />
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1400px] mx-auto px-6 py-6">
            <RouterProvider router={router} />
          </div>
        </main>
        <Toaster richColors position="top-right" theme="dark" />
      </div>
    </QueryClientProvider>
  );
}

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <DesktopApp />
  </StrictMode>,
);
