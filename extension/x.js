// X 长文编辑器：取到稿子就自动新建草稿，填标题、封面、正文和配图，最后停在草稿，不点发布。
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wait(fn, ms = 20000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const v = fn();
    if (v) return v;
    await sleep(200);
  }
  return null;
}

// 右上角进度面板：每一步打勾，做完停在那里，点 × 关掉
let box, list, head;
const steps = [];
function el(tag, css, text) {
  const e = document.createElement(tag);
  if (css) e.style.cssText = css;
  if (text != null) e.textContent = text;
  return e;
}
function ui() {
  if (box) return;
  box = el("div",
    "position:fixed;z-index:2147483647;top:20px;right:20px;width:300px;padding:18px 20px 16px;border-radius:16px;background:#fffdf9;color:#161412;" +
    "font:14px/1.6 -apple-system,'PingFang SC',sans-serif;box-shadow:0 18px 48px rgba(0,0,0,.28)");
  const top = el("div", "display:flex;align-items:center;gap:10px;margin-bottom:10px");
  top.append(el("b", "flex:1;font-size:15px", "X 长文助手"));
  const close = el("button", "border:0;background:none;font-size:20px;line-height:1;cursor:pointer;color:#888", "×");
  close.setAttribute("aria-label", "关闭");
  close.onclick = () => box.remove();
  top.append(close);
  head = el("div", "font-weight:600;color:#b4321f;margin-bottom:8px");
  list = el("ol", "list-style:none;margin:0;padding:0");
  box.append(top, head, list);
  document.body.appendChild(box);
}
function draw() {
  list.replaceChildren(
    ...steps.map((s) => {
      const mark = s.state === "done" ? "✓" : s.state === "error" ? "!" : s.state === "doing" ? "●" : "○";
      const color = s.state === "done" ? "#2d7a4f" : s.state === "todo" ? "#aaa" : "#b4321f";
      const li = el("li", `display:flex;gap:10px;padding:3px 0;color:${s.state === "todo" ? "#999" : "#161412"}`);
      li.append(el("span", `width:16px;text-align:center;color:${color};font-weight:700`, mark), el("span", "", s.text));
      return li;
    }),
  );
}
function plan(texts) {
  ui();
  steps.length = 0;
  texts.forEach((text) => steps.push({ text, state: "todo" }));
  draw();
}
function step(i, state = "doing", text) {
  steps.forEach((s, k) => {
    if (k < i && s.state !== "error") s.state = "done";
  });
  steps[i].state = state;
  if (text) steps[i].text = text;
  draw();
}
function toast(text, state = "busy") {
  ui();
  head.textContent = text;
  head.style.color = state === "error" ? "#b4321f" : state === "done" ? "#2d7a4f" : "#b4321f";
}

function fileOf(img) {
  const [head, b64] = img.data.split(",");
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new File([buf], img.name, { type: img.type || head.slice(5, head.indexOf(";")) });
}

function putFile(input, file) {
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

const editor = () => document.querySelector(".x-article-editor");
const fileInputs = () => [...document.querySelectorAll('input[type="file"]')];

function selectText(root, needle) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const i = n.textContent.indexOf(needle);
    if (i >= 0) {
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + needle.length);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      n.parentElement.scrollIntoView({ block: "center" });
      return true;
    }
  }
  return false;
}

async function run(job) {
  const n = job.images.length;
  plan(["新建草稿", "填标题", job.cover ? "上传封面" : "没有封面，跳过", "贴入正文", ...(n ? [`插入配图 0/${n}`] : []), "保存草稿"]);
  const IMG = 4, SAVE = n ? 5 : 4;
  toast("正在自动填写，别切走这个标签页");
  step(0);
  if (!/\/compose\/articles\/edit\//.test(location.pathname)) {
    const write = await wait(() =>
      [...document.querySelectorAll("button,a[role=button]")].find((b) => /^\s*(Write|撰写|撰寫|写文章|写作)\s*$/.test(b.innerText)),
    );
    if (!write) throw new Error("没找到 Write 按钮，可能是 X 改版了，或者账号没有长文权限");
    // 页面刚加载时按钮可能还没绑上事件，点了没反应就再点
    for (let i = 0; i < 4 && !/\/edit\//.test(location.pathname); i++) {
      await sleep(i ? 2500 : 800);
      [...document.querySelectorAll("button,a[role=button]")].find((b) => /^\s*(Write|撰写|撰寫|写文章|写作)\s*$/.test(b.innerText))?.click();
      await wait(() => /\/edit\//.test(location.pathname), 2500);
    }
  }
  const title = await wait(() => /\/edit\//.test(location.pathname) && document.querySelector("textarea"));
  const ed = await wait(editor);
  if (!title || !ed) throw new Error("编辑器没加载出来，刷新后在文章页再点一次");
  await sleep(600);

  step(1);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(title), "value").set.call(title, job.title);
  title.dispatchEvent(new Event("input", { bubbles: true }));

  step(2);
  if (job.cover) {
    const coverInput = fileInputs().find((i) => !/video/.test(i.accept));
    if (coverInput) {
      putFile(coverInput, fileOf(job.cover));
      await sleep(2500);
    }
  }

  step(3);
  ed.focus();
  const dt = new DataTransfer();
  dt.setData("text/html", job.html);
  dt.setData("text/plain", new DOMParser().parseFromString(job.html, "text/html").body.innerText);
  ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  await sleep(1200);

  for (let i = 0; i < job.images.length; i++) {
    const mark = `[[IMG${String(i).padStart(2, "0")}]]`;
    step(IMG, "doing", `插入配图 ${i + 1}/${n}`);
    if (!selectText(ed, mark)) continue;
    document.dispatchEvent(new Event("selectionchange"));
    await sleep(150);
    ed.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", code: "Backspace", keyCode: 8, which: 8, bubbles: true, cancelable: true }));
    await sleep(400);
    const before = ed.querySelectorAll("img").length;
    const media = fileInputs().filter((x) => /video/.test(x.accept)).pop();
    if (!media) throw new Error("没找到插图入口，可能是 X 改版了");
    putFile(media, fileOf(job.images[i]));
    await wait(() => ed.querySelectorAll("img").length > before, 30000);
    await sleep(800);
    const cap = job.images[i].caption;
    if (cap) {
      const boxes = [...ed.querySelectorAll("textarea")];
      const t = boxes.find((b) => !b.value);
      if (t) {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(t, cap);
        t.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  }

  const left = (ed.innerText.match(/\[\[IMG\d+\]\]/g) || []).length;
  if (n) step(IMG, left ? "error" : "done", left ? `还有 ${left} 张图没插进去，手动补一下` : `插入配图 ${n}/${n}`);
  step(SAVE);
  await wait(() => /Saved|已保存/.test(document.body.innerText), 8000);
  step(SAVE, "done", "草稿已保存");
  steps.forEach((s) => s.state === "doing" && (s.state = "done"));
  draw();
  window.scrollTo({ top: 0, behavior: "smooth" });
  toast(left ? "草稿已保存，但有图片没插上" : "已放进草稿，检查一遍，没问题自己点 Publish", left ? "error" : "done");
  report(job, "final", left ? `已放进 X 草稿，但有 ${left} 张图没插上` : "已放进 X 草稿");
}
function report(job, state, text) {
  dbg(`report ${state} ${text} url=${job?.report ? "有" : "无"}`);
  if (!job?.report) return;
  // 两条路：写进扩展存储，由打开它的文章页转报（同源最稳）；再直接发一次
  chrome.storage.local.set({ ["xr:" + job.report]: { state, text, t: Date.now() } }).catch((e) => dbg("存储失败 " + e.message));
  fetch(job.report, { method: "POST", mode: "no-cors", body: JSON.stringify({ state, text }) }).catch((e) => dbg("直发失败 " + e.message));
}
// 调试日志：最近 50 条，文章页上 postMessage({type:"x-article-helper:log"}) 能读到
function dbg(t) {
  chrome.storage.local.get("log").then((v) => chrome.storage.local.set({ log: [...(v.log || []), new Date().toLocaleTimeString() + " x " + t].slice(-50) })).catch(() => {});
}

(async () => {
  let job = null;
  for (let i = 0; i < 5 && !job; i++) {
    job = ((await chrome.runtime.sendMessage({ type: "claim" })) || {}).job;
    if (!job) await sleep(400);
  }
  dbg(`claim ${job ? "拿到稿子" : "没有稿子"} ${location.pathname}`);
  if (!job) return;
  try {
    report(job, "running", "正在 X 里填写标题、封面和正文");
    await run(job);
  } catch (e) {
    toast(e.message || String(e), "error");
    report(job, "error", "X 长文助手：" + (e.message || String(e)));
  }
})();
