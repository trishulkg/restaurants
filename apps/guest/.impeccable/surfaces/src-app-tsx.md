---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

# Guest app and restaurant app, phase 1

Mode: Operate. Scope: guest home and phone login; staff login and overview.
Audience: guests on phones, at a table or ordering pickup; staff on laptops.
Job: recognise the restaurant and log in. Menu, orders and payments do not exist yet and must not be implied.
Constraints: German and English; any brand colour must stay legible; fonts self-hosted.

## Direction contract

- **THESIS:** The app is the restaurant's own lit menu case. It refuses the rounded-card food-delivery look.
- **OWN-WORLD:** A frame in a very dark shade of the restaurant's colour holding near-white sheets lit from above. Young Serif for names and headings, Figtree for everything else. Small radii, hairline rules, buttons in the brand colour.
- **STORY:** The guest sees whose restaurant this is and can log in. Staff see which restaurant they are in, as whom, and its settings.
- **FIRST VIEWPORT:** Guest: name centred large on the dark frame, address below, language switch top right, one lit sheet filling the rest with the action in it. Staff: dark rail left with name, navigation and account; sheet right.
- **FORM:** Menu display case, position 1 of the grounded list, chosen by the user from three sketches. seed:45065a7e9d5b3b22
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signature move: the light falling on the sheet from the top of the frame. Later it carries state: lit when the restaurant is open, dimmed when closed.
