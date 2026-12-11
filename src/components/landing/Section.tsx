import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/**
 * Every landing section sits in the booklet margin: a narrow left rail carries
 * the printed index + rotated caption, the wide right column carries content.
 */
export function Section({
  id,
  index,
  label,
  children,
  className,
  tone = "paper",
  wide = false,
}: {
  id?: string;
  index: string;
  label: string;
  children: ReactNode;
  className?: string;
  tone?: "paper" | "band";
  wide?: boolean;
}) {
  const dark = tone === "band";
  return (
    <section
      id={id}
      className={cn(
        "relative border-t",
        dark ? "border-white/10 bg-band text-band-fg" : "border-line",
        className
      )}
    >
      <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-10">
        <div
          className={cn(
            "grid gap-7 py-16 sm:py-20 lg:grid-cols-[150px_minmax(0,1fr)] lg:gap-14 lg:py-28",
            wide && "lg:grid-cols-[150px_minmax(0,1fr)]"
          )}
        >
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="flex items-center gap-3 lg:block">
              <span
                className={cn(
                  "num text-[11px] font-medium",
                  dark ? "text-white/55" : "text-electric"
                )}
              >
                {index}
              </span>
              <span
                className={cn(
                  "h-px w-6 lg:my-3 lg:block lg:w-10",
                  dark ? "bg-white/25" : "bg-line-strong"
                )}
                aria-hidden="true"
              />
              <span className={cn("label", dark ? "text-white/55" : "text-muted-warm")}>
                {label}
              </span>
            </div>
            <div
              className={cn(
                "mt-6 hidden h-px w-10 lg:block",
                dark ? "bg-white/20" : "bg-line"
              )}
              aria-hidden="true"
            />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.div>
        </div>
      </div>
    </section>
  );
}

export function Display({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2 className={cn("display text-[clamp(2rem,4.4vw,3.5rem)] font-semibold", className)}>
      {children}
    </h2>
  );
}
