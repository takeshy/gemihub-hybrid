import { activePack, checkPack, installPack, savedPath, workerReady } from "./town-storage.js";

const downloadCopy = {
  ja: {
    title: "中崎町のダウンロード",
    area: "中崎町駅周辺 約1.1 km × 1.0 km。徒歩用の地図・地名と、掲載店のピン・紹介・営業時間・店舗ページへのリンクを保存します。",
    wifi: "Wi-Fiでのダウンロードをおすすめします。",
    cellular: "モバイル通信を検出しました。ダウンロードには通信量を使います。",
    progress: "保存の進捗",
    start: "ダウンロードを開始",
    cancel: "キャンセル",
    close: "閉じる",
    openHint: "圏外のときや回線が混み合ってつながりにくいときは、いつもの町案内のトップで保存版が開きます。接続中も「保存した街を開く」から使えます。",
    open: "保存した街を開く",
    checking: "配信情報を確認しています…",
    downloading: "ダウンロードしています…",
    complete: "すべてのファイルを照合し、保存しました。",
    quota: "端末の空き容量が不足しています。",
    failed: "保存できませんでした。通信と空き容量を確認して再度お試しください。",
    unsupported: "このブラウザでは街データを保存できません。",
    size: "保存ファイルのダウンロードサイズ",
    upToDate: "最新の版を保存済みです。",
    updateAvailable: "更新版があります。保存を完了するまで、今の版を使えます。",
    unreachable: "配信情報を取得できません。接続を確認してください。",
    checkUpdate: "更新を確認",
    download: "中崎町をダウンロード",
  },
  en: {
    title: "Download Nakazakicho",
    area: "Save a walking map covering about 1.1 km × 1.0 km around Nakazakicho Station, with place names, shop pins, descriptions, opening hours and links to shop pages.",
    wifi: "We recommend downloading over Wi-Fi.",
    cellular: "Mobile data detected. This download will use your mobile data.",
    progress: "Download progress",
    start: "Start download",
    cancel: "Cancel",
    close: "Close",
    openHint: "The homepage opens your saved guide if you’re offline or the connection takes too long. To use it while connected, choose “Open saved town”.",
    open: "Open saved town",
    checking: "Checking download details…",
    downloading: "Downloading…",
    complete: "All files verified. Your town guide is saved.",
    quota: "There is not enough free space on this device.",
    failed: "Could not save the guide. Check your connection and available storage, then try again.",
    unsupported: "This browser cannot save the town guide.",
    size: "Download size",
    upToDate: "Your saved guide is up to date.",
    updateAvailable: "An update is available. You can use your saved guide while the update downloads.",
    unreachable: "Could not load download details. Check your connection and try again.",
    checkUpdate: "Check for updates",
    download: "Download Nakazakicho",
  },
};

function downloadLanguage(button) {
  return /^en(?:-|$)/i.test(button.closest("[lang]")?.lang) ? "en" : "ja";
}

export function bindDownload(button, afterSave) {
  if (!button) return;
  const language = downloadLanguage(button);
  const copy = downloadCopy[language];
  button.addEventListener("click", async () => {
    const dialog = document.createElement("dialog");
    dialog.className = "town-download-dialog";
    dialog.lang = language;
    dialog.setAttribute("aria-label", copy.title);
    dialog.innerHTML = `<h2>${copy.title}</h2>
      <p>${copy.area}</p>
      <p class="size"></p><p>${copy.wifi}</p><p class="cell" hidden>${copy.cellular}</p>
      <progress hidden aria-label="${copy.progress}"></progress><p role="status"></p>
      <button class="confirm" disabled>${copy.start}</button> <button class="close">${copy.cancel}</button>
      <p class="saved" hidden>${copy.openHint}<br><a href="${savedPath}">${copy.open}</a><br><small></small></p>`;
    const el = selector => dialog.querySelector(selector);
    const message = el("[role=status]");
    const progress = el("progress"), confirm = el(".confirm"), close = el(".close");
    const controller = new AbortController();
    let pack, previousVersion, installed = false;
    function saved() {
      confirm.hidden = true;
      progress.hidden = true;
      close.textContent = copy.close;
      el(".saved").hidden = false;
      el("small").textContent = new URL(savedPath, location.origin).href;
    }
    dialog.addEventListener("close", () => {
      controller.abort(); dialog.remove();
      if (installed) afterSave?.();
    }, { once: true });
    close.onclick = () => dialog.close();
    el(".cell").hidden = navigator.connection?.type !== "cellular";
    document.body.append(dialog);
    dialog.showModal();
    message.textContent = copy.checking;
    confirm.onclick = async () => {
      confirm.disabled = true;
      progress.max = pack.totalBytes;
      progress.value = 0;
      progress.hidden = false;
      message.textContent = copy.downloading;
      try {
        await installPack(pack, previousVersion, controller.signal, bytes => { progress.value += bytes; });
        installed = true;
        message.textContent = copy.complete;
        saved();
      } catch (error) {
        progress.hidden = true;
        message.textContent = error.name === "QuotaExceededError" ? copy.quota :
          copy.failed;
        confirm.disabled = false;
      }
    };
    try {
      if (!window.isSecureContext || !navigator.serviceWorker || !window.caches || !navigator.locks)
        throw new Error(copy.unsupported);
      const previous = await activePack();
      previousVersion = previous?.pack.version;
      pack = await checkPack(controller.signal);
      const mb = (pack.totalBytes / 1_000_000).toFixed(2);
      const bytes = pack.totalBytes.toLocaleString(language);
      el(".size").textContent = language === "en" ? `${copy.size}: ${mb} MB (${bytes} bytes)` :
        `${copy.size} ${mb} MB（${bytes} バイト）`;
      if (previous?.pack.version === pack.version) {
        await workerReady();
        message.textContent = copy.upToDate;
        saved();
      } else {
        message.textContent = previous ? copy.updateAvailable : "";
        confirm.disabled = false;
      }
    } catch (error) {
      message.textContent = error.message === copy.unsupported ? error.message :
        copy.unreachable;
      close.textContent = copy.close;
    }
  });
}
const townButton = document.getElementById("town-download");
if (townButton) {
  const copy = downloadCopy[downloadLanguage(townButton)];
  const openTown = townButton.closest(".town-save")?.querySelector("a");
  if (openTown) openTown.href = savedPath;
  async function displayLocalStatus() {
    const saved = window.caches && await activePack().catch(() => null);
    document.getElementById("town-saved-status").hidden = !saved;
    if (openTown) openTown.hidden = !saved;
    townButton.textContent = saved ? copy.checkUpdate : copy.download;
    // Older installations may have only a directory-scoped saved-page worker.
    if (saved) {
      const reg = await navigator.serviceWorker?.getRegistration("/");
      if (!reg || (reg.active && new URL(reg.active.scriptURL).pathname === "/town-sw.js"))
        await workerReady().catch(() => {});
    }
  }
  bindDownload(townButton, displayLocalStatus);
  window.addEventListener("pageshow", event => { if (event.persisted) displayLocalStatus(); });
  displayLocalStatus();
}
