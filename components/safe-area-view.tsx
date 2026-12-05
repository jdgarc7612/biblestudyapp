import { forwardRef, type ComponentRef } from "react";
import { SafeAreaView as BaseSafeAreaView, type Edge, type NativeSafeAreaViewProps } from "react-native-safe-area-context";

const ALL: Edge[] = ["top", "right", "bottom", "left"];

/**
 * SafeAreaView that pads only the edges it's given, on the web too. The library's web version
 * pads every edge left out of an `edges` list as well, so on a phone that reports a home
 * indicator (the iPhone Duo since it draws edge to edge) each tab screen got a gap above the tab bar.
 * Passing the edges as a record, with the others "off", behaves the same everywhere.
 */
export const SafeAreaView = forwardRef<ComponentRef<typeof BaseSafeAreaView>, NativeSafeAreaViewProps>(function SafeAreaView(
  { edges, ...rest },
  ref
) {
  const record = Array.isArray(edges)
    ? Object.fromEntries(ALL.map((e) => [e, edges.includes(e) ? "additive" : "off"]))
    : edges;
  return <BaseSafeAreaView ref={ref} edges={record as NativeSafeAreaViewProps["edges"]} {...rest} />;
});
