"use client";

import React from "react";
import { useApp } from "./AppProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { messages } = useApp();

  return (
    <div
      className="flex min-h-screen flex-col transition-colors duration-150"
      style={{ backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
    >
      {/* Page Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8">
        {children}
      </main>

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
