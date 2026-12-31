import { chartProjection, chartSource, markSide, palettes, rights, type Chart, type ChartLook, type PlotRow } from "./chartStudio.ts";
import { csv } from "./csvRows.ts";

export function companion(chart: Chart, look: ChartLook, plotted: PlotRow[], revision: string, description: string) {
  const data = csv(plotted.map(p => ({
    revision, source_row:p.source, team:p.team, rank:p.rank, series:p.season,
    x_column:chart.x, x_unit:chart.xUnit, x:p.x, y_column:chart.y, y_unit:chart.yUnit, y:p.y,
  })));
  const citation = ["Revision " + revision, ...chartSource(chart), look.season, look.exclusions,
    rights, "", "Image description", description].join("\n");
  return { data, citation };
}

// A small uncompressed ustar archive. File names are fixed apart from a local
// revision ID. No user-supplied team names, queries or labels become paths.
export function publicationBundle(revision: string, image: Blob, data: string, citation: string) {
  if (!/^[a-z0-9-]{1,48}$/i.test(revision)) throw Error("Invalid revision.");
  const encoder = new TextEncoder();
  const blocks: BlobPart[] = [];
  function entry(name: string, blob: Blob) {
    const header = new Uint8Array(512);
    const put = (offset: number, text: string) => header.set(encoder.encode(text),offset);
    const octal = (n: number, digits: number) => n.toString(8).padStart(digits,"0");
    put(0,revision + "/" + name);
    put(100,"0000644"); put(108,"0000000"); put(116,"0000000");
    put(124,octal(blob.size,11)); put(136,octal(Math.floor(Date.now()/1000),11));
    put(148,"        0"); put(257,"ustar"); put(263,"00");
    put(148,octal(header.reduce((sum,v) => sum+v,0),6) + "\0 ");
    blocks.push(header,blob,new Uint8Array((512-blob.size%512)%512));
  }
  entry("chart.png",image);
  entry("points.csv",new Blob([data]));
  entry("citation.txt",new Blob([citation]));
  return new Blob([...blocks,new Uint8Array(1024)],{type:"application/x-tar"});
}

// Test inside each expected square, leaving the outline and anti-aliasing
// outside the sample. Overlapping glyphs can't be attributed to a single row.
export function inspectMarks(chart: Chart, look: ChartLook, pixel: (x:number,y:number) => number[]) {
  const { centers } = chartProjection(chart,look);
  const { fills } = palettes[look.theme];
  const groups = [...new Set(chart.points.map(p=>p.season))].sort();
  const scale = look.width / 900;
  const shifted: number[] = [];
  let overlaps = 0;
  centers.forEach(({x,y},i) => {
    if (centers.some((q,j) => j !== i && Math.abs(q.x-x) < markSide+4 && Math.abs(q.y-y) < markSide+4)) {
      overlaps++;
      return;
    }
    const color = fills[groups.indexOf(chart.points[i].season)];
    const channels = [1,3,5].map(offset => parseInt(color.slice(offset,offset+2),16));
    const d = markSide*0.3;
    const probes = [[x,y],[x-d,y],[x+d,y],[x,y-d],[x,y+d]];
    if (probes.some(([px,py]) => {
      const rgb = pixel(Math.floor(px*scale),Math.floor(py*scale));
      return channels.some((v,k) => Math.abs(rgb[k]-v) > 10);
    })) shifted.push(i+1);
  });
  return { shifted, overlaps };
}

function missingLabels(font: string, labels: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 48;
  const context = canvas.getContext("2d");
  if (!context) throw Error("Cannot verify font.");
  context.font = "28px " + font;
  function pattern(c: string) {
    context!.clearRect(0,0,48,48);
    context!.fillText(c,2,34);
    return canvas.toDataURL();
  }
  // Browser fallback fonts differ. Compare visible glyph pixels to known
  // unsupported code points rather than treating equal advance widths as tofu.
  const missing = new Set(["\u0378","\u{10ffff}","\uffff"].map(pattern));
  const chars = new Set(labels.replace(/\s/gu,""));
  if (chars.size > 512) return "Too many distinct glyphs to verify. Check the labels manually.";
  const suspect = [...chars].filter(c => c === "\ufffd" || missing.has(pattern(c)));
  return suspect.length ? "Check possible missing glyphs " + suspect.slice(0,8).map(c => "U+" + c.codePointAt(0)!.toString(16)).join(", ") : "";
}

export async function rasterize(svg: Blob, chart: Chart, look: ChartLook, plotted: PlotRow[]) {
  const labels = [chart.x, chart.xUnit, chart.y, chart.yUnit, ...chartSource(chart), look.season, look.exclusions,
    rights, ...plotted.map(p => p.team)].join(" ");
  await document.fonts.load("16px " + look.font,labels);
  await document.fonts.ready;
  const warning = missingLabels(look.font,labels);
  const image = new Image();
  const url = URL.createObjectURL(svg);
  const canvas = document.createElement("canvas");
  canvas.width = look.width;
  canvas.height = look.width * 2/3;
  const ctx = canvas.getContext("2d",{willReadFrequently:true});
  try {
    if (!ctx) throw Error("Unable to inspect pixels.");
    image.src = url;
    await image.decode();
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
  } finally { URL.revokeObjectURL(url); }
  const { shifted, overlaps } = inspectMarks(chart,look,(x,y) => Array.from(ctx.getImageData(x,y,1,1).data));
  const png = await new Promise<Blob>((resolve,reject) => canvas.toBlob(b => b ? resolve(b) : reject(Error("PNG unavailable."))));
  const status = [
    warning,
    shifted.length ? "Verify square positions at points " + shifted.join(", ") + "." : "",
    overlaps ? "Overlapping marks skipped in pixel checks: " + overlaps + "." : "",
    (plotted.length-overlaps-shifted.length) + " of " + plotted.length + " square positions verified.",
  ].filter(Boolean).join(" ");
  return { png, status };
}
