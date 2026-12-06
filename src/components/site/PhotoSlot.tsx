import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A photograph frame. With a `src` it shows the company's photo; without one it shows a clearly
 * labelled placeholder that names the exact file to add, so nothing is ever faked or broken.
 */
export function PhotoSlot({
  src,
  alt,
  filename,
  className,
  fit = "cover",
  priority = false,
  width,
  height,
}: {
  src: string | undefined;
  alt: string;
  filename: string;
  className?: string;
  fit?: "cover" | "contain";
  priority?: boolean;
  width?: number;
  height?: number;
}) {
  if (src) {
    return (
      <div className={cn("overflow-hidden bg-surface-subtle", className)}>
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className={cn("h-full w-full", fit === "cover" ? "object-cover" : "object-contain p-6")}
        />
      </div>
    );
  }
  return (
    <div
      role="img"
      aria-label={`${alt} (photograph to be added)`}
      className={cn("flex flex-col items-center justify-center gap-3 border border-dashed border-border bg-surface-subtle p-6 text-center text-muted-foreground", className)}
    >
      <ImageIcon className="h-9 w-9" strokeWidth={1.25} aria-hidden="true" />
      <p className="type-small">Photograph to be added</p>
      <p className="font-mono text-xs text-heading">{filename}</p>
    </div>
  );
}
