# Changelog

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
