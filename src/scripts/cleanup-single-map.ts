/**
 * Removes the retired multi-map fields from every template and work:
 * - content.locationItems (Royal Reception venue list)
 * - content.programItems[].mapsUrl (per-card map links, Aurelia Nocturne)
 *
 * Each template/work keeps its single map link in content.mapsUrl.
 * Run: npx tsx src/scripts/cleanup-single-map.ts
 */
import mongoose from "mongoose";
import { connectDB } from "../config/db";
import { TemplateModel } from "../models/template.model";
import { WorkModel } from "../models/work.model";

async function purge(label: string, collection: typeof TemplateModel.collection) {
  // Native driver on purpose: these paths are no longer in the schema, so Mongoose would strip them from the update.
  const locations = await collection.updateMany(
    { "content.locationItems": { $exists: true } },
    { $unset: { "content.locationItems": "" } }
  );
  const perCardLinks = await collection.updateMany(
    { "content.programItems.mapsUrl": { $exists: true } },
    { $unset: { "content.programItems.$[].mapsUrl": "" } }
  );

  console.log(
    `${label} locationItems: matched=${locations.matchedCount} modified=${locations.modifiedCount}`
  );
  console.log(
    `${label} programItems.mapsUrl: matched=${perCardLinks.matchedCount} modified=${perCardLinks.modifiedCount}`
  );
}

async function main() {
  await connectDB();

  await purge("Templates", TemplateModel.collection);
  await purge("Works", WorkModel.collection);

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error("Cleanup failed:", error);
  await mongoose.disconnect();
  process.exit(1);
});
