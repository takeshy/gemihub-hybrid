// Project the published town homepage into the pack. Keep its layout and replace
// only the interactive slots that ordinarily start online services.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse, parseFragment, serialize } from "parse5";

const attr = (node, key) => node.attrs?.find(a => a.name === key)?.value;
function* descendants(node) {
  for (const child of node.childNodes || []) {
    yield child;
    yield* descendants(child);
  }
}
const classes = n => (attr(n, "class") || "").split(/\s+/);
const controls = parseFragment(await readFile(new URL("../offline/controls.html", import.meta.url), "utf8"));
const slot = name => controls.childNodes.find(n => attr(n, "id") === name).content.childNodes;

export async function savedHomepage(site, published = site) {
  const doc = parse(await readFile(join(published, "index.html"), "utf8"));
  const nodes = [...descendants(doc)];
  const id = name => nodes.find(n => attr(n, "id") === name);
  const head = nodes.find(n => n.tagName === "head");
  const body = nodes.find(n => n.tagName === "body");
  const header = nodes.find(n => classes(n).includes("site-header"));
  const navigation = header && (header.childNodes.find(n => n.tagName === "nav") || header);
  (navigation || body).childNodes.push(...slot("back"));
  const assistant = id("assistant");
  const manage = nodes.find(n => classes(n).includes("town-save"));
  // Previously published layouts may still have the download panel outside the assistant.
  if (manage) manage.parentNode.childNodes = manage.parentNode.childNodes.filter(n => n !== manage);
  assistant.childNodes = [...assistant.childNodes.filter(n => classes(n).includes("section-heading")),
    ...slot("question"), ...slot("management")];
  const tools = nodes.find(n => classes(n).includes("shop-directory-tools"));
  tools.parentNode.childNodes.splice(tools.parentNode.childNodes.indexOf(tools), 1, ...slot("search"));
  const map = id("shop-directory-map");
  map.childNodes = [id("shop-map-heading"), ...slot("map")];
  id("shop-list").childNodes = [];
  const design = nodes.find(n => n.tagName === "link" && /^\.\/design-[a-f0-9]{20}\.css$/.test(attr(n, "href")));
  head.childNodes = head.childNodes.filter(n => n.tagName === "title" || n.tagName === "meta" && !attr(n, "http-equiv"));
  head.childNodes.push(...parseFragment('<link rel="icon" href="data:,"><link rel="stylesheet" href="/saved/nakazaki/viewer.css"><script type="module" src="/saved/nakazaki/viewer.js"></script>').childNodes);
  if (design) {
    const css = await readFile(join(published, attr(design, "href")), "utf8");
    const style = parseFragment("<style></style>").childNodes[0];
    style.childNodes.push({nodeName:"#text", value:css.replace(/<\/style/gi, "<\\/style")});
    head.childNodes.push(style);
  }
  // Only embed heading artwork from the public site and the editor's uploaded images.
  // External image URLs and online scripts must never start downloads on open.
  for (const n of [...descendants(body)]) {
    if (["script","iframe","noscript"].includes(n.tagName) || attr(n,"id") === "shop-view-header") {
      n.parentNode.childNodes = n.parentNode.childNodes.filter(child => child !== n);
    } else if (n.tagName === "img") {
      const path = (attr(n,"src") || "").replace(/^(?:\.\/|\/)/, "");
      n.attrs = n.attrs.filter(a => !["src","srcset"].includes(a.name));
      if (path === "media/town-guide.webp" || /^page-images\/[a-f0-9]{64}\.webp$/.test(path)) {
        const bytes = await readFile(join(path.startsWith("media/") ? site : published, path));
        n.attrs.push({name:"src", value:"data:image/webp;base64," + bytes.toString("base64")});
      }
    } else if (n.tagName === "a" && attr(n,"href") === "./") {
      n.attrs.find(a => a.name === "href").value = "/";
    }
  }
  body.childNodes.unshift(...slot("status"));
  return Buffer.from(serialize(doc));
}
