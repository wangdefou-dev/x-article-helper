# X 长文助手

一个 Chrome 扩展：在文章页点一下「发到 X 长文」，它会打开 X 长文编辑器，自动填好**标题、封面、正文（小标题、链接）和正文配图**，停在草稿。不会替你发布。

X 长文编辑器不能直接粘贴带图片的内容，图片得一张张手动插。这个扩展把这一步也自动做了。

## 安装

1. 下载本仓库（或 Releases 里的 zip），解压
2. Chrome 打开 `chrome://extensions`，打开右上角的「开发者模式」
3. 点「加载已解压的扩展程序」，选 `extension` 文件夹

需要在这个 Chrome 里登录 X，且账号有长文权限。

装好后，**已经打开的文章页要刷新一次**才能用。扩展每分钟检查一次文件夹里的版本号，更新了代码会自己重新加载，不用手动去 chrome://extensions 点刷新。点了以后会切到 X 标签页，右上角有进度面板，每一步打勾，做完停在草稿。

## 怎么让自己的页面也能用

扩展默认只在 `manifest.json` 里列出的域名生效，把你自己的域名加进 `content_scripts[0].matches` 就行。

页面里放一段 JSON，告诉扩展要发什么：

```html
<script type="application/json" id="x-article">
{
  "title": "文章标题",
  "html": "<p>第一段</p><p>[[IMG00]]</p><h2>小标题</h2><p>带<a href=\"https://example.com\">链接</a>的段落</p>",
  "cover": "cover.jpg",
  "images": [{ "src": "photo.jpg", "caption": "可选图注" }]
}
</script>
```

- `html` 里用 `[[IMG00]]`、`[[IMG01]]`……单独一段占位，按顺序对应 `images`
- `cover`、`images[].src` 是相对当前页面的图片地址，只收 jpg / png / webp
- 编号列表请写成普通段落（`<p>1、…</p>`），X 编辑器对 `<ul>` 的处理不稳定

然后让页面发一条消息，扩展就开始干活：

```js
if (document.documentElement.dataset.xArticleHelper) {
  window.postMessage({ type: "x-article-helper:send" }, "*");
}
```

扩展会把进度通过 `x-article-helper:state` 消息回传给页面（`busy` / `done` / `error`）。

## 原理

- `extension/source.js`：文章页一侧，读 `#x-article`，把图片下载下来转成 dataURL 交给后台
- `extension/bg.js`：开一个 X 长文编辑器标签页，稿子先存在 `chrome.storage.session`
- `extension/x.js`：X 一侧，点 Write 新建草稿 → 填标题 → 传封面 → 合成粘贴事件贴入正文 → 依次选中占位文字、删除，再把图片塞进插图入口，图片就落在占位的位置

X 改版可能让它失效。出问题先看 `x.js` 里这几处：找 Write 按钮、`.x-article-editor`、页面上的三个 file input（第一个是封面，带 video 的是正文插图）。

## 许可

MIT © 得否
