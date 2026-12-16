import type { PlatformWebContribution } from "@platform/module-contracts";

export const productAdminContributions: readonly PlatformWebContribution[] = [
  {
    id: "finapp-admin",
    navigation: [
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
            tiers: "Plans & Capabilities",
          },
        },
      },
      nl: {
        finapp: {
          admin: {
            tiers: "Pakketten & Rechten",
          },
        },
      },
      fr: {
        finapp: {
          admin: {
            tiers: "Plans & Capacités",
          },
        },
      },
    },
  },
];
