"use client";

import React from "react";
import {
  Breadcrumb,
  BreadcrumbList,
} from "@/components/ui/breadcrumb";
import BreadcrumbPageClient from "@/components/layout/backend/shared/breadcrumb-pageclient";
import { useApp } from "./AppProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { messages } = useApp();

  return (
    <div
      className="flex min-h-screen flex-col transition-colors duration-150"
      style={{ backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
    >
      {/* Second Bar: Breadcrumbs */}
      <div
        className="flex items-center border-b px-4 py-2 sm:px-6"
        style={{
          backgroundColor: "var(--app-surface)",
          borderColor: "var(--app-border)",
        }}
      >
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbPageClient />
          </BreadcrumbList>
        </Breadcrumb>
      </div>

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
