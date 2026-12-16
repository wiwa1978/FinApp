/**
 * How the installed product presents the signed-in customer shell.
 */

export { AppProvider as ProductShellProvider } from "@/features/finapp/components/AppProvider";
export { FinappTopbarControls as ProductTopbarControls } from "@/features/finapp/components/FinappTopbarControls";

export const productHomePath = "/dashboard";

export const productShellMetadata = {
  title: "MeerwaardeBelasting",
  description: "Belgian Capital Gains Tax & Portfolio Tracker",
};
