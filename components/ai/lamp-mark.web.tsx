import { AI_PURPLE } from "../../constants/ai";
import { useColorScheme } from "../../hooks/use-color-scheme";

/**
 * Omeora's lamp, for Ask AI: the brand's ring in ink, with the flame in the AI purple. On the web
 * it's drawn as SVG; lamp-mark.tsx draws the same shape from views on the phone apps.
 */
export function LampMark({ size = 60 }: { size?: number }) {
  const ink = useColorScheme() === "dark" ? "#E5E7EB" : "#1F2937";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Omeora lamp">
      <ellipse cx="32" cy="32" rx="24.5" ry="27.5" fill="none" stroke={ink} strokeWidth="8.5" />
      <path d="M32 14c5.5 7.5 9.5 13.5 9.5 19.6a9.5 9.5 0 0 1-19 0C22.5 27.5 26.5 21.5 32 14z" fill={AI_PURPLE} />
      <path d="M32 27.5c2.6 3.2 4.3 5.7 4.3 8a4.3 4.3 0 0 1-8.6 0c0-2.3 1.7-4.8 4.3-8z" fill="#DDD3FE" />
    </svg>
  );
}
