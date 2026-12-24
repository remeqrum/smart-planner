import type { LucideIcon } from "lucide-react";

const SIZES = {
  sm: { box: "size-7 rounded-tile", icon: 16 },
  md: { box: "size-8 rounded-tile", icon: 18 },
  lg: { box: "size-12 rounded-control", icon: 26 },
} as const;

interface IconTileProps {
  icon: LucideIcon;
  color: string;
  size?: keyof typeof SIZES;
}

/** Colored square with a white icon, used for section and card headers. */
export function IconTile({ icon: Icon, color, size = "md" }: IconTileProps) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={`ui-icon-tile grid shrink-0 place-items-center text-white shadow-icon ${s.box}`}
      style={{ backgroundColor: color }}
    >
      <Icon size={s.icon} strokeWidth={2.4} />
    </span>
  );
}
