# Badge

A badge is a short label that shows the state or type of the thing beside it.

**When to use it.** For a stage or a category: "In pilot", "Scoping". For a label above a heading, use Eyebrow.

## Markup

```html
<span class="wai-badge wai-badge--success">In production</span>
```

## Variants

| Class | Use it for |
| --- | --- |
| `wai-badge` alone | Neutral states and categories |
| `wai-badge wai-badge--accent` | Work in progress, or the one to look at |
| `wai-badge wai-badge--success` | Live, done or approved |

A badge has no hover or focus state. A long label wraps inside the pill, but aim for one to three words.

## You provide

- The words. The color only repeats what they say, so "In production" works and a green badge reading "Agent" does not.
- Enough context for someone who cannot see the layout. Keep the badge next to the name it describes.

## Do not

- Make a badge clickable. Use a Button.
- Type the label in capitals.
- Use a badge as decoration, or put several on one item.
