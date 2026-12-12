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

let box;
function toast(text, state = "busy") {
  if (!box) {
    box = document.createElement("div");
    box.style.cssText =
      "position:fixed;z-index:2147483647;right:24px;bottom:24px;max-width:360px;padding:14px 18px;border-radius:14px;" +
      "font:600 14px/1.6 -apple-system,'PingFang SC',sans-serif;color:#fff;box-shadow:0 12px 32px rgba(0,0,0,.25);transition:background .2s";
    document.body.appendChild(box);
  }
  box.style.background = state === "error" ? "#8a1c12" : state === "done" ? "#161412" : "#b4321f";
  box.textContent = text;
  if (state === "done") setTimeout(() => box?.remove(), 8000);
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
  toast("X 长文助手：正在新建草稿…");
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

  toast("正在填标题…");
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(title), "value").set.call(title, job.title);
  title.dispatchEvent(new Event("input", { bubbles: true }));

  if (job.cover) {
    toast("正在上传封面…");
    const coverInput = fileInputs().find((i) => !/video/.test(i.accept));
    if (coverInput) {
      putFile(coverInput, fileOf(job.cover));
      await sleep(2500);
    }
  }

  toast("正在填正文…");
  ed.focus();
  const dt = new DataTransfer();
  dt.setData("text/html", job.html);
  dt.setData("text/plain", new DOMParser().parseFromString(job.html, "text/html").body.innerText);
  ed.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  await sleep(1200);

  for (let i = 0; i < job.images.length; i++) {
    const mark = `[[IMG${String(i).padStart(2, "0")}]]`;
    toast(`正在插入配图 ${i + 1}/${job.images.length}…`);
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
  window.scrollTo({ top: 0, behavior: "smooth" });
  toast(left ? `草稿已保存，但还有 ${left} 张图没插进去，手动补一下` : "已放进草稿 ✓ 检查一遍，没问题自己点 Publish", left ? "error" : "done");
}

(async () => {
  let job = null;
  for (let i = 0; i < 5 && !job; i++) {
    job = ((await chrome.runtime.sendMessage({ type: "claim" })) || {}).job;
    if (!job) await sleep(400);
  }
  if (!job) return;
  try {
    await run(job);
  } catch (e) {
    toast(`X 长文助手：${e.message || e}`, "error");
  }
})();
