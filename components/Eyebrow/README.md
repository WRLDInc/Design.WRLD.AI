# Eyebrow

An eyebrow is the short technical label that sits above a heading and says what kind of section it is.

**When to use it.** When the heading alone does not tell people where they are: a step, a topic or a document type. Leave it out when it would only repeat the heading.

## Markup

```html
<p class="wai-eyebrow">Agent scoping</p>
<h2>Who checks the work</h2>
```

`wai-eyebrow` sets mono type in capitals, in `ink-muted`, with a small space below. There are no variants and no states. A long label wraps. It matches the `.eyebrow` class in `colors_and_type.css` and also works without that file.

## You provide

- One to four words, typed in sentence case. The stylesheet sets the capitals.
- A real heading after it. The eyebrow is a paragraph, so it adds nothing to the page outline.

## Do not

- Use a heading tag for the eyebrow.
- Put one above every heading on a page.
- Use it for a status. That is a Badge.
