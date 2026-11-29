# Bug Explorer — Art Style Brief v0.1 (pilot)

Source of truth for the redraw and for every future bug. Prompt scripts read the
template below; change the style here, not in code. Runbook: `docs/ART_REDRAW.md`.

**Status:** draft. Run the 6-bug pilot and judge it before anything is locked.

## The look (our own words)

- Flat, opaque, matte gouache shapes with crisp hand-cut edges.
- Subtle brush and dry-brush texture inside each shape, plus a few fine painted line details.
- No gradients, no photorealism, no 3D rendering, no drop shadow.
- Colors true to the real species, slightly warmed and softened like gouache pigment. Deep navy-black instead of pure black.
- A single specimen seen from directly above, centered and symmetrical, on plain white. The pipeline then cuts it out to a **transparent background** so it works in light and dark themes (the white original is kept too).
- The insect fills about 60–68% of the frame and stays fully inside the central circle.
- No text, labels, borders or frames.

## Accuracy rules (these beat decoration)

- Correct leg count (6, or 8 for spiders), wing count and shape, antenna type, and body proportions.
- Only the species' real markings and colors. No invented dots, eyespots, faces or ornaments.
- Natural insect faces only: no cartoon eyes or smiles.
- Each prompt carries a species anatomy paragraph from `art/anatomy.json`, written by studying the reference photos listed in `data/bug_photos.json`.

Don't name or reference any specific illustrator in prompts, and don't use another artist's images as input.

## Shared prompt template

```
Hand-painted flat gouache illustration of a single {Common name} ({Latin name}) as a natural-history specimen, seen from directly above{pose}, centered and symmetrical, on a clean plain white background.
Painting style: opaque matte gouache laid in flat shapes with crisp hand-cut edges, subtle visible brush and dry-brush texture inside each shape, a few fine hand-painted line details, no gradients, no photorealism, no 3D rendering, no drop shadow. Colors true to the real species, slightly warmed and softened the way gouache pigment looks, using deep navy-black instead of pure black.
Accuracy matters more than decoration. Anatomy: {species anatomy}. Paint only markings the real species has — no invented dots, eyes, faces or ornaments.
The {insect} fills about {60–68}% of the frame and sits fully inside the central circle with even white space around it. No text, no labels, no border, no frame.
```

Model: newest available `gpt-image-*-flare` via the OpenAI Images API (pick it in the pilot) · 1024×1024 · quality high · PNG on white; the cutout step makes the transparent version.

## Pilot anatomy notes

| Bug | Pose | Anatomy |
|---|---|---|
| Monarch butterfly (*Danaus plexippus*) | wings spread flat | Four wings; tawny-orange panels divided by thick black veins; broad black margins with two rows of small white dots; black forewing tips with a band of larger white and a few orange spots; rounded orange hindwings with black veins and a narrower black border with white dots; slender black body, thorax with small white dots; thin clubbed antennae; legs mostly hidden. |
| Atlas moth (*Attacus atlas*) | wings spread flat | Broad reddish-brown wings; one large triangular translucent window outlined in black on each wing; wavy white/pink/lilac band across all wings; hooked ochre forewing tips with a dark eye-like spot, like a snake's head in profile; scalloped ochre-and-dark hindwing border; furry body with pale bands; broad feathery antennae. |
| Seven-spot ladybird (*Coccinella septempunctata*) | — | Domed oval; scarlet elytra meeting at a straight seam; exactly 7 black spots (1 shared on the seam behind the pronotum, 3 per side); black pronotum with a creamy-white patch at each front corner; tiny white cheek marks; short clubbed antennae; exactly 6 short black legs. |
| European mantis (*Mantis religiosa*) | neat symmetrical pose | Leaf-green; triangular head with large rounded eyes and thread antennae; long narrow prothorax; raised spiny raptorial forelegs, each with a white-ringed black spot on the inner base; 4 thin walking legs angled back; wings folded flat over the abdomen; exactly 6 legs; no cartoon face. |
| Peacock spider, male (*Maratus volans*) | — | Dark brown cephalothorax with pale side bands; abdomen spread into a fan flap, turquoise/blue with symmetrical orange-red curving stripes and red rear bands, pale fringe; 4 forward-facing eyes, central pair much larger; exactly 8 legs, the third pair longer, raised, white-and-black tipped; pale pedipalps. |
| Helicopter damselfly (*Megaloprepus caerulatus*) | all four wings spread | Extremely long, thin, straight blue-black abdomen; short dark thorax; widely set round eyes; 4 long narrow equal wings, clear with fine dark veins, each with a broad blue-black band near the tip and a white patch at the very tip; 6 thin legs folded under the thorax. |

## Review checklist per bug

- [ ] Species recognisable to someone who knows it
- [ ] Leg, wing and antenna counts and shapes correct
- [ ] Markings match the reference photos, with nothing invented
- [ ] Style matches the set (flat gouache, texture, palette)
- [ ] Whole insect inside the circle; clean background (transparent after processing)
- [ ] Reads at small size (a 60-pt circle) and large (the detail page)
