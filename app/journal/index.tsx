import { Redirect, useLocalSearchParams } from "expo-router";

import { growHref } from "../../constants/nav";

/**
 * The Journal moved into the Grow tab, beside Pray. Old links land in the right section:
 * prayers in Pray, everything else in Journal.
 */
export default function JournalRedirect() {
  const { show } = useLocalSearchParams<{ show?: string }>();
  if (show === "prayers") return <Redirect href={growHref("pray")} />;
  return <Redirect href={growHref("journal", show === "entries" || show === "studies" ? show : undefined)} />;
}
