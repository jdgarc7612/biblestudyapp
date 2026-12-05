import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { homeScreenTipKind } from "../../lib/push";
import type { WhatsNewItem } from "../../lib/whats-new";

const BLUE = "#4A6FA5";
const PURPLE = "#8B5CF6";

const APPLE_STEPS = ["Tap the Share button in Safari.", "Choose Add to Home Screen, then Add."];
const OTHER_STEPS = ["Open your browser's menu.", "Choose Add to Home screen or Install app."];

/** The rows of one release, shared by the popup and Profile > What's new. */
export function WhatsNewList({ items, onTry }: { items: WhatsNewItem[]; onTry?: (item: WhatsNewItem) => void }) {
  return (
    <View style={{ gap: 16 }}>
      {items.map((item) => (
        <WhatsNewRow key={item.id} item={item} onTry={onTry} />
      ))}
    </View>
  );
}

function WhatsNewRow({ item, onTry }: { item: WhatsNewItem; onTry?: (item: WhatsNewItem) => void }) {
  const [open, setOpen] = useState(false);
  const color = item.ai ? PURPLE : BLUE;
  const steps = homeScreenTipKind() === "apple" ? APPLE_STEPS : OTHER_STEPS;
  const action = item.homeScreenTip ? (open ? "Hide" : "Show me") : item.href && onTry ? "Try it" : null;

  return (
    <View>
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: `${color}1F` }}>
          <Ionicons name={item.icon} size={17} color={color} />
        </View>
        <View className="flex-1">
          <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{item.title}</Text>
          <Text className="text-[13px] leading-5 text-gray-500 dark:text-gray-400">{item.line}</Text>
        </View>
        {action ? (
          <Pressable
            onPress={() => (item.homeScreenTip ? setOpen((o) => !o) : onTry?.(item))}
            accessibilityRole="button"
            accessibilityLabel={`${action}: ${item.title}`}
            className="rounded-full px-3 py-1.5 active:opacity-70"
            style={{ backgroundColor: `${color}1A` }}
          >
            <Text className="text-[13px] font-semibold" style={{ color }}>
              {action}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {item.homeScreenTip && open ? (
        <View className="mt-2 rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-3" style={{ marginLeft: 48, gap: 6 }}>
          {steps.map((s, i) => (
            <Text key={s} className="text-[13px] leading-5 text-gray-700 dark:text-gray-300">
              {i + 1}. {s}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
