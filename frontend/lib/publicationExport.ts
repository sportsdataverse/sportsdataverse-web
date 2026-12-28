import { deflateSync } from "node:zlib";
import sharp from "sharp";
import { publication, layout, type Publication } from "./publication.ts";
import { evidenceAccess } from "./workspaceEvidence.ts";
import type { WorkspaceDeps } from "./workspace.ts";

// Single-page, lossless image PDF. Preserve physical size at the selected
// resolution and include the approved chart's text equivalent for extraction.
function page(rgb: Buffer, spec: Publication, description: string) {
  const width = ((spec.width * 72) / spec.dpi).toFixed(4),
    height = ((spec.height * 72) / spec.dpi).toFixed(4);
  const alt = Buffer.from("\ufeff" + description, "utf16le")
    .swap16()
    .toString("hex");
  const ascii = (s: string) => Buffer.from(s, "ascii");
  const stream = (props: string, data: Buffer) =>
    Buffer.concat([
      ascii("<< " + props + " /Length " + data.length + " >>\nstream\n"),
      data,
      ascii("\nendstream"),
    ]);
  const contents = ascii(
    "/Figure << /ActualText <" +
      alt +
      "> /Alt <" +
      alt +
      "> >> BDC\nq " +
      width +
      " 0 0 " +
      height +
      " 0 0 cm /Graphic Do Q\nEMC",
  );
  const objects = [
    ascii("<< /Type /Catalog /Pages 2 0 R >>"),
    ascii("<< /Type /Pages /Count 1 /Kids [3 0 R] >>"),
    ascii(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
        width +
        " " +
        height +
        "] /Resources << /XObject << /Graphic 4 0 R >> >> /Contents 5 0 R >>",
    ),
    stream(
      "/Type /XObject /Subtype /Image /Width " +
        spec.width +
        " /Height " +
        spec.height +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode",
      deflateSync(rgb),
    ),
    stream("", contents),
    ascii("<< /Title <" + alt + "> >>"),
  ];
  const bytes = [ascii("%PDF-1.7\n%"), Buffer.from([226, 227, 207, 211, 10])];
  const length = () => bytes.reduce((n, v) => n + v.length, 0);
  const offsets = objects.map((obj, i) => {
    const start = length();
    bytes.push(ascii(i + 1 + " 0 obj\n"), obj, ascii("\nendobj\n"));
    return String(start).padStart(10, "0") + " 00000 n \n";
  });
  const start = length();
  bytes.push(
    ascii(
      "xref\n0 7\n0000000000 65535 f \n" +
        offsets.join("") +
        "trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n" +
        start +
        "\n%%EOF\n",
    ),
  );
  return Buffer.concat(bytes);
}

export async function renderPublication(spec: Publication) {
  const { svg, desc } = layout(spec);
  if (spec.format === "svg") return Buffer.from(svg);
  const image = sharp(Buffer.from(svg))
    .flatten({ background: "white" })
    .toColourspace("srgb");
  if (spec.format === "png")
    return image
      .withMetadata({ density: spec.dpi })
      .withExif({ IFD0: { ImageDescription: desc } })
      .png()
      .toBuffer();
  return page(await image.removeAlpha().raw().toBuffer(), spec, desc);
}

export async function publicationPost(req: Request, deps: WorkspaceDeps) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const fail = (status: number) => new Response(null, { status, headers });
  if (!deps.enabled) return fail(404);
  if (
    req.headers.get("sec-fetch-site") !== "same-origin" ||
    req.headers.get("content-type") !== "application/json"
  )
    return fail(403);
  const owner = await deps.owner();
  if (!owner) return fail(401);
  if (Number(req.headers.get("content-length")) > 4096) return fail(413);
  try {
    const raw = await req.text();
    if (raw.length > 4096) return fail(413);
    const input = publication.parse(JSON.parse(raw));
    const usage = await deps.send({
      method: "GET",
      path: "/v1/me/usage",
      owner,
    });
    if (!usage.ok || evidenceAccess(await usage.json(), owner) !== "available")
      return fail(403);
    const bytes = await renderPublication(input);
    const type = {
      svg: "image/svg+xml",
      pdf: "application/pdf",
      png: "image/png",
    }[input.format];
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...headers,
        "Content-Type": type,
        "Content-Disposition":
          'attachment; filename="sdv-' + input.view + "." + input.format + '"',
      },
    });
  } catch {
    return fail(400);
  }
}
