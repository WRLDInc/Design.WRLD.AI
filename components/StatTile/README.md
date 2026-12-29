# StatTile

A stat tile shows one figure from a client's own workflow, with what it counts and how it changed.

**When to use it.** For a few counts people check often. For a trend over time, use a chart.

## Markup

```html
<div class="wai-stat">
  <p class="wai-stat__label">Tickets summarized this week</p>
  <p class="wai-stat__value">42</p>
  <p class="wai-stat__delta wai-stat__delta--up">
    <svg class="wai-stat__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>
    Up 6 from last week
  </p>
  <p class="wai-stat__note">Sample data</p>
</div>
```

## Change line

The words and the arrow give the direction. Color only adds whether it is good news. The icons are Lucide `arrow-up`, `arrow-down` and `minus`; copy their paths from `preview.html`.

| Class | Use it for | Color |
| --- | --- | --- |
| `wai-stat__delta wai-stat__delta--up` | A rise that is good news | `success-ink` |
| `wai-stat__delta wai-stat__delta--down` | A fall | `ink` |
| `wai-stat__delta` alone | No change, or a rise that is not good news | `ink-muted` |

The change line and the note are optional. Long labels wrap, and figures line up along the bottom of a row. The tile has no hover or focus state.

## You provide

- A label that says what is counted and over what time.
- The direction in words: "Up 6 from last week". The icon is hidden from screen readers.
- A `wai-stat__note` that says where the figure comes from. In a demo, a mock or a sales page it must read "Sample data".

## Do not

- Show a productivity percentage, or any result without a source that can be cited.
- Write a bare "+6". Say what it is compared with.
- Use a tile for text or a status. Use a Card or a Badge.
