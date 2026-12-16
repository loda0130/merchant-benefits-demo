(() => {
  "use strict";

  const loopback = location.protocol === "http:" && ["localhost", "127.0.0.1"].includes(location.hostname);
  const publicDocs = !loopback && ["http:", "https:"].includes(location.protocol);
  if (!loopback && !publicDocs && location.protocol !== "file:") return;

  const slots = document.querySelectorAll("[data-prd]");
  if (!slots.length) return;

  const endpoint = new URL("../__prd", document.currentScript.src);
  const specs = publicSpecsUrl(new URL("../", document.currentScript.src));
  const imagesEndpoint = publicDocs
    ? new URL("references/prd-images/", specs)
    : new URL("../__prd-image/", document.currentScript.src);

  function publicSpecsUrl(root) {
    const owner = root.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
    if (!owner) return new URL("specs/", root);
    const repository = root.pathname.split("/")[1] || root.hostname;
    return new URL(`https://raw.githubusercontent.com/${owner}/${repository}/main/specs/`);
  }
  const startMessage = "请在项目目录运行 node serve.mjs，再从本地工作台打开说明PRD。";
  const maxImageSize = 4 * 1024 * 1024;
  const maxImages = 5;
  const extensions = new Map([["image/png", "png"], ["image/jpeg", "jpg"], ["image/webp", "webp"]]);
  const pending = new Map();
  let previewKey = "";
  let baseline = "";
  let revision;
  let busy = false;
  let warningAttached = false;
  const contextPane = loopback
    ? `<p class="prd-hint" id="prd-context-hint">用 Markdown 记录，可直接粘贴图片。关闭时保存。</p>
       <textarea class="prd-editor" rows="6" aria-labelledby="prd-context-title" aria-describedby="prd-context-hint" placeholder="填写需求背景、依赖和特别要注意的点" spellcheck="false"></textarea>`
    : `<p class="prd-hint" id="prd-context-hint">只读 · 已发布的需求背景</p>
       <pre class="prd-document prd-context-view" tabindex="0" aria-labelledby="prd-context-title" aria-describedby="prd-context-hint"></pre>`;

  const dialog = document.createElement("dialog");
  dialog.className = "prd-dialog";
  dialog.setAttribute("aria-labelledby", "prd-title");
  dialog.innerHTML = `
    <header class="dialog-heading prd-header">
      <h2 id="prd-title">说明PRD</h2>
      <button type="button" class="button button-text" data-prd-action="close" aria-label="关闭说明PRD">关闭</button>
    </header>
    <div class="prd-scroll" hidden>
      <section class="prd-section" aria-labelledby="prd-context-title">
        <h3 id="prd-context-title">需求背景与注意事项</h3>
        ${contextPane}
        <ul class="prd-images" aria-label="文中的图片" hidden></ul>
      </section>
      <section class="prd-section" aria-labelledby="prd-document-title">
        <h3 id="prd-document-title">AI 整理的需求文档</h3>
        ${loopback ? '<p class="prd-hint">首次业务实现验收后生成初版。阶段更新时可在 Codex 中发送「更新说明PRD」。</p>' : ""}
        <pre id="prd-document" class="prd-document" tabindex="0" aria-labelledby="prd-document-title"></pre>
      </section>
    </div>
    <footer hidden><p class="prd-message" role="status" aria-live="polite"></p></footer>
  `;
  document.body.append(dialog);

  const content = dialog.querySelector(".prd-scroll");
  const editor = dialog.querySelector(".prd-editor");
  const contextView = dialog.querySelector(".prd-context-view");
  const gallery = dialog.querySelector(".prd-images");
  const specification = dialog.querySelector("#prd-document");
  const message = dialog.querySelector(".prd-message");

  const viewer = document.createElement("dialog");
  viewer.className = "prd-viewer";
  viewer.setAttribute("aria-label", "查看需求图片");
  viewer.innerHTML = `
    <div class="prd-tools">
      <button type="button" class="button button-secondary" aria-label="缩小" data-scale="0.8">−</button>
      <output></output>
      <button type="button" class="button button-secondary" aria-label="放大" data-scale="1.25">＋</button>
      <button type="button" class="button button-secondary" data-scale="actual">原图</button>
      <button type="button" class="button button-secondary" data-scale="fit">适应窗口</button>
      <button type="button" class="button button-text" autofocus>关闭</button>
    </div>
    <div class="prd-canvas" tabindex="0" aria-label="滚轮缩放，拖动或使用方向键查看">
      <img draggable="false" referrerpolicy="no-referrer" alt="">
    </div>`;
  document.body.append(viewer);
  const canvas = viewer.querySelector(".prd-canvas");
  const photo = canvas.querySelector("img");
  const percent = viewer.querySelector("output");
  let scale = 1;
  let fitting = true;
  let drag;
  let triggerButton;
  let scrollPosition;

  function zoom(action, pointer) {
    if (!viewer.open || !photo.naturalWidth) return;
    const fit = Math.min(1, canvas.offsetWidth / photo.naturalWidth, canvas.offsetHeight / photo.naturalHeight);
    const area = canvas.getBoundingClientRect();
    const x = pointer?.clientX ?? area.left + canvas.clientWidth / 2;
    const y = pointer?.clientY ?? area.top + canvas.clientHeight / 2;
    const before = photo.getBoundingClientRect();
    fitting = action === "fit";
    scale = fitting ? fit : action === "actual" ? 1 : Math.max(fit, Math.min(4, scale * action));
    if (action !== "actual" && scale === fit) fitting = true;
    photo.style.width = `${photo.naturalWidth * scale}px`;
    const after = photo.getBoundingClientRect();
    if (!fitting && before.width && before.height) {
      canvas.scrollLeft += after.left + (x - before.left) * after.width / before.width - x;
      canvas.scrollTop += after.top + (y - before.top) * after.height / before.height - y;
    }
    percent.textContent = Number((scale * 100).toFixed(scale < 0.1 ? 1 : 0)) + "%";
    updatePan();
  }

  function updatePan() {
    canvas.classList.toggle("can-pan", canvas.scrollWidth > canvas.clientWidth || canvas.scrollHeight > canvas.clientHeight);
  }

  photo.onload = () => zoom("fit");
  photo.onerror = () => { photo.alt = "图片加载失败，请关闭后重试"; };
  new ResizeObserver(() => {
    if (!viewer.open) return;
    if (fitting) zoom("fit");
    else updatePan();
  }).observe(canvas);
  viewer.querySelector(".prd-tools").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.scale) zoom(button.dataset.scale);
    else viewer.close();
  });
  viewer.addEventListener("close", () => {
    if (viewer.open) return;
    triggerButton?.focus({ preventScroll: true });
    content.scrollTop = scrollPosition;
    drag = null;
    photo.removeAttribute("src");
    photo.style.width = "";
    percent.textContent = "";
    canvas.classList.remove("can-pan");
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, event);
  }, { passive: false });
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary || !canvas.classList.contains("can-pan")) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX + canvas.scrollLeft, y: event.clientY + canvas.scrollTop };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    canvas.scrollTo(drag.x - event.clientX, drag.y - event.clientY);
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });

  for (const slot of slots) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button-secondary prd-entry";
    button.textContent = "说明PRD";
    button.setAttribute("aria-haspopup", "dialog");
    slot.append(button);
    button.addEventListener("click", () => {
      content.hidden = true;
      dialog.showModal();
      if (loopback || publicDocs) void load();
      else report(startMessage, "error");
    });
  }

  function report(text, tone = "") {
    message.textContent = text;
    message.dataset.tone = tone;
    message.parentElement.hidden = !text;
  }

  function imageReferences() {
    const references = new Map();
    const pattern = /!\[((?:[^\]\\\n]|\\.)*)\]\(references\/prd-images\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(?:png|jpg|webp))\)/g;
    const markdown = editor ? editor.value : contextView.textContent;
    for (const [, alt, name] of markdown.matchAll(pattern)) {
      if (!references.has(name)) references.set(name, alt.replace(/\\([\\[\]])/g, "$1") || "截图");
    }
    return references;
  }

  function renderImages() {
    const references = [...imageReferences()];
    const nextKey = JSON.stringify(references);
    if (nextKey === previewKey) return;
    previewKey = nextKey;

    gallery.replaceChildren(...references.map(([name, alt]) => {
      const image = document.createElement("img");
      if (publicDocs) image.referrerPolicy = "no-referrer";
      image.src = pending.get(name)?.url ?? new URL(name, imagesEndpoint);
      image.alt = alt;
      image.loading = "lazy";
      const item = document.createElement("li");
      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "prd-thumbnail";
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.setAttribute("aria-label", "放大查看：" + alt);
      trigger.append(image, "放大查看");
      trigger.addEventListener("click", () => {
        triggerButton = trigger;
        scrollPosition = content.scrollTop;
        fitting = true;
        photo.alt = alt;
        viewer.showModal();
        photo.src = image.src;
      });
      item.append(trigger);
      return item;
    }));
    gallery.hidden = !references.length;
  }

  function warnBeforeUnload(event) {
    event.preventDefault();
    event.returnValue = "";
  }

  function syncDirty() {
    if (!editor) return;
    const dirty = editor.value !== baseline;
    if (dirty && !warningAttached) window.addEventListener("beforeunload", warnBeforeUnload);
    if (!dirty && warningAttached) window.removeEventListener("beforeunload", warnBeforeUnload);
    warningAttached = dirty;
  }

  function setBusy(value) {
    busy = value;
    if (editor) editor.readOnly = value;
    if (value) dialog.setAttribute("aria-busy", "true");
    else dialog.removeAttribute("aria-busy");
  }

  async function request(options) {
    const response = await fetch(endpoint, { mode: "same-origin", cache: "no-store", ...options });
    if (response.status === 404 || !response.headers.get("content-type")?.includes("application/json")) {
      throw new Error(startMessage);
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "项目 PRD 暂时无法访问。");
    return result;
  }

  async function load() {
    setBusy(true);
    report("正在读取项目 PRD…");
    try {
      const documents = publicDocs ? await readPublicPrd() : await request();
      if (editor) {
        editor.value = documents.context;
        baseline = editor.value;
      } else {
        contextView.textContent = documents.context;
      }
      revision = documents.revision;
      const prd = documents.prd.replace(/^<!-- pm-prd-summary: (?:pending|ready) -->[ \t]*(?:\r?\n){0,2}/m, "");
      specification.textContent = prd.trim() ? prd : "暂无 AI 整理的需求文档。";
      content.scrollTop = 0;
      content.hidden = false;
      renderImages();
      report("");
      if (editor) {
        editor.focus();
        editor.setSelectionRange(0, 0);
        editor.scrollTop = 0;
      }
    } catch (error) {
      report(`读取失败。${publicDocs ? "暂时无法读取公开仓库的说明PRD，请稍后重试。" :
        error instanceof TypeError ? startMessage : error.message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  async function readPublicPrd() {
    async function read(name) {
      const response = await fetch(new URL(name, specs), {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok || response.headers.get("content-type")?.includes("text/html")) {
        throw new Error("无法读取已发布的文档");
      }
      return response.text();
    }
    const [context, prd] = await Promise.all([read("PRD_CONTEXT.md"), read("PRD.md")]);
    return { context, prd };
  }

  function setDraft() {
    syncDirty();
    renderImages();
  }

  function pasteImages(event) {
    const files = [...(event.clipboardData?.files ?? [])];
    if (!files.length) return;
    event.preventDefault();
    if (busy) return;

    const links = [];
    const skipped = new Set();
    for (const file of files) {
      const extension = extensions.get(file.type);
      if (!extension || !file.size || file.size > maxImageSize) {
        skipped.add("可粘贴 PNG、JPG 或 WebP，单张不超过 4 MB。");
        continue;
      }
      if (pending.size >= maxImages) {
        skipped.add("一次最多粘贴 5 张。关闭保存后可继续添加。");
        break;
      }
      const name = `${crypto.randomUUID()}.${extension}`;
      pending.set(name, { file, url: URL.createObjectURL(file) });
      links.push(`![截图](references/prd-images/${name})`);
    }
    if (links.length) {
      const { selectionStart: start, selectionEnd: end, value } = editor;
      const prefix = start && value[start - 1] !== "\n" ? "\n" : "";
      const suffix = value[end] === "\n" ? "" : "\n";
      editor.setRangeText(`${prefix}${links.join("\n")}${suffix}`, start, end, "end");
      setDraft();
    }
    report([...skipped].join(" "), "error");
  }

  function encodeFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => resolve(reader.result.split(",", 2)[1]));
      reader.addEventListener("error", () => reject(new Error("有图片无法读取，请重新粘贴。")));
      reader.readAsDataURL(file);
    });
  }

  function close() {
    for (const { url } of pending.values()) URL.revokeObjectURL(url);
    pending.clear();
    previewKey = "";
    gallery.replaceChildren();
    gallery.hidden = true;
    syncDirty();
    report("");
    dialog.close();
  }

  async function saveAndClose() {
    if (busy) return;
    if (!editor) {
      close();
      return;
    }
    const context = editor.value;
    if (context === baseline) {
      close();
      return;
    }
    setBusy(true);
    report("正在保存需求背景…");
    try {
      const images = await Promise.all([...imageReferences().keys()]
        .filter((name) => pending.has(name))
        .map(async (name) => ({ name, data: await encodeFile(pending.get(name).file) })));
      await request({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context, revision, images }),
      });
      baseline = context;
      close();
    } catch (error) {
      report(`需求背景尚未保存，改动仍在当前页。${error.message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  editor?.addEventListener("input", setDraft);
  editor?.addEventListener("paste", pasteImages);
  dialog.querySelector('[data-prd-action="close"]').addEventListener("click", () => void saveAndClose());
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    void saveAndClose();
  });
})();
