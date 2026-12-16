import {
  SidebarTrigger,
} from "@/components/ui/sidebar";

export function BackendTopbarBreadcrumbs() {
  return (
    <div className="flex shrink-0 items-center">
      <SidebarTrigger className="hover:bg-muted -ml-1 h-8 w-8 transition-colors" />
    </div>
  );
}
