# Transparent Lab rollout

The Lab uses the 512-square approved gouache references from the catalog art
branch. No web catalog rendering or existing saved breeds change.

- In the first rollout, include `X-Bug-Explorer-Breed-Pipeline: transparent-gouache-v1`
  to test the new path without changing existing clients. After the smoke test,
  enable `LAB_TRANSPARENT_BREEDS=1` (or switch the code default to `1`).
  Keep the key server-side. `LAB_TRANSPARENT_BREEDS=0` is an explicit rollback
  switch; a failed transparent request never falls through to the legacy pipeline.
- The preview requests one GPT Image 2.6 Flare image from the two parents and
  the Atlas moth style anchor. It verifies real alpha and substantial artwork,
  then pads the whole cutout uniformly if needed to fit inside the Lab circle.
  Missing references or invalid art fail without an opaque fallback.
- Run `node --test scripts/test-breed-art.mjs` on Node 22.18+ for offline checks.
  Tests do not generate images or contact a paid provider.
- `GET /api/breed` reports the selected pipeline and whether it is configured
  without generating anything. Verify one real cross with `POST /api/breed` and
  check for actual alpha and the `X-Bug-Explorer-Breed-Pipeline` response header.
