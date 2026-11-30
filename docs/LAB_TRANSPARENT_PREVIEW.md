# Transparent Lab preview

This branch builds on the unpublished gouache catalog artwork, which supplies
the 512-square transparent reference plates. It does not replace saved breeds
or change the route's request and response shape.

- The default route remains unchanged. Enable `LAB_TRANSPARENT_BREEDS=1` only in
  a review environment after approval. Keep the key server-side.
- The preview requests one GPT Image 2.6 Flare image from the two parents and
  the Atlas moth style anchor. It verifies real alpha and substantial artwork,
  then pads the whole cutout uniformly if needed to fit inside the Lab circle.
  Missing references or invalid art fail without an opaque fallback.
- Run `node --test scripts/test-breed-art.mjs` on Node 22.18+ for offline checks.
  Tests do not generate images or contact a paid provider.
- After artwork approval, verify one cross on the preview endpoint before any
  rollout. Use the same result to check Lab, save/reopen, and My Breeds on iOS.
