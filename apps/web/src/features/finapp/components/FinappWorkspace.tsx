"use client";

import React from "react";
import { AppProvider } from "./AppProvider";
import { AppShell } from "./AppShell";

export function FinappWorkspace({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
