// Operator data is separate from the public site. A town revision is committed by one atomic rename.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { bytesToHeader, TileType, Compression, PMTiles } from "pmtiles";
import { defaultTown, validTownId } from "../site/town-area.js";
import { atomicWrite } from "../admin/store.mjs";
import { digest } from "./town-pack.mjs";

async function inspectMap(bytes) {
  if (bytes.length < 127 || bytes.toString("ascii", 0, 7) !== "PMTiles" || bytes[7] !== 3)
    throw Error("Upload a PMTiles v3 raster map.");
  const header = bytesToHeader(Uint8Array.from(bytes.subarray(0, 127)).buffer);
  const { minLon, minLat, maxLon, maxLat } = header;
  if (!(minLon >= -180 && minLon < maxLon && maxLon <= 180 && minLat >= -85.05113 && minLat < maxLat && maxLat <= 85.05113) ||
      ![TileType.Png, TileType.Jpeg, TileType.Webp].includes(header.tileType) ||
      header.tileCompression !== Compression.None || !header.tileDataLength || !header.rootDirectoryLength ||
      header.minZoom > header.maxZoom || header.maxZoom > 22)
    throw Error("The map needs valid bounds and PNG, JPEG or WebP raster tiles.");
  for (const key of ["rootDirectory", "jsonMetadata", "leafDirectory", "tileData"]) {
    if (header[key + "Offset"] + header[key + "Length"] > bytes.length) throw Error("The PMTiles file is incomplete.");
  }
  const archive = new PMTiles({getKey: () => "uploaded-map", getBytes: async (offset, length) =>
    ({ data: Uint8Array.from(bytes.subarray(offset, offset + length)).buffer })});
  const scale = 2 ** header.minZoom;
  const lon = (minLon + maxLon) / 2, lat = (minLat + maxLat) * Math.PI / 360;
  const tile = await archive.getZxy(header.minZoom, Math.floor((lon + 180) / 360 * scale),
    Math.floor((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * scale));
  if (!tile?.data.byteLength) throw Error("The town centre must be covered by the walking map.");
  return [minLon, minLat, maxLon, maxLat];
}

export function townCatalog(root) {
  const dir = join(root, "admin/offline-towns");
  let writes = Promise.resolve();
  async function get(id) {
    if (!validTownId(id)) return null;
    try { return JSON.parse(await readFile(join(dir, id + ".json"), "utf8")); }
    catch (error) {
      if (error.code !== "ENOENT") throw error;
      return id === defaultTown.id ? { ...defaultTown, revision: "initial", shopIds: null } : null;
    }
  }
  async function list() {
    const files = await readdir(dir).catch(error => { if (error.code === "ENOENT") return []; throw error; });
    const ids = new Set([defaultTown.id, ...files.filter(f => f.endsWith(".json")).sort().map(f => f.slice(0,-5))]);
    return Promise.all([...ids].map(get));
  }
  function mapPath(id, hash) {
    if (!validTownId(id) || !/^[0-9a-f]{64}$/.test(hash)) throw Error("Invalid map version.");
    return join(dir, id, hash + ".pmtiles");
  }
  async function publish(input, shops, checkSize) {
    if (!input || !validTownId(input.id) || typeof input.name !== "string" || !input.name.trim() ||
        input.name.length > 80 || !Array.isArray(input.shopIds)) throw Error("Enter a town ID, a name and a shop selection.");
    const previous = await get(input.id);
    if ((previous?.revision || null) !== input.revision)
      throw Object.assign(Error("This town was changed. Reload it before publishing."), { status: 409 });
    const ids = new Set(shops.map(s => s.id));
    if (!input.shopIds.every(id => ids.has(id))) throw Error("Choose shops from the current published directory.");
    const area = { id: input.id, name: input.name.trim(), shopIds: [...new Set(input.shopIds)], revision: randomUUID() };
    let bytes;
    if (input.mapBase64 !== undefined) {
      if (typeof input.mapBase64 !== "string" || input.mapBase64.length > 13_333_336) throw Error("The map exceeds the 10 MB guide limit.");
      bytes = Buffer.from(input.mapBase64, "base64");
      area.bounds = await inspectMap(bytes);
      area.map = { size: bytes.length, sha256: digest(bytes) };
    } else {
      if (!previous) throw Error("Select a PMTiles map for the new town.");
      area.bounds = previous.bounds;
      if (previous.map) area.map = previous.map;
    }
    await checkSize(area);
    if (bytes) await atomicWrite(mapPath(area.id, area.map.sha256), bytes);
    await atomicWrite(join(dir, area.id + ".json"), JSON.stringify(area));
    return area;
  }
  return { get, list, mapPath, publish(input, shops, checkSize) {
    const operation = writes.then(() => publish(input, shops, checkSize));
    writes = operation.catch(() => {});
    return operation;
  }};
}
