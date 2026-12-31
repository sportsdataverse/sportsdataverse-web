# Mobile first render

Run from frontend against a production build on loopback. Set BASE to the
origin, REVISION to the build's full commit and VISUAL_CHECK_EXECUTABLE to a
Chromium executable if Chrome is unavailable.

    node scripts/mobile-render.mjs > lab.json

Rank public /data tools by cold transferred bytes in the current build.
For a shorter run, specify at least five slugs after the script name. This
limits ranking to that set. For comparisons, give both builds the same slug
list and pinned dataset edition. Record the revisions alongside the JSON.

The five largest results, catalog and availability each receive three new
contexts at 390 × 844. The first navigation is cold, the second reuses the
context. Resources served from cache may transfer zero bytes. A separate
catalog sample holds back the document carrying inline release metadata
for one second. Interception is off for the main measurements.

The output includes raw runs and separate medians. Script transfer is
classified by observed reuse across the measured routes. For text LCP the
supplier is the document. Long tasks include only durations above 50 ms.
An absent timing stays null. Unused font ranges have no overlap with rendered
body text. Offscreen or closed panels with rows are candidates for deferred
work. Neither observation proves a particular JS computation or unused
glyph byte count. Review images lacking explicit dimensions. Team marks
use a reserved square slot. This lab samples initial render, not real users.
