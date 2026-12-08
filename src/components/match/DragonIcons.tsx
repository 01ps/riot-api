import infernalIcon from "@/components/icons/infernal.svg";
import oceanIcon from "@/components/icons/ocean.svg";
import mountainIcon from "@/components/icons/mountain.svg";
import cloudIcon from "@/components/icons/cloud.svg";
import elderIcon from "@/components/icons/elder.svg";
import { cn } from "@/lib/utils";

interface DragonSvgMeta {
  src: string;
  label: string;
}

const DRAGON_SVG_MAP: Record<string, DragonSvgMeta> = {
  infernal: { src: infernalIcon, label: "Dragão Infernal" },
  fire: { src: infernalIcon, label: "Dragão Infernal" },
  ocean: { src: oceanIcon, label: "Dragão do Oceano" },
  water: { src: oceanIcon, label: "Dragão do Oceano" },
  mountain: { src: mountainIcon, label: "Dragão da Montanha" },
  earth: { src: mountainIcon, label: "Dragão da Montanha" },
  cloud: { src: cloudIcon, label: "Dragão das Nuvens" },
  air: { src: cloudIcon, label: "Dragão das Nuvens" },
  elder: { src: elderIcon, label: "Dragão Ancião" },
};

interface DragonBadgeMeta {
  initial: string;
  label: string;
  className: string;
}

const DRAGON_PILL_MAP: Record<string, DragonBadgeMeta> = {
  hextech: {
    initial: "H",
    label: "Dragão Hextec",
    className: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
  },
  chemtech: {
    initial: "C",
    label: "Dragão Quimtec",
    className: "border-lime-500/40 bg-lime-500/15 text-lime-300",
  },
};

export interface DragonIconsProps {
  dragons: string[];
  align?: "left" | "right";
  className?: string;
}

export function DragonIcons({
  dragons,
  align = "left",
  className,
}: DragonIconsProps) {
  if (dragons.length === 0) {
    return (
      <span
        className={cn(
          "inline-flex items-center text-xs text-muted-foreground",
          align === "right" && "justify-end",
          className,
        )}
        aria-label="Nenhum dragão"
      >
        —
      </span>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5",
        align === "right" && "justify-end",
        className,
      )}
      aria-label={`${dragons.length} dragões`}
    >
      {dragons.map((dragon, index) => {
        const normalized = dragon.trim().toLowerCase();
        const svgMeta = DRAGON_SVG_MAP[normalized];

        if (svgMeta) {
          return (
            <span
              key={`${normalized}-${index}`}
              title={svgMeta.label}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border/60 bg-background/60 p-1"
            >
              <img
                src={svgMeta.src}
                alt={svgMeta.label}
                className="h-4 w-4 object-contain"
                loading="lazy"
              />
            </span>
          );
        }

        const pillMeta = DRAGON_PILL_MAP[normalized] ?? {
          initial: normalized.charAt(0).toUpperCase() || "D",
          label: dragon || "Dragão",
          className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
        };

        return (
          <span
            key={`${normalized}-${index}`}
            title={pillMeta.label}
            aria-label={pillMeta.label}
            className={cn(
              "inline-flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-bold uppercase tracking-tight",
              pillMeta.className,
            )}
          >
            {pillMeta.initial}
          </span>
        );
      })}
    </div>
  );
}
