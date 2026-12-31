# Scatter and spatial mark inventory

| View | Data marks | Checks |
| --- | --- | --- |
| Platform scatter, including canvas export | `lib/platform/viz/scatterDraw.ts` draws 8 px squares for data and missing portraits in both screen and export. | Check normal, dense and highlighted paints. The optional portrait atlas retains its circular clip. The legacy `marks=dot` URL selects squares. |
| Platform shots, distance curves | `components/platform/viz/DistanceCurves.tsx` draws solid player squares and larger open baseline squares. | Verify coincident rates, empty bins, unavailable references and keyboard focus. |
| Platform shots, map | `components/platform/viz/ShotMap.tsx` uses square bins from `lib/platform/viz/shotBins.ts`. | Zone and distance outlines represent physical geometry. |
| Historical report court | `components/site/HistoricalReport.tsx` uses square cells. | Court circles represent the court. |
| Workspace Chart studio and dashboard | `lib/chartStudio.ts` uses sdvplot squares for scatter, trend and branded shot bins. | Preview selection outlines are interactive only. SVG and PNG share a marker side in plot coordinates. |

For Chart studio, verify both contrast fixtures, a three-season overlay, and the keyboard sequence in source order. Compare raster centers to the same projection used for the preview. Overlapping squares are counted separately because the topmost series can cover another group’s center.

Report and slide output are both 3:2. The browser draws a private, authorized SVG after font readiness and checks for common missing-glyph patterns. Font substitution depends on the device. Inspect unfamiliar scripts manually before publication. A source label does not grant redistribution rights.
