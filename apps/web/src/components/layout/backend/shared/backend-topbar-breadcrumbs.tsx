import {
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  Breadcrumb,
  BreadcrumbList,
} from "@/components/ui/breadcrumb";
import BreadcrumbPageClient from "./breadcrumb-pageclient";

export function BackendTopbarBreadcrumbs() {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <SidebarTrigger className="hover:bg-muted -ml-1 h-8 w-8 transition-colors" />
      <Breadcrumb className="hidden lg:flex">
        <BreadcrumbList className="flex-nowrap gap-1 text-xs">
          <BreadcrumbPageClient />
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
