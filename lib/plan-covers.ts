/**
 * Illustrated cover art for each guided study, keyed by plan id. Most pictures are drawn in code
 * by scripts/study-covers/scenes.py and saved as JPGs, so they need no network or new package.
 *
 * To add one for a new study: add a scene to SCENES in scenes.py, render it (see that file's
 * notes), then add a line here. Original editorial artwork can also be bundled here. A study without a line falls back to its icon.
 */
// Each value is a bundled image (require returns its asset number).
const COVERS: Record<string, number> = {
  "meet-jesus-john": require("../assets/study-covers/meet-jesus-john.jpg"),
  "first-steps": require("../assets/study-covers/first-steps.jpg"),
  "psalms-of-comfort": require("../assets/study-covers/psalms-of-comfort.jpg"),
  "sermon-on-the-mount": require("../assets/study-covers/sermon-on-the-mount.jpg"),
  "romans-7-days": require("../assets/study-covers/romans-7-days.jpg"),
  "big-story": require("../assets/study-covers/big-story.jpg"),
  "mark-servant-king": require("../assets/study-covers/mark-servant-king.jpg"),
  "james-faith-works": require("../assets/study-covers/james-faith-works.jpg"),
  "genesis-beginnings": require("../assets/study-covers/genesis-beginnings.jpg"),
  "learning-to-pray": require("../assets/study-covers/learning-to-pray.jpg"),
  "peace-anxious-hearts": require("../assets/study-covers/peace-anxious-hearts.jpg"),
  "forgiven-forgiving": require("../assets/study-covers/forgiven-forgiving.jpg"),
  "who-god-says": require("../assets/study-covers/who-god-says.jpg"),
  "rooted-together": require("../assets/study-covers/rooted-together.jpg"),
  "big-questions": require("../assets/study-covers/big-questions.jpg"),
  "jesus-thread-2027": require("../assets/study-covers/jesus-thread-2027.jpg"),
};

/** What each cover shows, for screen readers. */
const COVER_LABELS: Record<string, string> = {
  "meet-jesus-john": "Sunrise over the Sea of Galilee, with a small fire on the shore",
  "first-steps": "Stepping stones across a stream at dawn",
  "psalms-of-comfort": "Still water in a green valley",
  "sermon-on-the-mount": "A hillside above the lake in morning light",
  "romans-7-days": "An old Roman road and aqueduct at sunset",
  "big-story": "A long road toward a lit city under the stars",
  "mark-servant-king": "A road winding up to the walls of Jerusalem",
  "james-faith-works": "A wheat field ready for harvest",
  "genesis-beginnings": "A rainbow over the land after the rain",
  "learning-to-pray": "An olive tree under the moon",
  "peace-anxious-hearts": "A small boat on a stormy sea",
  "forgiven-forgiving": "A house with a lit window at dusk",
  "who-god-says": "Stars over desert dunes",
  "rooted-together": "Two sculptural olive trees with intertwined roots on dark slate",
  "big-questions": "A traveler with a lamp where a path divides at dusk",
  "jesus-thread-2027": "A scarlet cord hanging from a window in an old city wall at dawn",
};

export function planCover(id: string): number | null {
  return COVERS[id] ?? null;
}

export function planCoverLabel(id: string): string {
  return COVER_LABELS[id] ?? "Study cover";
}
