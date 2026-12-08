# Changelog

## 0.1.4 (2026-12-08)

- Classification jobs keep one label per picture: CVAT's tag mode adds a second tag when a different key
  is pressed (only the same key toggles), so a correction left two contradicting labels. The newest wins.

## 0.1.3 (2026-12-08)

- The whole frame stays visible above the timeline. CVAT sizes its canvas from the window height, so the
  docked panel used to cover the bottom of the frame (portrait videos lost about a third). The canvas
  now shrinks by the panel's height and the frame is refitted whenever the panel docks, resizes or collapses.
- More compact panel (24 px rows): more room for the frame.

## 0.1.2 (2026-12-07)

- Image tasks whose labels are all tags (frame classification) open directly in CVAT's Tag annotation
  workspace with "Automatically go to the next frame" on, so 1-9 tag a picture and move on.

## 0.1.1 (2026-12-07)

- The timeline only appears on video tasks; image-set tasks keep CVAT's normal view.

## 0.1.0 (2026-12-07)

First release, for CVAT v2.84.0.

- Timeline panel docked under the annotation workspace: one row per tag label, ruler in frames and
  seconds, playhead, zoom, resizable and collapsible.
- Drag a marker to scrub the video live and move the tag on release (Esc cancels).
- Scrub from the ruler or any row; double-click a row to add an event there.
- Keyboard: `1`–`9` set an event at the current frame, `←` / `→` step or nudge (`Shift`: 10),
  `Delete`, zoom keys.
- Event ticks on CVAT's player slider.
- Edits go through cvat-core: undo / redo, saving and export work as for any tag.
