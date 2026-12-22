import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("text-lg font-bold tracking-tight", className)}>
      f<span className="text-primary">.</span>
    </span>
  );
}

export function LogoWithText({ className }: { className?: string }) {
  return (
    <span className={cn("text-lg font-bold tracking-tight", className)}>
      finapp<span className="text-primary">.</span>
    </span>
  );
}
