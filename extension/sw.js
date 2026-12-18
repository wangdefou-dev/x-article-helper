// 文章页把稿子交过来：存进 session 存储（后台随时可能休眠），开一个 X 长文编辑器标签页，等那边来取。
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === "send") {
    chrome.tabs.create({ url: "https://x.com/compose/articles", index: sender.tab.index + 1, windowId: sender.tab.windowId, active: true }, async (tab) => {
      await chrome.storage.session.set({ [`job:${tab.id}`]: msg.job, [`src:${tab.id}`]: sender.tab.id });
      // 远程推送（澳洲 Mac 代办）：记下这两个标签页，推完自动关掉
      log(`send 新标签 ${tab.id} 来源 ${sender.tab.id} 回报=${msg.job?.report ? "有" : "无"}`);
      if (msg.job?.report) await chrome.storage.session.set({ [`tabs:${msg.job.report}`]: { x: tab.id, src: sender.tab.id } });
      chrome.windows.update(tab.windowId, { focused: true });
      reply({ ok: true });
    });
    return true;
  }
  if (msg.type === "report") {
    chrome.storage.local.get("log").then((v) => chrome.storage.local.set({ log: [...(v.log || []), new Date().toLocaleTimeString() + " bg report " + msg.state].slice(-50) }));
    // 远程推送（编辑页一键推送、澳洲 Mac 代办）：把结果回报给服务器，编辑页上就能看到
    // 交回打开它的文章页，由文章页上报（文章页同源请求最稳）
    const key = `src:${sender.tab.id}`;
    chrome.storage.session.get(key).then((v) => {
      if (v[key]) chrome.tabs.sendMessage(v[key], { type: "x-state", state: msg.state, text: msg.text }).catch(() => {});
    });
    if (/^https:\/\/vps\.defou\.ai\/share\/_xjob\//.test(msg.url || ""))
      fetch(msg.url, { method: "POST", body: JSON.stringify({ state: msg.state, text: msg.text }) }).catch(() => {});
    return false;
  }
  // 维护用：从得否的页面列出 / 关闭标签页（只认 vps.defou.ai 发来的请求）
  if ((msg.type === "list-tabs" || msg.type === "close-tabs") && /^https:\/\/vps\.defou\.ai\//.test(sender.tab?.url || "")) {
    if (msg.type === "list-tabs") chrome.tabs.query({}).then((ts) => reply(ts.map((t) => ({ id: t.id, win: t.windowId, url: t.url, title: t.title, active: t.active, group: t.groupId }))));
    else chrome.tabs.remove(msg.ids).then(() => reply({ ok: true }), (e) => reply({ ok: false, err: e.message }));
    return true;
  }
  if (msg.type === "claim") {
    const key = `job:${sender.tab.id}`;
    chrome.storage.session.get(key).then(async (v) => {
      await chrome.storage.session.remove(key);
      reply({ job: v[key] || null });
    });
    return true;
  }
});

// 远程推送推完：X 写进 xr:<回报地址> 的状态是 final / error 时，等文章页转报完，关掉文章页和 X 标签页
// （出错时留着 X 标签页，方便去看卡在哪）
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (area !== "local") return;
  for (const [k, v] of Object.entries(ch)) {
    const st = v.newValue?.state;
    if (!k.startsWith("xr:")) continue;
    log(`收到 ${k.slice(-12)} ${st}`);
    if (!["final", "error"].includes(st)) continue;
    const key = `tabs:${k.slice(3)}`;
    const t = (await chrome.storage.session.get(key))[key];
    log(`标签页记录 ${t ? JSON.stringify(t) : "没有"}`);
    if (!t) continue;
    await chrome.storage.session.remove(key);
    setTimeout(() => {
      const ids = st === "final" ? [t.x, t.src] : [t.src];
      chrome.tabs.remove(ids).catch(() => {});
      log(`关掉推送标签页 ${ids.length} 个（${st}）`);
    }, 6000);
  }
});
function log(t) {
  chrome.storage.local.get("bglog").then((v) => chrome.storage.local.set({ bglog: [...(v.bglog || []), new Date().toLocaleTimeString() + " " + t].slice(-50) }));
}
log("后台启动 " + chrome.runtime.getManifest().version);

// 自动更新：扩展文件夹里的版本号变了（比如拉了新代码），就自己重新加载，不用去 chrome://extensions 点刷新
async function checkUpdate() {
  try {
    const disk = await (await fetch(chrome.runtime.getURL("manifest.json"), { cache: "no-store" })).json();
    if (disk.version !== chrome.runtime.getManifest().version) chrome.runtime.reload();
  } catch {}
}
chrome.alarms.create("check-update", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((a) => a.name === "check-update" && checkUpdate());
chrome.runtime.onStartup.addListener(checkUpdate);
