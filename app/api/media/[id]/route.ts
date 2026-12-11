import { GridFSBucket, ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { DatabaseConfigurationError, getDatabase } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Only generate the finite set of sizes advertised in next.config.mjs.
const widths = new Set(["320", "480", "640", "960", "1280", "1920", "2560"]);

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const width = new URL(request.url).searchParams.get("w");
  if (width !== null && !widths.has(width)) {
    return NextResponse.json({ error: "Unsupported image width." }, { status: 400 });
  }
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }

  try {
    const database = await getDatabase();
    const bucket = new GridFSBucket(database, { bucketName: "media" });
    const objectId = new ObjectId(id);
    const file = await database.collection("media.files").findOne({ _id: objectId });
    if (!file) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }
    const chunks: Buffer[] = [];
    for await (const chunk of bucket.openDownloadStream(objectId)) {
      chunks.push(Buffer.from(chunk));
    }
    const original = Buffer.concat(chunks);
    const contentType = String(file.metadata?.contentType || "application/octet-stream");
    if (width && contentType !== "image/gif") {
      try {
        const image = sharp(original, { limitInputPixels: 80_000_000 });
        const metadata = await image.metadata();
        if ((metadata.pages ?? 1) === 1) {
          const preview = await image.rotate()
            .resize({ width: Number(width), height: 3200, fit: "inside", withoutEnlargement: true })
            .webp({ quality: 84, effort: 3 })
            .toBuffer();
          if (preview.length < original.length) {
            return new Response(new Uint8Array(preview), {
              headers: {
                "Content-Type": "image/webp",
                "Cache-Control": "public, max-age=31536000, immutable",
                "Vercel-CDN-Cache-Control": "public, s-maxage=86400"
              }
            });
          }
        }
      } catch {
        // A legacy photo may still be displayable by the browser.
        console.warn("Serving original media after resize failed", id);
      }
    }
    return new Response(original, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable"
      }
    });
  } catch (error) {
    if (error instanceof DatabaseConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("Image download failed", error);
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
  try {
    const database = await getDatabase();
    await new GridFSBucket(database, { bucketName: "media" }).delete(new ObjectId(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof DatabaseConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
}
