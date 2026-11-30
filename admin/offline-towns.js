import { adminText as tr } from "./i18n.js";

async function readMap(file) {
  if (!file) return undefined;
  if (file.size > 10_000_000) throw new Error(tr("地図は10 MB以内にしてください。"));
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function mountOfflineTowns({ api, run }) {
  const panel = document.getElementById("offline-towns");
  const select = panel.querySelector("#town-select");
  const form = panel.querySelector("form");
  const { townId, townName, townMap } = form.elements;
  const shops = panel.querySelector("#town-shops");
  const link = panel.querySelector("#town-public-link");
  const status = panel.querySelector("#town-result");
  let catalog, editing;

  function edit() {
    editing = catalog.areas.find(area => area.id === select.value);
    townId.readOnly = !!editing;
    townId.value = editing?.id || "";
    townName.value = editing?.name || "";
    townMap.required = !editing;
    townMap.value = "";
    shops.replaceChildren(...catalog.shops.map(shop => {
      const label = document.createElement("label");
      label.className = "check-field";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = shop.id;
      checkbox.checked = editing?.shopIds.includes(shop.id) || false;
      label.append(checkbox, shop.name);
      return label;
    }));
    link.hidden = !editing;
    if (editing) link.href = new URL(editing.home, catalog.publicUrl).href;
    status.textContent = "";
  }
  async function refresh(id = select.value) {
    catalog = await api("/api/offline-towns");
    select.replaceChildren(new Option(tr("新しい街を追加"), ""),
      ...catalog.areas.map(area => new Option(area.name, area.id)));
    select.value = id;
    edit();
  }
  select.onchange = edit;
  panel.querySelector("#town-refresh").onclick = () => run(() => refresh());
  form.onsubmit = event => {
    event.preventDefault();
    run(async () => {
      try {
        const area = await api("/api/offline-towns", "PUT", {
          id: townId.value, name: townName.value, revision: editing?.revision ?? null,
          mapBase64: await readMap(townMap.files[0]),
          shopIds: Array.from(shops.querySelectorAll("input:checked"), input => input.value),
        });
        await refresh(area.id);
        status.textContent = tr("街案内を公開しました。");
      } catch (error) {
        status.textContent = error.message;
      }
    });
  };
  await refresh("nakazaki");
  panel.hidden = false;
}
