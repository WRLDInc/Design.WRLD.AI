# Button

A button starts an action, and the same class styles a link that needs the weight of a button.

**When to use it.** For the main thing a person can do in a view, and the few actions around it. For a link inside a sentence, use a plain link.

## Markup

```html
<button class="wai-btn wai-btn--primary" type="button">Start a conversation</button>
<a class="wai-btn wai-btn--secondary" href="/pilot">Read the pilot plan</a>

<!-- A link that is off for now -->
<a class="wai-btn wai-btn--secondary" role="link" tabindex="0" aria-disabled="true">Read the pilot plan</a>
```

## Variants

Always pair `wai-btn` with one variant.

| Class | Use it for |
| --- | --- |
| `wai-btn--primary` | The one main action in a view |
| `wai-btn--secondary` | Other actions beside it |
| `wai-btn--ghost` | Quiet actions, such as "Skip" |

## States

- **Hover and press** change the fill, and a ghost label is underlined. The primary fill gets lighter, never darker, so its `near-black` label stays above 4.5:1.
- **Focus** shows a 2px `focus` ring with a 2px gap.
- **Disabled** looks the same for `disabled` and `aria-disabled="true"`. Use `aria-disabled` when people should still be able to reach the button and learn why it is off.
- **Long labels** wrap, and the button grows. It is never less than 44px tall.

## You provide

- A label that names the action: "Send update", not "OK".
- `type="button"`, unless the button submits a form.
- An `aria-label` if the button holds only an icon.
- With `aria-disabled`, code that ignores the click, and a visible reason. The attribute does not block anything by itself. On a link, also remove `href` and add `role="link"` and `tabindex="0"`, so the keyboard still reaches it.

## Do not

- Put two primary buttons in one view.
- Set the label in capitals, or in white on the primary fill.
- Use a link for an action, or a button to change page.
