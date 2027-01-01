import { Children, Fragment, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont, serifTitle } from "../../constants/fonts";

/**
 * The parts every Grow section is built from, so Studies, Pray, Memory and Journal read as one
 * app and differ only in what they hold:
 * - UpNextCard: one card on top with the next thing to do, and one blue button.
 * - GrowList: a small kicker with at most one text action, then grouped rows.
 * - GrowRow: a square colored icon (or a cover), a title, one line, and a chevron or a pill.
 *
 * The look is "grouped on white": a white page, soft gray cards with no borders, hairline
 * separators, and sentence-case earth kickers.
 */

export const BLUE = "#4A6FA5";
export const EARTH = "#C19A6B";
/** Square icon fills, one per kind of thing, the same everywhere in the app. */
export const ICON_COLORS = {
  blue: BLUE,
  earth: EARTH,
  rose: "#B07A8F",
  green: "#3F8F6A",
  purple: "#8B5CF6",
} as const;
export type IconColor = keyof typeof ICON_COLORS;

/** A grouped card: soft gray on white, deep slate in dark, no border. */
export const CARD = "rounded-2xl bg-[#F4F5F7] dark:bg-[#1C2433]";
/** The hairline between rows of a grouped card. */
export const SEPARATOR = "h-px bg-[#E9EBEF] dark:bg-[#263043]";
/** The small sentence-case label above a card or list. */
export const KICKER = "text-[12px] font-semibold text-[#8A6A44] dark:text-[#D6B68E]";

/** A rounded square with a colored fill and a white glyph. */
export function SquareIcon({
  icon,
  color = "blue",
  size = 30,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color?: IconColor;
  size?: number;
}) {
  return (
    <View
      className="items-center justify-center"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.27), backgroundColor: ICON_COLORS[color] }}
    >
      <Ionicons name={icon} size={Math.round(size * 0.53)} color="#FFFFFF" />
    </View>
  );
}

export function UpNextCard({
  context,
  title,
  line,
  progress,
  action,
  onAction,
  link,
  onLink,
  stackActions = false,
}: {
  /** A few words on the right of the label, like the plan's name. */
  context?: string;
  title: string;
  line?: string;
  /** 0 to 1, for a plan or a deck. */
  progress?: number;
  action: string;
  onAction: () => void;
  /** One quiet text action beside the button. */
  link?: string;
  onLink?: () => void;
  /** Long optional action labels on weekly studies need a full-width row on small phones. */
  stackActions?: boolean;
}) {
  return (
    <View className={`${CARD} px-4 pt-4 pb-4 mb-7`}>
      <Text className={`${KICKER} mb-1.5`} numberOfLines={1}>
        Up next{context ? <Text className="text-gray-500 dark:text-gray-400 font-medium"> · {context}</Text> : null}
      </Text>
      <Text style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white">
        {title}
      </Text>
      {line ? <Text className="text-[14px] leading-5 text-gray-500 dark:text-gray-400 mt-1">{line}</Text> : null}
      {progress != null ? (
        <View className="h-1 rounded-full bg-[#E3E6EB] dark:bg-[#2C3850] overflow-hidden mt-3">
          <View className="h-full rounded-full" style={{ width: `${Math.max(4, Math.min(100, progress * 100))}%`, backgroundColor: EARTH }} />
        </View>
      ) : null}
      <View className={stackActions ? "mt-4" : "flex-row items-center mt-4"} style={{ gap: stackActions ? 6 : 16 }}>
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          className={`${stackActions ? "min-h-[44px]" : "flex-1"} items-center justify-center rounded-xl py-3 px-2 active:opacity-80`}
          style={{ backgroundColor: BLUE }}
        >
          <Text className="text-[15px] font-semibold text-white">{action}</Text>
        </Pressable>
        {link && onLink ? (stackActions ? <View className="min-h-[44px] items-center justify-center"><TextAction label={link} onPress={onLink} /></View> : <TextAction label={link} onPress={onLink} />) : null}
      </View>
    </View>
  );
}

/** The one style for every secondary action in Grow: blue text. */
export function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={10} className="active:opacity-60">
      <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">{label}</Text>
    </Pressable>
  );
}

export function GrowList({
  label,
  action,
  onAction,
  note,
  children,
}: {
  /** Left out for a list that follows straight on from the one above. */
  label?: string;
  action?: string;
  onAction?: () => void;
  /** A line under the label, before the rows. */
  note?: ReactNode;
  children: ReactNode;
}) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View className="mb-7">
      {label ? (
        <View className="flex-row items-baseline justify-between mb-2 px-1">
          <Text className={`${KICKER} flex-shrink`} numberOfLines={1}>
            {label}
          </Text>
          {action && onAction ? <TextAction label={action} onPress={onAction} /> : null}
        </View>
      ) : null}
      {note}
      {rows.length > 0 && (
        <View className={`${CARD} overflow-hidden`}>
          {rows.map((row, i) => (
            <Fragment key={i}>
              {i > 0 && <View className={`${SEPARATOR} ml-[58px]`} />}
              {row}
            </Fragment>
          ))}
        </View>
      )}
    </View>
  );
}

export function GrowRow({
  icon,
  color = "blue",
  art,
  title,
  sub,
  serif,
  right,
  onPress,
  accessibilityLabel,
  expanded,
  chevron = "chevron-forward",
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  /** The icon's fill: what kind of thing the row is (blue reading, earth memory, rose prayer...). */
  color?: IconColor;
  /** In place of the icon, like a study's cover. */
  art?: ReactNode;
  title: string;
  sub?: string;
  /** Titles that are someone's own words (a prayer, an entry) use the Scripture font. */
  serif?: boolean;
  /** A pill or other control in place of the chevron. */
  right?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  expanded?: boolean;
  chevron?: "chevron-forward" | "chevron-up" | "chevron-down";
}) {
  return (
    <View className="flex-row items-center">
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? "button" : undefined}
        aria-expanded={expanded}
        accessibilityLabel={accessibilityLabel ?? `${title}${sub ? `. ${sub}` : ""}`}
        className="flex-1 flex-row items-center pl-4 py-3 active:opacity-70"
      >
        {art ?? (
          <View className="mr-3">
            <SquareIcon icon={icon ?? "ellipse-outline"} color={color} />
          </View>
        )}
        <View className="flex-1 pr-3">
          <Text
            style={serif ? { fontFamily: serifFont } : undefined}
            className={serif ? "text-[15px] leading-5 text-gray-900 dark:text-white" : "text-[15px] font-semibold text-gray-900 dark:text-white"}
            numberOfLines={2}
          >
            {title}
          </Text>
          {sub ? (
            <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
        {!right && onPress ? <Ionicons name={chevron} size={15} color="#9CA3AF" style={{ marginRight: 14 }} /> : null}
      </Pressable>
      {right ? <View className="pr-3">{right}</View> : null}
    </View>
  );
}

/** A small outlined pill on the right of a row, for its one quick action. */
export function RowPill({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={6}
      className="rounded-full px-3 py-1.5 bg-white dark:bg-[#263043] active:opacity-60"
    >
      <Text className="text-xs font-semibold text-gray-600 dark:text-gray-300">{label}</Text>
    </Pressable>
  );
}

/** Filter chips, the same everywhere in Grow. */
export function GrowChips<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View className="flex-row flex-wrap mb-3" style={{ gap: 6 }} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <Pressable
            key={it.id}
            onPress={() => onChange(it.id)}
            accessibilityRole="tab"
            aria-selected={on}
            className={`rounded-full px-3.5 py-1.5 ${on ? "" : "bg-[#F4F5F7] dark:bg-[#1C2433]"}`}
            style={on ? { backgroundColor: BLUE } : undefined}
          >
            <Text className={`text-[13px] font-semibold ${on ? "text-white" : "text-gray-600 dark:text-gray-300"}`}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
