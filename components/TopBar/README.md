# TopBar

The top bar holds the WRLD.AI logo, the main links and one action at the top of a page.

**When to use it.** Once per page, as the site header.

## Markup

```html
<header class="wai-topbar">
  <a class="wai-topbar__home" href="/" aria-label="WRLD.AI home">
    <img class="wai-topbar__logo wai-topbar__logo--on-dark" src="assets/logos/svg/lockup-horizontal-color.svg" width="149" height="36" alt="">
    <img class="wai-topbar__logo wai-topbar__logo--on-light" src="assets/logos/svg/lockup-horizontal-black.svg" width="141" height="36" alt="">
  </a>
  <div class="wai-topbar__menu">
    <nav class="wai-topbar__nav" aria-label="Main">
      <a class="wai-topbar__link" href="/services" aria-current="page">Services</a>
      <a class="wai-topbar__link" href="/agents">Agents</a>
    </nav>
    <a class="wai-btn wai-btn--secondary" href="/contact">Start a conversation</a>
  </div>
</header>
```

## Themes

Include both logo files, with their `width` and `height` so the bar does not jump while they load. CSS shows the color lockup on dark and the black one on light, with no JavaScript. The nearest `data-theme` decides, whether it is on `<html>`, on a section or on the bar itself.

## Width and states

- When space runs out, the links and the action drop below the logo, and long rows wrap. There is no menu button, so keep to two to four short links.
- `aria-current="page"` turns a link `ink` and underlines it.
- Hover adds a `surface-2` fill. Focus shows the 2px ring. Every link is 44px tall.

## You provide

- `aria-label` on the home link. The images have an empty `alt` because that label names the link.
- `aria-label` on the `nav`, and `aria-current="page"` on the link for this page.
- A skip link before the bar, if the page is long.

## Do not

- Use the color lockup on light, or swap in the Radial Burst.
- Make the logo smaller than 120px wide.
- Put a primary button in the bar when the page has its own.
