# Event Timeline for CVAT

A plugin for [CVAT](https://github.com/cvat-ai/cvat) that puts every **frame tag** of a job on a
timeline. Each tag is a marker you drag to the right frame, and the video follows the drag, so
annotating time events looks like editing in a video editor rather than hunting for frames.

![Event Timeline docked under the CVAT canvas, a marker being dragged](docs/screenshot.png)

Built for frame-accurate event and action annotation: any video where you mark *when* things
happen.

> Not affiliated with or endorsed by CVAT.ai. "CVAT" is used to describe compatibility only.

## Features

- **Timeline panel** docked under the workspace, one row per tag label, with a ruler in frames and
  seconds, a playhead, and zoom (Ctrl + wheel). The canvas resizes around it, and you can resize or
  collapse it.
- **Drag to place.** Drag a marker and the frame updates live. On release the tag moves to that
  frame. Esc cancels the drag.
- **Scrub** by clicking or dragging on the ruler or any row. Double-click a row to add an event there.
- **Keyboard:** `1`–`9` set that label's event at the current frame. `←` / `→` step a frame, or nudge
  the selected event (`Shift` for 10 frames). `Delete` removes it. `+` / `−` / `0` zoom.
- **Overview on the player slider:** a colored tick for every event on CVAT's own frame slider.
- **Classification jobs open ready to work:** image tasks whose labels are all tags open in Tag
  annotation, with auto-advance on. Press `1`–`9` per picture; pressing another key replaces the label
  (one label per picture).
- **Native editing.** Changes go through CVAT's annotation API, so they are part of undo / redo,
  saved with the job, and exported in every format like any tag.

## How events are modelled

The timeline appears on **video** tasks (image-set tasks keep CVAT's normal view). An event is a CVAT **tag** on a frame. Create one label of type *Tag* per event in your project
(e.g. `start`, `event_a`, `end`). Pre-filled tags, imported or created through the API, show up as
markers ready to adjust. Labels of type *Any* also get a row.

## Install

The plugin is compiled into CVAT's UI with CVAT's own plugin mechanism (`CLIENT_PLUGINS`), so you run
a UI image that contains it, **matching your CVAT server version**.

### Prebuilt image

```
ghcr.io/hectorandac/cvat-ui-event-timeline:<cvat version>-<plugin version>
```

for example `ghcr.io/hectorandac/cvat-ui-event-timeline:v2.84.0-0.1.4`. `:<cvat version>` points to
the newest plugin release for that CVAT version.

**Docker Compose:** add an override file next to CVAT's `docker-compose.yml`:

```yaml
# docker-compose.event-timeline.yml
services:
  cvat_ui:
    image: ghcr.io/hectorandac/cvat-ui-event-timeline:v2.84.0-0.1.4
```

```
docker compose -f docker-compose.yml -f docker-compose.event-timeline.yml up -d
```

**Helm (CVAT chart):**

```yaml
cvat:
  frontend:
    image: ghcr.io/hectorandac/cvat-ui-event-timeline
    tag: v2.84.0-0.1.4
```

### Build it yourself

```
scripts/build-image.sh                     # CVAT version from ./CVAT_VERSION
CVAT_VERSION=v2.84.0 scripts/build-image.sh my-registry/cvat-ui:v2.84.0-timeline
```

The script clones CVAT at that tag, copies `plugin/` into `cvat-ui/plugins/`, and builds
`Dockerfile.ui` with `CLIENT_PLUGINS=plugins/event-timeline`.

## Compatibility

| Plugin | CVAT |
|---|---|
| 0.1.x | v2.84.0 |

The plugin uses CVAT's UI plugin API (the `annotationPage.player.slider` slot and cvat-core's job
annotations). Other 2.x versions will likely work; build against your version and test before you
roll it out.

## Development

```
plugin/
  src/ts/index.tsx            registration with CVAT's plugin API
  src/ts/timeline-mount.tsx   slider ticks + docking the panel into the annotation page
  src/ts/timeline-panel.tsx   the timeline (drag, scrub, zoom, keyboard)
  src/ts/tags.ts              reading / moving tags through cvat-core
  src/styles/event-timeline.scss
```

A quick loop: run CVAT locally with Docker Compose, build the image with `scripts/build-image.sh`,
and restart only `cvat_ui` with the override above. A synthetic clip with the frame number burned in
makes frame accuracy easy to check:

```
ffmpeg -f lavfi -i "testsrc2=size=640x360:rate=30:duration=13.33" \
  -vf "drawtext=text='frame %{frame_num}':fontsize=48:fontcolor=white:box=1:boxcolor=black@0.6:x=20:y=20" \
  -c:v libx264 -pix_fmt yuv420p frames.mp4
```

Issues and pull requests are welcome.

## License

[MIT](LICENSE). CVAT itself is MIT-licensed by CVAT.ai Corporation and Intel Corporation.
