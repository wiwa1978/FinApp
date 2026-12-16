import React from "react";
import dynamic from "next/dynamic";
import type { PlatformWebContribution } from "@platform/module-contracts";

const TierMatrixPage = dynamic(
  () => import("@/features/finapp/TierMatrixPage")
);

export const productAdminRouteContributions: readonly PlatformWebContribution[] = [
  {
    id: "finapp-admin-routes",
    routes: [
      {
        id: "finapp-admin-tiers",
        path: "/extensions/tiers",
        render: () => React.createElement(TierMatrixPage),
      },
    ],
  },
];
