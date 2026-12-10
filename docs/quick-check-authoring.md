# Writing Quick Checks

Quick Check helps readers notice what a chapter actually says. It is optional, not a reflection
prompt or a test of spiritual progress. Use the checked-in BSB text
(`data/bible/bsb/<book>.json`) as the chapter source.

- Write three questions about distinct things the reader might have noticed. Use the chapter’s
  main movement, a meaningful detail, or how two ideas relate. Choose what fits the chapter
  rather than repeating a fixed formula.
- Offer one answer supported by the text and two plausible alternatives that the passage rules
  out. Do not give the answer away by putting just one name among non-names, echoing a heading,
  or using an obviously unserious wrong answer. Don’t pad choices to match length.
- Explain in a short sentence how the answer follows from the passage. Link to the most useful
  verse to reread. For context spanning multiple verses, frame the note so the cited verse helps
  the reader find the point. Don’t test disputed interpretations or facts outside the chapter.
- Keep the layout and optional flow unchanged. Store text locally per book; don’t add an AI call
  in the app. Leave previously reviewed batches alone unless there is a clear issue to fix.

Save a complete book in `data/study/quick-check/<book>.json`, following the existing shape.
Regenerate the loader with `node scripts/quick-check-index.mjs`, then run `npm test`.
The tests check structure and verse numbers, not whether the verse supports the answer; review
the actual passage and the wrong choices separately.

**Before release:** `node scripts/quick-check-index.mjs --require-all` and `npm test` must both
pass. Do not merge a partial catalog: the reader omits Quick Check in uncovered chapters.
