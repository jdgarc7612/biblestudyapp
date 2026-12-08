import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { LIVE_IT_REMINDER_BODY, LIVE_IT_REMINDER_TITLE, isQuietMoment, nudgeTitle, notificationLine, snapQuarterHour, snoozeAt, stepQuarterMinute } from "../lib/nudge-reminders";
import { deviceTimeZone } from "../lib/reminder-facts";
import {
  REMINDER_TIMES,
  getSavedStep,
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
import { setNudgeReminder } from "../lib/nudge-lock-screen";
import { useAppStore } from "../store/useAppStore";
import { DEEP_EARTH, EARTH } from "./journal/journal-ui";

const WEEK = ["S", "M", "T", "W", "T", "F", "S"];

function face(hour: number, minute: number) {
  const ap = hour < 12 ? "AM" : "PM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return { h, m: String(minute).padStart(2, "0"), ap };
}

/**
 * When to come back to a nudge: the quick Morning–Evening chips for the next week, or a specific
 * day and time. It shows on Home. With reminders on, a notification goes out then too. The line
 * they see here is the one on the notification, and they can change it before it's saved.
 */
export function NudgeReminder({ id, remindAt }: { id: string; remindAt?: number | null }) {
  const step = useAppStore((s) => getSavedStep(s, id));
  const liveIt = step?.origin === "live_it";
  const now = Date.now();
  const [day, setDay] = useState<number | null>(null);
  const [custom, setCustom] = useState(false);
  const [clock, setClock] = useState<ReminderClock>(() => defaultReminderClock(now));
  const [picked, setPicked] = useState<number | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const rawAt = dateFromClock(clock);
  const at = snapQuarterHour(rawAt, now);
  const past = rawAt <= now;
  const chosen = custom ? (past ? null : at) : picked;
  const previewLine = line ?? notificationLine(step?.text ?? "", step?.notifyLine);
  const zone = deviceTimeZone();
  const shown = face(clock.hour, clock.minute);
  const grid = monthGrid(clock.year, clock.month);

  const setClockTo = (next: ReminderClock) => setClock(clampClockDay(next));
  const stepMinute = (direction: 1 | -1) => {
    const stepped = stepQuarterMinute(clock.minute, direction);
    setClockTo({ ...clock, hour: (clock.hour + stepped.hourDelta + 24) % 24, minute: stepped.minute });
  };
  const saveChosen = () => {
    if (chosen == null) return;
    const when = chosen;
    const words = liveIt ? undefined : previewLine;
    void setNudgeReminder(id, when, words).then(() => {
      setPicked(null);
      setLine(null);
      setDay(null);
      setCustom(false);
    });
  };

  return (
    <View className="rounded-2xl bg-gray-50 dark:bg-gray-800/60 px-4 py-3.5 mb-4">
      <View className="flex-row items-center mb-1">
        <Ionicons name="alarm-outline" size={15} color={DEEP_EARTH} />
        <Text className="text-[14px] font-semibold text-gray-800 dark:text-gray-100 ml-1.5 flex-1">Come back to this</Text>
        <Text className="text-xs text-gray-400 dark:text-gray-400">optional</Text>
      </View>
      {remindAt ? (
        <View className="mt-1.5">
          <View className="flex-row items-center">
            <Text className="text-[14px] text-gray-700 dark:text-gray-200 flex-1">{whenLabel(remindAt, now)}</Text>
            <Pressable onPress={() => void setNudgeReminder(id, null)} hitSlop={8} accessibilityLabel="Remove the reminder">
              <Ionicons name="close" size={16} color="#9CA3AF" />
            </Pressable>
          </View>
          <Pressable
            onPress={() => void setNudgeReminder(id, snoozeAt(now, zone))}
            hitSlop={6}
            className="self-start mt-2 active:opacity-60"
            accessibilityRole="button"
          >
            <Text className="text-[13px] font-semibold text-brand-blue dark:text-blue-300">Remind me later</Text>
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
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  className={`min-h-[44px] justify-center rounded-full px-3 py-1.5 active:opacity-70 ${on ? "" : "bg-white dark:bg-gray-900"}`}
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
                const on = !custom && picked === when;
                return (
                  <Pressable
                    key={t.id}
                    disabled={gone}
                    onPress={() => {
                      setCustom(false);
                      setPicked(when);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: gone, selected: on }}
                    className={`min-h-[44px] justify-center rounded-full px-3 py-1.5 active:opacity-70 ${gone ? "opacity-40" : ""} ${on ? "" : "bg-white dark:bg-gray-900"}`}
                    style={on ? { backgroundColor: EARTH } : { borderWidth: 1, borderColor: `${EARTH}55` }}
                  >
                    <Text className="text-[13px] font-semibold" style={{ color: on ? "#FFFFFF" : DEEP_EARTH }}>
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
                <ClockStep label="Minute" value={shown.m} onEarlier={() => stepMinute(-1)} onLater={() => stepMinute(1)} />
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

              {past ? (
                <View className="mt-3 rounded-full py-2.5 items-center opacity-40" style={{ backgroundColor: EARTH }}>
                  <Text className="text-[14px] font-semibold text-white">That time has already passed</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {chosen != null ? (
            <View className="mt-3 rounded-2xl bg-white dark:bg-gray-900 px-3.5 py-3" style={{ borderWidth: 1, borderColor: `${EARTH}55` }}>
              <Text className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Notification</Text>
              <Text className="text-[14px] font-semibold text-gray-900 dark:text-white mt-1">{liveIt ? LIVE_IT_REMINDER_TITLE : nudgeTitle(step?.createdAt, chosen)}</Text>
              {liveIt ? (
                <Text className="text-[14px] leading-5 text-gray-700 dark:text-gray-200 mt-0.5">{LIVE_IT_REMINDER_BODY}</Text>
              ) : <TextInput
                value={previewLine}
                onChangeText={(value) => setLine(value.slice(0, 120))}
                placeholder="The line on the notification"
                placeholderTextColor="#9CA3AF"
                multiline
                maxLength={120}
                accessibilityLabel="Notification line"
                className="text-[14px] leading-5 text-gray-700 dark:text-gray-200 mt-0.5"
              />}
              <Text className="text-xs leading-4 text-gray-600 dark:text-gray-300 mt-1">
                {liveIt
                  ? isQuietMoment(chosen, zone)
                    ? "Notifications wait until 7 AM. Your step and passage stay off the lock screen."
                    : "Your step and passage stay off the lock screen."
                  : isQuietMoment(chosen, zone)
                    ? "After 9 PM the notification waits until 7 AM. It can show on your lock screen."
                    : "This can show on your lock screen. You can change the line."}
              </Text>
              <Pressable
                onPress={saveChosen}
                accessibilityRole="button"
                className="mt-3 rounded-full py-2.5 items-center active:opacity-80"
                style={{ backgroundColor: EARTH }}
              >
                <Text className="text-[14px] font-semibold text-white">Remind me {whenLabel(chosen, now)}</Text>
              </Pressable>
            </View>
          ) : null}

          <Text className="text-xs leading-5 text-gray-500 dark:text-gray-400 mt-2">
            It&apos;ll come back on your Home screen then. With reminders on, a notification comes too.
          </Text>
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
