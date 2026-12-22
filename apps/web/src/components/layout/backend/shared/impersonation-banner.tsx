"use client";

import { AlertTriangle, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { getPublicRuntimeConfig } from "@platform/frontend-shared/runtime-config";
import { toast } from "@platform/frontend-shared/toast";

import { Button } from "@/components/ui/button";
import { useHydratedSession } from "@/lib/auth-client";
import { useRouter } from "@/i18n/navigation";
import { stopAdminImpersonation } from "@/lib/services/admin";

function isImpersonated(session: unknown) {
  if (!session || typeof session !== "object" || !("session" in session)) {
    return false;
  }

  const sessionData = session.session;
  return (
    !!sessionData &&
    typeof sessionData === "object" &&
    "impersonatedBy" in sessionData &&
    !!sessionData.impersonatedBy
  );
}

export function ImpersonationBanner() {
  const t = useTranslations("admin.impersonation");
  const router = useRouter();
  const { data: session } = useHydratedSession();

  if (!isImpersonated(session) || !session?.user) {
    return null;
  }

  const handleStopImpersonating = async () => {
    try {
      const result = await stopAdminImpersonation();
      if ((result as { error?: unknown }).error) {
        toast.error(t("stopError"));
        return;
      }

      const adminAppUrl = getPublicRuntimeConfig().NEXT_PUBLIC_ADMIN_APP_URL;
      if (!adminAppUrl) {
        toast.error(t("adminUrlMissing"));
        router.refresh();
        return;
      }

      toast.success(t("stopped"));
      window.location.assign(new URL("/admin/users", adminAppUrl).toString());
    } catch {
      toast.error(t("stopError"));
    }
  };

  return (
    <div className="bg-amber-500 text-amber-950 px-4 py-2 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="text-sm font-medium">
          {t("active", { email: session.user.email })}
        </span>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={handleStopImpersonating}
        className="bg-amber-600 border-amber-700 text-amber-950 hover:bg-amber-700"
      >
        <X className="h-4 w-4 mr-1" />
        {t("stop")}
      </Button>
    </div>
  );
}
