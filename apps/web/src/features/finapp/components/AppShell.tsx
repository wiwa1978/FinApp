"use client";

import React from "react";
import { useApp } from "./AppProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { messages } = useApp();

  return (
    <div
      className="flex min-h-[calc(100svh-5rem)] flex-col transition-colors duration-150"
      style={{ backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
    >
      {/* Page Content */}
      <div className="mx-auto w-full max-w-[100rem] flex-1 px-0 py-2 sm:px-2 sm:py-4 2xl:max-w-[112rem]">
        {children}
      </div>

      <footer
        className="border-t py-3.5 text-center text-[11px]"
        style={{
          backgroundColor: "var(--app-surface)",
          borderColor: "var(--app-border)",
          color: "var(--app-text-muted)",
        }}
      >
        {messages.disclaimer.notTaxAdvice}
      </footer>
    </div>
  );
}
