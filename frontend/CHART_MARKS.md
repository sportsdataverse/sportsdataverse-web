# Scatter and spatial mark inventory

| View | Data marks | Remaining work |
| --- | --- | --- |
| Platform scatter, including canvas export | `lib/platform/viz/scatterDraw.ts` draws circular points and round fallback marks for absent portraits. | Standard, dense and hover paths still use circles. Keep portrait clipping and selection hit tests separate when converting point geometry. |
| Platform shots, distance curves | `components/platform/viz/DistanceCurves.tsx` draws round hover markers for player and baseline. | Both markers remain circular. |
| Platform shots, map | `components/platform/viz/ShotMap.tsx` uses square bins from `lib/platform/viz/shotBins.ts`. | Zone and distance outlines represent physical geometry. |
| Historical report court | `components/site/HistoricalReport.tsx` uses square cells. | Court circles represent the court. |
| Workspace Chart studio and dashboard | `lib/chartStudio.ts` uses sdvplot squares for scatter, trend and branded shot bins. | Preview selection outlines are interactive only. SVG and PNG share a marker side in plot coordinates. |

For Chart studio, verify both contrast fixtures, a three-season overlay, and the keyboard sequence in source order. Compare raster centers to the same projection used for the preview. Overlapping squares are counted separately because the topmost series can cover another group’s center.

Report and slide output are both 3:2. The browser draws a private, authorized SVG after font readiness and checks for common missing-glyph patterns. Font substitution depends on the device. Inspect unfamiliar scripts manually before publication. A source label does not grant redistribution rights.
