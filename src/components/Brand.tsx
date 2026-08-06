import { Link } from "react-router";
import { cn } from "@/lib/utils";

/**
 * Dev Transparency AI brand mark: a signal-green "D/" block plus the
 * wordmark. Clickable, returns to the landing page.
 */
export function Brand({
  className,
  showWordmark = true,
}: {
  className?: string;
  showWordmark?: boolean;
}) {
  return (
    <Link
      to="/"
      className={cn(
        "group inline-flex items-center gap-2.5 no-underline",
        className,
      )}
    >
      <span className="grid size-8 shrink-0 place-items-center border-2 border-foreground bg-primary font-mono text-sm font-bold text-primary-foreground shadow-hard-sm transition-transform duration-150 group-hover:-translate-y-0.5 group-active:translate-y-0">
        D/
      </span>
      {showWordmark && (
        <span className="text-sm font-bold tracking-tight text-foreground">
          DevTransparency
          <span className="font-mono text-primary"> AI</span>
        </span>
      )}
    </Link>
  );
}
