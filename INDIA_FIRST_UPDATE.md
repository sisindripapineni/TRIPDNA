# TripDNA — India-first planner update

This is a targeted patch of the supplied source, not a complete API integration or deployment.

## Apply
Back up your existing project. Extract the patch ZIP into a temporary folder, then copy its `frontend` and `backend` folders into the existing TripDNA root and accept replacement of the matching source files. Do not delete your existing environment, database or dependencies. Restart both servers using your existing startup procedure.

## Changes
- Homepage requests India-first ordering when the selected region is India.
- Travel DNA recommendation scope: India first, India only, worldwide, or outside India. Within each group, the existing preference ranking remains in effect. India-first is also the API default.
- Recommendation GET parsing fixed and random fallback similarity removed.
- Both planning pages have an editorial photographic hero using the existing media component. Itinerary defaults to Munnar, has selectable days, and uses a chronological vertical timeline. Save/print/PDF functionality retained; all days are shown for export/print. Editing inputs clears stale results and the user explicitly regenerates.

## Validation and limits
Python compilation, JSX parsing and a small in-process recommendation ordering test passed. The full Flask API and browser rendering/build were not run in this environment; test in Antigravity. Existing photo links, external provider access, real-time data, itinerary factual accuracy, and existing security configuration are not verified or comprehensively upgraded by this patch. No API keys are included. Existing schedule times and activity content are suggestions, not validated travel routes or availability.
