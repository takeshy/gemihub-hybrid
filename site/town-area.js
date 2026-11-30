// Keep the original town's public URLs and on-device cache names compatible.
export const defaultTown = { id: "nakazaki", name: "Nakazakicho", bounds: [135.499, 34.703, 135.511, 34.712] };
export function validTownId(id) {
  return typeof id === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 48;
}
export function townPaths(id = defaultTown.id) {
  if (!validTownId(id)) throw new Error("Invalid town ID");
  const original = id === defaultTown.id;
  return {
    home: original ? "/" : "/?town=" + id,
    savedPath: "/saved/" + id + "/",
    packPath: original ? "/town-pack/" : "/town-pack/" + id + "/",
    mapFile: original ? "nakazaki.pmtiles" : "map.pmtiles",
    control: original ? "gemihub-nakazaki-state" : "gemihub:town:" + id + ":state",
    prefix: original ? "gemihub-nakazaki-pack-" : "gemihub:town:" + id + ":pack:",
  };
}
export function pageTown(url) {
  const id = url.pathname.match(/^\/saved\/([^/]+)\//)?.[1] || url.searchParams.get("town");
  return validTownId(id) ? id : defaultTown.id;
}
