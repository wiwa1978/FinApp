import type { PlatformWebContribution } from "@platform/module-contracts";

export const productAdminContributions: readonly PlatformWebContribution[] = [
  {
    id: "finapp-admin",
    navigation: [
      {
        id: "finapp-admin-insights",
        href: "/extensions/insights",
        labelKey: "finapp.admin.insights",
        iconKey: "activity",
        order: 40,
      },
      {
        id: "finapp-admin-tiers",
        href: "/extensions/tiers",
        labelKey: "finapp.admin.tiers",
        iconKey: "SlidersHorizontal",
        order: 50,
      },
    ],
    messages: {
      en: {
        finapp: {
          admin: {
            insights: "Product Insights",
            tiers: "Plans & Capabilities",
          },
        },
      },
      nl: {
        finapp: {
          admin: {
            insights: "Productinzichten",
            tiers: "Pakketten & Rechten",
          },
        },
      },
      fr: {
        finapp: {
          admin: {
            insights: "Aperçu Produit",
            tiers: "Plans & Capacités",
          },
        },
      },
    },
  },
];
