import { Image } from "expo-image";
import { useMemo } from "react";

import { badgeDataUri } from "../../lib/badge-art";
import { AREA_COLOR, tierMetal, type BadgeState } from "../../lib/badges";

/** One badge's art at the given width (the shield is 7:6 tall). Greyed out until earned. */
export function BadgeArt({ badge, size }: { badge: BadgeState; size: number }) {
  const { def, tier, label } = badge;
  const uri = useMemo(
    () =>
      badgeDataUri({
        id: def.id,
        glyph: def.glyph,
        color: AREA_COLOR[def.area],
        tier: def.goals.length > 1 ? tier : 0,
        metal: def.goals.length > 1 && tier > 0 ? tierMetal(tier, def.goals.length) : undefined,
        label,
        locked: tier === 0,
      }),
    [def, tier, label]
  );
  return (
    <Image
      source={{ uri }}
      style={{ width: size, height: (size * 140) / 120, opacity: tier === 0 ? 0.55 : 1 }}
      contentFit="contain"
      accessible={false}
    />
  );
}
