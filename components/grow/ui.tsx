import { Children, Fragment, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";

/**
 * The parts every Grow section is built from, so Studies, Pray, Memory and Journal read as one
 * app and differ only in what they hold:
 * - UpNextCard: one card on top with the next thing to do, and one blue button.
 * - GrowList: a small label with at most one text action, then grouped rows.
 * - GrowRow: a round icon (or a cover), a title, one line, and a chevron or a pill.
 */

export const BLUE = "#4A6FA5";
export const EARTH = "#C19A6B";

export const CARD = "rounded-3xl bg-gray-50 dark:bg-gray-800/80 border border-gray-100 dark:border-gray-700/50";

export function UpNextCard({
  context,
  title,
  line,
  progress,
  action,
  onAction,
  link,
  onLink,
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
}) {
  return (
    <View className={`${CARD} px-4 pt-4 pb-4 mb-6`}>
      <View className="flex-row items-baseline justify-between mb-2">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-brand-earth">Up next</Text>
        {context ? (
          <Text className="text-xs font-semibold text-gray-400 dark:text-gray-500 ml-3 flex-shrink" numberOfLines={1}>
            {context}
          </Text>
        ) : null}
      </View>
      <Text style={{ fontFamily: serifFont }} className="text-[22px] leading-7 text-gray-900 dark:text-white">
        {title}
      </Text>
      {line ? <Text className="text-[14px] leading-5 text-gray-500 dark:text-gray-400 mt-1">{line}</Text> : null}
      {progress != null ? (
        <View className="h-1 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden mt-3">
          <View className="h-full rounded-full" style={{ width: `${Math.max(4, Math.min(100, progress * 100))}%`, backgroundColor: EARTH }} />
        </View>
      ) : null}
      <View className="flex-row items-center mt-4" style={{ gap: 16 }}>
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          className="flex-1 items-center justify-center rounded-2xl py-3 active:opacity-80"
          style={{ backgroundColor: BLUE }}
        >
          <Text className="text-[15px] font-semibold text-white">{action}</Text>
        </Pressable>
        {link && onLink ? <TextAction label={link} onPress={onLink} /> : null}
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
    <View className="mb-6">
      {label ? (
        <View className="flex-row items-baseline justify-between mb-2 px-0.5">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-brand-earth flex-shrink" numberOfLines={1}>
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
              {i > 0 && <View className="h-px bg-gray-100 dark:bg-gray-700/60 ml-4" />}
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
  art,
  title,
  sub,
  serif,
  right,
  onPress,
  accessibilityLabel,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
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
}) {
  return (
    <View className="flex-row items-center">
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={accessibilityLabel ?? `${title}${sub ? `. ${sub}` : ""}`}
        className="flex-1 flex-row items-center pl-4 py-3 active:opacity-70"
      >
        {art ?? (
          <View className="w-9 h-9 rounded-full bg-brand-blue/10 dark:bg-brand-blue/25 items-center justify-center mr-3">
            <Ionicons name={icon ?? "ellipse-outline"} size={17} color={BLUE} />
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
        {!right && onPress ? <Ionicons name="chevron-forward" size={15} color="#9CA3AF" style={{ marginRight: 14 }} /> : null}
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
      className="rounded-full px-3 py-1.5 border border-gray-200 dark:border-gray-600 active:opacity-60"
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
            accessibilityState={{ selected: on }}
            className={`rounded-full px-3.5 py-1.5 ${on ? "" : "border border-gray-200 dark:border-gray-700"}`}
            style={on ? { backgroundColor: BLUE } : undefined}
          >
            <Text className={`text-[13px] font-semibold ${on ? "text-white" : "text-gray-600 dark:text-gray-300"}`}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
