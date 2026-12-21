import { cn } from "@/lib/utils";

import Image from "next/image";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex size-10 shrink-0 items-center justify-center",
        className,
      )}
    >
      <Image
        src="/assets/img/company_logo.png"
        alt="Company Logo"
        fill
        className="object-contain"
      />
    </div>
  );
}

export function BrandLogo({
  className,
  showSubtitle = true,
  inverted = false,
}: {
  className?: string;
  showSubtitle?: boolean;
  inverted?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <BrandMark className={cn('hidden sm:flex', inverted && 'text-primary-foreground')} />
      <div className="flex flex-col leading-tight">
        <span
          className={cn(
            "max-w-[10rem] truncate text-sm font-extrabold tracking-tight sm:max-w-none sm:text-base",
            inverted ? "text-primary-foreground" : "text-primary",
          )}
        >
          A-CAT Intelligence
        </span>
        {showSubtitle && (
          <span
            className={cn(
              "text-xs",
              inverted ? "text-primary-foreground/70" : "text-muted-foreground",
            )}
          >
            Adaptive Computer Assisted Test
          </span>
        )}
      </div>
    </div>
  );
}
