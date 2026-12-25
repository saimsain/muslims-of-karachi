---
name: Muslims of Karachi
description: A calm bilingual mosque directory in the colours of Sindhi kashi tilework
colors:
  cobalt: "#1c3f94"
  cobalt-deep: "#142c69"
  turquoise: "#0b747b"
  turquoise-deep: "#0a5d62"
  turquoise-pale: "#daf0f0"
  ochre: "#f0b429"
  ochre-pale: "#fdf3d7"
  brick: "#a8321f"
  brick-pale: "#fbe9e5"
  glaze: "#f3f7f9"
  paper: "#ffffff"
  ink: "#13203a"
  soft: "#51607a"
  line: "#d5dfe6"
  edge: "#74869a"
  mist: "#d3def6"
typography:
  title:
    fontFamily: "Anek Latin, Noto Nastaliq Urdu, system-ui, sans-serif"
    fontWeight: 650
    lineHeight: 1.15
  body:
    fontFamily: "Anek Latin, Noto Nastaliq Urdu, system-ui, sans-serif"
    fontSize: "1rem"
    lineHeight: 1.5
  body-urdu:
    fontFamily: "Anek Latin, Noto Nastaliq Urdu, serif"
    fontSize: "1rem"
    lineHeight: 2.15
rounded:
  control: "8px"
  card: "10px"
components:
  button-main:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: ".4rem 1.05rem"
    height: "44px"
  button-main-hover:
    backgroundColor: "{colors.cobalt-deep}"
  button-plain:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: ".4rem 1.05rem"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.brick}"
    rounded: "{rounded.control}"
  field:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: ".5rem .8rem"
    height: "46px"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.card}"
---

# Design System: Muslims of Karachi

## Overview

**Creative North Star: "The Tiled Clock Wall"**

Every mosque in Karachi has a wall of small clocks showing when jamaat stands. That wall is the heart of this site: six clock faces on a cobalt panel, readable at arm's length, on a page that is otherwise quiet. The colours come from Sindhi kashi tilework: cobalt and turquoise on a white glaze, with a touch of ochre.

Everything around the clocks is plain on purpose. Most visitors are on a phone, in a hurry, and want one answer. (North Star name and mood were written from the code, not chosen by the owner.)

**Key Characteristics:**
- One strong cobalt panel per mosque page, and pale surfaces everywhere else
- Real clock faces, never progress rings or countdown gimmicks
- English and Urdu with equal care, including line spacing and direction
- Flat surfaces separated by thin lines, not shadows

## Colors

Tile colours on a pale glaze.

### Primary
- **Cobalt** (#1c3f94): main buttons, links, the clock panel, the poster and the WhatsApp picture. **Cobalt Deep** (#142c69) is its hover and the focus ring.

### Secondary
- **Turquoise** (#0b747b): the next jamaat and confirmed facts. **Turquoise Deep** (#0a5d62) is for text on the pale one. **Turquoise Pale** (#daf0f0): panels that ask for help or offer something.

### Tertiary
- **Ochre** (#f0b429): marks the next prayer's clock and the outer focus ring. Never text on a light surface. **Ochre Pale** (#fdf3d7): notices such as "not yet checked" and "these times are old".
- **Brick** (#a8321f) on **Brick Pale** (#fbe9e5): errors and removing things. Nothing else.

### Neutral
- **Glaze** (#f3f7f9): the page. **Paper** (#ffffff): cards and controls. **Ink** (#13203a): text. **Soft** (#51607a): secondary text. **Line** (#d5dfe6): dividers and card edges. **Edge** (#74869a): the outline of anything that can be pressed or filled in, dark enough to see in sunlight. **Mist** (#d3def6): quieter text on cobalt.

**The Ochre Means Next Rule.** Ochre points at the coming prayer or a notice. It is never decoration.

## Typography

**Fonts:** Anek Latin for Latin letters and all numbers, Noto Nastaliq Urdu for Urdu.

### Hierarchy
- **Title** (650, line-height 1.15, balanced): page and section headings. In Urdu 600 at line-height 1.9.
- **Body** (400, 1rem, 1.5): running text, at most about 70 characters wide. In Urdu line-height 2.15.
- **Fallback**: Arial cut to the shape of Anek Latin, limited to Latin letters so it never takes over Urdu.
- **Numbers**: times and distances use Anek Latin with equal-width digits.

**The Nastaliq Needs Air Rule.** Nastaliq hangs far below its line. Text-size classes set an English line height, so the Urdu ones in `globals.css` sit outside the layers to win over them. Never put Urdu in a box with an English line height, and never clip it.

## Layout

One column up to 68rem with 1rem side padding. On a phone the finder shows the list or the map. On a wide screen the list sits beside the map. Forms and reading pages use a narrow column. Everything uses logical (start and end) sides so Urdu mirrors by itself.

## Elevation & Depth

Flat. Surfaces are told apart by colour and a 1px line. Shadows are only for things that float over the map or the page, such as the menu and the map card.

## Shapes

Gently rounded: controls 8px, cards 10px. Circles belong to clocks.

## Components

### Buttons
Calm and solid, at least 44px tall. **Main** is cobalt with white text, one per group. **Plain** is white with an Edge outline that turns cobalt on hover. **Danger** is brick text on white. Disabled buttons fade.

### Inputs
White, 46px tall, with the Edge colour as outline and Soft placeholder text. Focus gives a cobalt ring with an ochre ring outside it. The label is always visible above.

### Cards
White with a 1px line and 10px corners. Never a card inside a card.

### Clock panel (signature)
Six clocks on cobalt. The next prayer's clock has an ochre ring. A time nobody has added is an empty dashed face with words under it, never a guess.

### Notices
Ochre Pale for "be careful", Turquoise Pale for "you can help", Brick Pale for errors. Always words, never colour alone.

### Finder
The search box has a row to itself, because Nastaliq and long area names need the width. "Near me" and "Catch a jamaat" share the row under it; the one in use is cobalt. "Leave now" sits on Ochre Pale, and the other answers are plain words.

### Maps
Say "Loading the map" until there is one. Whatever can be dragged can also be tapped and moved with the arrow keys.

### Moving on
When a form or button is replaced by its answer, the focus goes to the answer.

### Poster and picture
Both use the cobalt header, both languages and large type. Sizes are shares of the width so the screen shows exactly what prints.

## Do's and Don'ts

### Do:
- **Do** use the colour tokens in `src/app/globals.css`, never a new hex value.
- **Do** write every text in both languages in `src/i18n`.
- **Do** keep touch targets 44px tall where a finger will use them.
- **Do** say how old a time is next to it.

### Don't:
- **Don't** show a calculated prayer time as if it were a jamaat time.
- **Don't** use ochre for text on a light surface.
- **Don't** use photos, domes, crescents or lanterns as decoration.
- **Don't** put a label above a heading, a gradient on text or a coloured bar down one side of a box.
