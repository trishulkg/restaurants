---
name: Restaurant platform
description: Each restaurant's own lit menu case
colors:
  brand: "var(--brand)"
  brand-on: "var(--brand-on)"
  brand-ink: "var(--brand-ink)"
  deep: "var(--brand-deep)"
  white: "#ffffff"
  danger: "#a8211b"
typography:
  display:
    fontFamily: "Young Serif, Georgia, serif"
    fontSize: "3rem"
    fontWeight: 400
    lineHeight: 1
  headline:
    fontFamily: "Young Serif, Georgia, serif"
    fontSize: "1.875rem"
    fontWeight: 400
  body:
    fontFamily: "Figtree Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
  label:
    fontFamily: "Figtree Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
rounded:
  sheet: "3px"
  control: "4px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.brand-on}"
    rounded: "{rounded.control}"
    height: "48px"
  input:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.control}"
    height: "48px"
---

# Design System: Restaurant platform

## Overview
**Creative North Star: "The lit menu case"**

Both apps look like the illuminated menu display outside a restaurant: a very dark frame in the restaurant's own colour, holding near-white sheets lit from above. The user chose this from three sketches.

**Key Characteristics:**
- One restaurant colour drives every surface
- Dark frame, light sheets, hairline rules
- A classic serif for names and headings only

## Colors
Everything derives from one colour per restaurant, set in `packages/ui/src/restaurant.tsx` and computed by `brandPalette`.

### Primary
- **Brand** (`--brand`): primary buttons and text selection.
- **Brand on** (`--brand-on`): text on the brand colour, at least 4.5:1.
- **Brand ink** (`--brand-ink`): text links and focus rings on sheets.

### Neutral
- **Deep** (`--brand-deep`): the frame. White text on it reaches at least 15:1.
- **Sheet, rule, field, ink, ink-soft**: mixed from the brand in `theme.css`.
- **Danger** (#a8211b): errors only.

**The Any Colour Rule.** Never place text on a brand tone by hand. Use the derived tokens, which are tested across 343 colours.

## Typography
**Display font:** Young Serif. **Body font:** Figtree. Both are self-hosted, so visitors' browsers never contact a font service.

- **Display** (3rem, 3.75rem from 640px): the restaurant's name in the guest app.
- **Headline** (1.875rem): page headings.
- **Body** (1rem) and **label** (600 weight): everything else, including buttons.

## Layout
- **Guest:** one column up to 42rem, name centred on the frame, one sheet filling the rest.
- **Staff:** 15rem rail on the left, sheet on the right; stacked below 768px.

## Elevation & Depth
No shadows. Depth comes from light sheets on a dark frame.

**The Light From Above Rule.** A sheet fades from white at its top edge to the sheet tone over 14rem.

**The Light Switch Rule.** When the restaurant is closed or paused, the guest menu's sheet is unlit (`sheet-unlit`).

## Shapes
Nearly square: sheets 3px, controls 4px. Hairline rules separate rows.

## Components
All in `packages/ui/src/components.tsx`.
- **Button:** primary (brand fill), quiet (underlined text), onDeep (outlined, for the frame). 48px high. Darkens on hover, 60% opacity while busy.
- **Field:** label above, hint and error below, 48px high, red border and message on error.
- **Button outline:** a white button with a field border, for secondary actions next to a primary one.
- **Choice:** a full-width row with a radio button or checkbox, detail on the right.
- **Dialog:** a sheet over the dimmed frame; from the bottom on phones, centred on wider screens.
- **Stepper:** minus, amount, plus.
- **ItemDialog:** options, note and amount for one dish, shared by guests and staff.
- **LanguageSwitch:** DE and EN on the frame, current one underlined.
- **Notice:** a single sheet for full-screen messages.

## Do's and Don'ts
### Do:
- **Do** let the restaurant's name lead the guest app.
- **Do** use Figtree for buttons, labels and data.
### Don't:
- **Don't** use rounded floating cards; use rows and rules on a sheet.
- **Don't** show the platform's own name to guests.
