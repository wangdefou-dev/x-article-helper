// 文章页：告诉页面插件已安装；页面点按钮时，把稿子和图片打包交给后台。
document.documentElement.dataset.xArticleHelper = chrome.runtime.getManifest().version;
// X 那边填写的进度（远程推送时由文章页转报给服务器）
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "x-state") window.postMessage({ type: "x-article-helper:state", state: msg.state, text: msg.text, from: "x" }, "*");
});
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local") return;
  let mine = null;
  try { mine = JSON.parse(document.getElementById("x-article")?.textContent || "{}").report; } catch {}
  for (const [k, v] of Object.entries(ch)) {
    if (mine && k === "xr:" + mine && v.newValue) {
      window.postMessage({ type: "x-article-helper:state", state: v.newValue.state, text: v.newValue.text, from: "x" }, "*");
      if (["final", "error"].includes(v.newValue.state)) chrome.storage.local.remove(k);
    }
  }
});

const toDataUrl = (blob) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = no;
  r.readAsDataURL(blob);
});

async function grab(src) {
  const res = await fetch(new URL(src, location.href));
  if (!res.ok) throw new Error(`图片下载失败：${src}`);
  const blob = await res.blob();
  return { name: src.split("/").pop().split("?")[0] || "image.jpg", type: blob.type || "image/jpeg", data: await toDataUrl(blob) };
}

window.addEventListener("message", async (ev) => {
  if (ev.source === window && ev.data?.type === "x-article-helper:log") {
    const v = await chrome.storage.local.get(["log", "bglog"]);
    window.postMessage({ type: "x-article-helper:logdata", log: v.log || [], bglog: v.bglog || [] }, "*");
    return;
  }
  if (ev.source === window && (ev.data?.type === "x-article-helper:list-tabs" || ev.data?.type === "x-article-helper:close-tabs")) {
    const r = await chrome.runtime.sendMessage({ type: ev.data.type.split(":")[1], ids: ev.data.ids });
    window.postMessage({ type: "x-article-helper:tabs-result", r }, "*");
    return;
  }
  if (ev.source !== window || ev.data?.type !== "x-article-helper:send") return;
  const say = (state, text) => window.postMessage({ type: "x-article-helper:state", state, text }, "*");
  try {
    const el = document.getElementById("x-article");
    if (!el) throw new Error("这个页面没有可发送的文章");
    const a = JSON.parse(el.textContent);
    say("busy", "正在打包图片…");
    const job = {
      title: a.title,
      report: a.report || null,
      html: a.html,
      cover: a.cover ? await grab(a.cover) : null,
      images: await Promise.all((a.images || []).map(async (im) => ({ ...(await grab(im.src)), caption: im.caption || "" }))),
    };
    if (!chrome.runtime?.id) throw new Error("扩展刚更新过，刷新这个页面再点");
    await chrome.runtime.sendMessage({ type: "send", job });
    say("done", "已在新标签页打开 X，正在自动填写");
  } catch (e) {
    const m = e.message || String(e);
    say("error", /context invalidated/i.test(m) ? "扩展刚更新过，刷新这个页面再点" : m);
  }
});
