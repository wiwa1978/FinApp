import { LogoWithText } from "@/components/icons/logo";

export function Footer() {
  return (
    <footer className="border-t border-border/80 bg-muted/25 py-10">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 text-xs text-muted-foreground sm:flex-row">
        <div className="flex items-center gap-3">
          <LogoWithText className="text-foreground" />
          <span className="hidden h-3.5 w-px bg-border sm:inline-block" />
          <span className="font-mono text-[11px] text-muted-foreground/80">BE · 10% CGT</span>
        </div>
        <p>Belgian Portfolio, Banking &amp; 10% Capital Gains Tax Cockpit · NL / EN / FR</p>
      </div>
    </footer>
  );
}
