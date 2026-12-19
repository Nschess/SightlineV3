# Sightline V3 performance verification

## Performance standard

Use the original local HOST route with `?review=1`. Record the exact build, renderer, buffer, settings, map, actors and workload. A preferred context is a request. Require an identified accelerated backend for hardware acceptance. Keep model quality, settings, resolution and caps fixed in comparisons.

Collect matched lobby, deployment and sustained combat intervals including spawning, aim, movement, weapon changes and menu return. For the 60 FPS target require p95 at or below 16.7 ms, p99 at or below 25 ms and no recurring gaps over 50 ms. Prefer 75 where supported. Evaluate 90 only where available. Preserve the existing 30 fallback. Reject stuck inputs, slow simulation and lost control even at a favorable median.

Distinguish callback rate, CPU submissions, displayed frames and GPU time. Submission is included in work. Outside time includes scheduling and other waits and cannot establish GPU cost. Skip unavailable or disjoint GPU samples. Simulations and software rendering cannot qualify a device. Require owner confirmation before reopening feature or artwork work.
