# Card

A card groups one subject, such as an agent, a workflow or a step, with its text and its action.

**When to use it.** For a set of similar things people scan and compare. For a single passage of text, use the page itself.

## Markup

```html
<article class="wai-card">
  <span class="wai-badge wai-badge--accent">In pilot</span>
  <h3 class="wai-card__title">Ticket summary agent</h3>
  <p class="wai-card__text">Drafts a weekly summary of your support inbox in Outlook. A team lead reads it before it goes out.</p>
  <div class="wai-card__actions">
    <button class="wai-btn wai-btn--secondary" type="button">Review draft</button>
  </div>
</article>
```

Every part is optional except the title. The card spaces its children, so do not add margins. `wai-card__actions` stays at the bottom, so actions line up across a row of equal-height cards.

## Card as a link

Add `wai-card--link` and put a `wai-card__link` inside the title. The whole card becomes the target.

```html
<article class="wai-card wai-card--link">
  <h3 class="wai-card__title"><a class="wai-card__link" href="/start">How we'd start</a></h3>
  <p class="wai-card__text">Discovery call, agent scoping, pilot, production.</p>
</article>
```

On hover the edge and shadow get stronger and the title is underlined. On keyboard focus the ring goes around the whole card. A plain card has no hover state.

## You provide

- A title at the right heading level for the page. It is also the link's accessible name, so it must make sense alone.
- The grid around the cards.

## Do not

- Put buttons or other links inside a link card. The card covers them.
- Put a card inside a card. Use a StatTile or plain text.
- Add a colored edge, a gradient or a glow.
