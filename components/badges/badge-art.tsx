import { Image } from "expo-image";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { badgeDataUri, badgeSvg, MEDALLION } from "../../lib/badge-art";
import { AREA_COLOR, tierMetal, type BadgeState } from "../../lib/badges";
import { planCover } from "../../lib/plan-covers";

/**
 * One badge's art at the given width (the shield is 7:6 tall). Greyed out until earned. A finished
 * guided study's badge shows that study's cover in a round frame on the shield. The metal tip writes
 * only the milestone number. The surrounding copy supplies the unit.
 */
export function BadgeArt({ badge, size }: { badge: BadgeState; size: number }) {
  const { def, tier, label } = badge;
  const cover = def.id.startsWith("study-") ? planCover(def.id.slice("study-".length)) : null;
  const opts = useMemo(
    () => ({
        id: def.id,
        glyph: def.glyph,
        color: AREA_COLOR[def.area],
        tier: def.goals.length > 1 ? tier : 0,
        metal: def.goals.length > 1 && tier > 0 ? tierMetal(tier, def.goals.length) : undefined,
        label,
        locked: tier === 0,
        medallion: !!cover && tier > 0,
      }),
    [def, tier, label, cover]
  );
  // The web shows the SVG as an image; the iPhone app draws it directly, as with the Places map,
  // since iOS's image loader can't be relied on for SVG (gradients, text) from a data URI.
  const web = Platform.OS === "web";
  const uri = useMemo(() => (web ? badgeDataUri(opts) : null), [web, opts]);
  const xml = useMemo(() => (web ? null : badgeSvg(opts)), [web, opts]);
  const unit = size / 120;
  return (
    <View style={{ width: size, height: size * (140 / 120), opacity: tier === 0 ? 0.55 : 1 }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: (size * 140) / 120 }} contentFit="contain" accessible={false} />
      ) : xml ? (
        <SvgXml xml={xml} width={size} height={(size * 140) / 120} accessible={false} />
      ) : null}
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
