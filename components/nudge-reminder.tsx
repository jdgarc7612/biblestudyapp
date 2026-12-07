import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { DEEP_EARTH, EARTH } from "./journal/journal-ui";
import {
  REMINDER_TIMES,
  canShiftMonth,
  clampClockDay,
  dateFromClock,
  dayIsPast,
  defaultReminderClock,
  monthGrid,
  monthTitle,
  reminderAt,
  reminderDays,
  shiftMonth,
  whenLabel,
  type ReminderClock,
  type ReminderTime,
} from "../lib/nudges";
import { useAppStore } from "../store/useAppStore";

const WEEK = ["S", "M", "T", "W", "T", "F", "S"];

function face(hour: number, minute: number) {
  const ap = hour < 12 ? "AM" : "PM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return { h, m: String(minute).padStart(2, "0"), ap };
}

/**
 * When to come back to a nudge: the quick Morning–Evening chips for the next week, or a specific
 * day and time. The reminder stays on this device and shows up on Home. Nothing is sent.
 */
export function NudgeReminder({ id, remindAt }: { id: string; remindAt?: number | null }) {
  const setStepReminder = useAppStore((s) => s.setStepReminder);
  const now = Date.now();
  const [day, setDay] = useState<number | null>(null);
  const [custom, setCustom] = useState(false);
  const [clock, setClock] = useState<ReminderClock>(() => defaultReminderClock(now));
  const at = dateFromClock(clock);
  const past = at <= now;
  const shown = face(clock.hour, clock.minute);
  const grid = monthGrid(clock.year, clock.month);

  const setClockTo = (next: ReminderClock) => setClock(clampClockDay(next));

  return (
    <View className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 px-4 py-3.5 mb-4">
      <View className="flex-row items-center mb-1">
        <Ionicons name="alarm-outline" size={15} color={DEEP_EARTH} />
        <Text className="text-[14px] font-semibold text-gray-800 dark:text-gray-100 ml-1.5 flex-1">Come back to this</Text>
        <Text className="text-xs text-gray-400 dark:text-gray-400">optional</Text>
      </View>
      {remindAt ? (
        <View className="flex-row items-center mt-1.5">
          <Text className="text-[14px] text-gray-700 dark:text-gray-200 flex-1">{whenLabel(remindAt, now)}</Text>
          <Pressable onPress={() => setStepReminder(id, null)} hitSlop={8} accessibilityLabel="Remove the reminder">
            <Ionicons name="close" size={16} color="#9CA3AF" />
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2" contentContainerStyle={{ gap: 6 }}>
            {reminderDays(now).map((d) => {
              const on = day === d.offset;
              return (
                <Pressable
                  key={d.offset}
                  onPress={() => setDay(on ? null : d.offset)}
                  accessibilityState={{ selected: on }}
                  className={`rounded-full px-3 py-1.5 active:opacity-70 ${on ? "" : "bg-white dark:bg-gray-900"}`}
                  style={on ? { backgroundColor: EARTH } : { borderWidth: 1, borderColor: `${EARTH}55` }}
                >
                  <Text className="text-[13px] font-semibold" style={{ color: on ? "#FFFFFF" : DEEP_EARTH }}>
                    {d.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {day !== null ? (
            <View className="flex-row flex-wrap mt-2" style={{ gap: 6 }}>
              {REMINDER_TIMES.map((t) => {
                const when = reminderAt(day, t.id as ReminderTime, now);
                const gone = when <= now;
                return (
                  <Pressable
                    key={t.id}
                    disabled={gone}
                    onPress={() => {
                      setStepReminder(id, when);
                      setDay(null);
                    }}
                    accessibilityState={{ disabled: gone }}
                    className={`rounded-full px-3 py-1.5 bg-white dark:bg-gray-900 active:opacity-70 ${gone ? "opacity-40" : ""}`}
                    style={{ borderWidth: 1, borderColor: `${EARTH}55` }}
                  >
                    <Text className="text-[13px] font-semibold" style={{ color: DEEP_EARTH }}>
                      {t.label} · {whenLabel(when, now).split(" at ")[1]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <Pressable
            onPress={() => setCustom((open) => !open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: custom }}
            className="self-start mt-3 active:opacity-60"
          >
            <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">
              {custom ? "Hide the calendar" : "Pick a day and time"}
            </Text>
          </Pressable>

          {custom ? (
            <View className="mt-3">
              <View className="flex-row items-center justify-between mb-1">
                <Pressable
                  onPress={() => {
                    const next = shiftMonth(clock.year, clock.month, -1);
                    setClockTo({ ...clock, ...next });
                  }}
                  disabled={!canShiftMonth(clock.year, clock.month, -1, now)}
                  hitSlop={8}
                  accessibilityLabel="Previous month"
                  className="w-8 h-8 items-center justify-center active:opacity-60"
                >
                  <Ionicons name="chevron-back" size={18} color={canShiftMonth(clock.year, clock.month, -1, now) ? DEEP_EARTH : "#D1D5DB"} />
                </Pressable>
                <Text className="text-[14px] font-semibold text-gray-800 dark:text-gray-100">{monthTitle(clock.year, clock.month)}</Text>
                <Pressable
                  onPress={() => {
                    const next = shiftMonth(clock.year, clock.month, 1);
                    setClockTo({ ...clock, ...next });
                  }}
                  disabled={!canShiftMonth(clock.year, clock.month, 1, now)}
                  hitSlop={8}
                  accessibilityLabel="Next month"
                  className="w-8 h-8 items-center justify-center active:opacity-60"
                >
                  <Ionicons name="chevron-forward" size={18} color={canShiftMonth(clock.year, clock.month, 1, now) ? DEEP_EARTH : "#D1D5DB"} />
                </Pressable>
              </View>
              <View className="flex-row">
                {WEEK.map((letter, i) => (
                  <Text key={`${letter}${i}`} className="text-[11px] text-center text-gray-400" style={{ width: `${100 / 7}%` }}>
                    {letter}
                  </Text>
                ))}
              </View>
              <View className="flex-row flex-wrap mt-1">
                {grid.map((cell, i) => {
                  if (!cell) return <View key={`e${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
                  const gone = dayIsPast(clock.year, clock.month, cell, now);
                  const on = cell === clock.day;
                  return (
                    <Pressable
                      key={cell}
                      disabled={gone}
                      onPress={() => setClockTo({ ...clock, day: cell })}
                      accessibilityRole="button"
                      accessibilityLabel={`${monthTitle(clock.year, clock.month).replace(/ \d+$/, "")} ${cell}`}
                      accessibilityState={{ selected: on, disabled: gone }}
                      className="items-center justify-center"
                      style={{ width: `${100 / 7}%`, aspectRatio: 1, opacity: gone ? 0.35 : 1 }}
                    >
                      <View
                        className="w-8 h-8 rounded-full items-center justify-center"
                        style={on ? { backgroundColor: EARTH } : undefined}
                      >
                        <Text className="text-[13px] font-semibold" style={{ color: on ? "#FFFFFF" : DEEP_EARTH }}>
                          {cell}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <View className="flex-row items-center justify-center mt-2" style={{ gap: 8 }}>
                <ClockStep
                  label="Hour"
                  value={String(shown.h)}
                  onEarlier={() => setClockTo({ ...clock, hour: (clock.hour + 23) % 24 })}
                  onLater={() => setClockTo({ ...clock, hour: (clock.hour + 1) % 24 })}
                />
                <Text className="text-[16px] font-semibold text-gray-500">:</Text>
                <ClockStep
                  label="Minute"
                  value={shown.m}
                  onEarlier={() => setClockTo({ ...clock, minute: (Math.round(clock.minute / 5) * 5 + 55) % 60 })}
                  onLater={() => setClockTo({ ...clock, minute: (Math.round(clock.minute / 5) * 5 + 5) % 60 })}
                />
                <Pressable
                  onPress={() => setClockTo({ ...clock, hour: clock.hour < 12 ? clock.hour + 12 : clock.hour - 12 })}
                  accessibilityRole="button"
                  accessibilityLabel={shown.ap === "AM" ? "Switch to PM" : "Switch to AM"}
                  className="rounded-full px-3 py-1.5 bg-white dark:bg-gray-900 active:opacity-70"
                  style={{ borderWidth: 1, borderColor: `${EARTH}55` }}
                >
                  <Text className="text-[13px] font-semibold" style={{ color: DEEP_EARTH }}>
                    {shown.ap}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                disabled={past}
                onPress={() => setStepReminder(id, at)}
                accessibilityState={{ disabled: past }}
                className={`mt-3 rounded-full py-2.5 items-center active:opacity-80 ${past ? "opacity-40" : ""}`}
                style={{ backgroundColor: EARTH }}
              >
                <Text className="text-[14px] font-semibold text-white">
                  {past ? "That time has already passed" : `Remind me ${whenLabel(at, now)}`}
                </Text>
              </Pressable>
            </View>
          ) : null}

          <Text className="text-xs leading-5 text-gray-500 dark:text-gray-400 mt-2">It&apos;ll come back on your Home screen then.</Text>
        </>
      )}
    </View>
  );
}

function ClockStep({
  label,
  value,
  onEarlier,
  onLater,
}: {
  label: string;
  value: string;
  onEarlier: () => void;
  onLater: () => void;
}) {
  return (
    <View className="items-center">
      <Pressable onPress={onLater} hitSlop={6} accessibilityLabel={`Later ${label.toLowerCase()}`} className="px-2 py-0.5 active:opacity-60">
        <Ionicons name="chevron-up" size={16} color={DEEP_EARTH} />
      </Pressable>
      <Text className="text-[16px] font-semibold text-gray-800 dark:text-gray-100" style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
      <Pressable onPress={onEarlier} hitSlop={6} accessibilityLabel={`Earlier ${label.toLowerCase()}`} className="px-2 py-0.5 active:opacity-60">
        <Ionicons name="chevron-down" size={16} color={DEEP_EARTH} />
      </Pressable>
    </View>
  );
}
