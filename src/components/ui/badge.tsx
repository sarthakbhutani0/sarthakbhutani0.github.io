import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "default",
  children,
}: {
  className?: string;
  variant?: "default" | "accent" | "success" | "muted";
  children: React.ReactNode;
}) {
  const variants = {
    default: "border-border bg-muted text-muted-foreground",
    accent: "border-accent/30 bg-accent/10 text-accent",
    success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
    muted: "border-transparent bg-muted text-muted-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
