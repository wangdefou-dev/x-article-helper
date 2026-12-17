// 文章页把稿子交过来：存进 session 存储（后台随时可能休眠），开一个 X 长文编辑器标签页，等那边来取。
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === "send") {
    chrome.tabs.create({ url: "https://x.com/compose/articles", index: sender.tab.index + 1, windowId: sender.tab.windowId, active: true }, async (tab) => {
      await chrome.storage.session.set({ [`job:${tab.id}`]: msg.job });
      chrome.windows.update(tab.windowId, { focused: true });
      reply({ ok: true });
    });
    return true;
  }
  if (msg.type === "report") {
    // 远程推送（编辑页一键推送、澳洲 Mac 代办）：把结果回报给服务器，编辑页上就能看到
    if (/^https:\/\/vps\.defou\.ai\/share\/_xjob\//.test(msg.url || ""))
      fetch(msg.url, { method: "POST", mode: "no-cors", body: JSON.stringify({ state: msg.state, text: msg.text }) }).catch(() => {});
    return false;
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
