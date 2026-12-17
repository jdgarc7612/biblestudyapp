import Ionicons from "@expo/vector-icons/Ionicons";
import { Children, Fragment, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Switch, Text, View } from "react-native";

import { BLUE, CARD, KICKER, SEPARATOR } from "../grow/ui";

/** A grouped card of settings rows with a kicker above and an optional note below. */
export function SettingsGroup({ label, note, children }: { label?: string; note?: ReactNode; children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View className="mb-7">
      {label ? <Text className={`${KICKER} mb-2 px-1`}>{label}</Text> : null}
      <View className={`${CARD} overflow-hidden`}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <View className={`${SEPARATOR} ml-4`} />}
            {row}
          </Fragment>
        ))}
      </View>
      {note ? <Text className="text-[12.5px] leading-[18px] text-gray-500 dark:text-gray-400 mt-2 px-1">{note}</Text> : null}
    </View>
  );
}

/** A label on the left, a value on the right, and a chevron when it opens something. */
export function SettingRow({
  label,
  sub,
  value,
  onPress,
  tone = "default",
  busy,
  chevron = true,
  right,
}: {
  label: string;
  sub?: string | null;
  value?: ReactNode;
  onPress?: () => void;
  tone?: "default" | "link" | "danger";
  busy?: boolean;
  chevron?: boolean;
  right?: ReactNode;
}) {
  const labelClass =
    tone === "link"
      ? "text-brand-blue dark:text-blue-300"
      : tone === "danger"
        ? "text-red-600 dark:text-red-400"
        : "text-gray-900 dark:text-white";
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || busy}
      accessibilityRole={onPress ? "button" : undefined}
      className="flex-row items-center px-4 py-3 active:opacity-70"
      style={{ minHeight: 48 }}
    >
      <View className="flex-1 pr-3">
        <Text className={`text-[15px] ${tone === "default" ? "" : "font-semibold"} ${labelClass}`}>{label}</Text>
        {sub ? (
          <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5" numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {busy ? (
        <ActivityIndicator size="small" color={BLUE} />
      ) : (
        <>
          {typeof value === "string" ? (
            <Text className="text-[14px] text-gray-500 dark:text-gray-400 flex-shrink" numberOfLines={1} style={{ maxWidth: "55%" }}>
              {value}
            </Text>
          ) : (
            value
          )}
          {right}
          {onPress && chevron && tone === "default" ? (
            <Ionicons name="chevron-forward" size={15} color="#9CA3AF" style={{ marginLeft: 6 }} />
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export function ToggleRow({
  label,
  sub,
  value,
  onChange,
  busy,
}: {
  label: string;
  sub?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  busy?: boolean;
}) {
  return (
    <View className="flex-row items-center px-4 py-3" style={{ minHeight: 48 }}>
      <View className="flex-1 pr-3">
        <Text className="text-[15px] text-gray-900 dark:text-white">{label}</Text>
        {sub ? <Text className="text-[12.5px] text-gray-500 dark:text-gray-400 mt-0.5">{sub}</Text> : null}
      </View>
      {busy ? (
        <ActivityIndicator size="small" color={BLUE} />
      ) : (
        <Switch
          value={value}
          onValueChange={onChange}
          trackColor={{ true: BLUE, false: "#D1D5DB" }}
          {...({ activeThumbColor: "#FFFFFF" } as object)}
          thumbColor="#FFFFFF"
          accessibilityLabel={label}
        />
      )}
    </View>
  );
}

/** The top of a screen opened from Profile: back, then the title, as on Friends. */
export function ScreenTitle({ title, back, right }: { title: string; back: ReactNode; right?: ReactNode }) {
  return (
    <View className="flex-row items-center px-5 py-3 border-b border-gray-100 dark:border-gray-800">
      {back}
      <Text className="text-lg font-bold text-gray-900 dark:text-white flex-1 ml-1" numberOfLines={1}>
        {title}
      </Text>
      {right}
    </View>
  );
}
