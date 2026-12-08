import { Image } from "expo-image";
import { useMemo } from "react";
import { View } from "react-native";

import { badgeDataUri, MEDALLION } from "../../lib/badge-art";
import { AREA_COLOR, tierMetal, type BadgeState } from "../../lib/badges";
import { planCover } from "../../lib/plan-covers";

/**
 * One badge's art at the given width (the shield is 7:6 tall). Greyed out until earned. A finished
 * guided study's badge shows that study's cover in a round frame on the shield. The metal tip writes
 * only what stays readable at this size: number and unit from 100 wide, the number alone from 64,
 * and nothing smaller, where the caller shows the level as text (see `badgeLevel`).
 */
export function BadgeArt({ badge, size }: { badge: BadgeState; size: number }) {
  const { def, tier, label } = badge;
  const cover = def.id.startsWith("study-") ? planCover(def.id.slice("study-".length)) : null;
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
        medallion: !!cover && tier > 0,
        tipText: size >= 100 ? "full" : size >= 64 ? "number" : "none",
      }),
    [def, tier, label, cover, size]
  );
  const unit = size / 120;
  return (
    <View style={{ width: size, height: size * (140 / 120), opacity: tier === 0 ? 0.55 : 1 }}>
      <Image source={{ uri }} style={{ width: size, height: (size * 140) / 120 }} contentFit="contain" accessible={false} />
      {cover && tier > 0 ? (
        <Image
          source={cover}
          contentFit="cover"
          accessible={false}
          style={{
            position: "absolute",
            left: (MEDALLION.cx - MEDALLION.r) * unit,
            top: (MEDALLION.cy - MEDALLION.r) * unit,
            width: MEDALLION.r * 2 * unit,
            height: MEDALLION.r * 2 * unit,
            borderRadius: MEDALLION.r * unit,
          }}
        />
      ) : null}
    </View>
  );
}
