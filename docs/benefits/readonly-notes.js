// 本地继续使用母模板的可编辑入口。外部静态站点只读取同项目的已发布纪要。
(() => {
  if (!/^https?:$/.test(location.protocol) || ["localhost", "127.0.0.1"].includes(location.hostname))
    return;
  const root = new URL("../", document.currentScript.src);
  const owner = root.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
  const repo = root.pathname.split("/")[1] || root.hostname;
  const url = owner
    ? new URL(`https://raw.githubusercontent.com/${owner}/${repo}/main/specs/MEETING_NOTES.md`)
    : new URL("specs/MEETING_NOTES.md", root);
  for (const slot of document.querySelectorAll("[data-meeting-notes]")) {
    const box = document.createElement("dialog");
    box.className = "mn-dialog";
    box.setAttribute("aria-label", "会议纪要");
    box.innerHTML =
      '<header class="mn-header"><h2>会议纪要 · 只读</h2><button class="button button-text">关闭</button></header><div class="mn-scroll"></div>';
    box.querySelector("button").onclick = () => box.close();
    document.body.append(box);
    const body = box.querySelector(".mn-scroll");
    const button = document.createElement("button");
    button.className = "button button-secondary mn-entry";
    button.textContent = "会议纪要";
    slot.append(button);
    button.onclick = async () => {
      body.textContent = "正在读取…";
      box.showModal();
      try {
        const res = await fetch(url, { credentials: "omit", cache: "no-store" });
        if (!res.ok) throw Error();
        const { records } = MeetingNotesFile.parse(await res.text());
        body.replaceChildren();
        for (const memo of [false, true]) {
          const h = document.createElement("h3"),
            ol = document.createElement("ol");
          h.textContent = memo ? "业务备忘" : "Codex 修改事项";
          for (const entry of records.filter(
            (r) => !MeetingNotesFile.isDeleted(r) && MeetingNotesFile.isMemo(r) === memo,
          )) {
            const li = document.createElement("li");
            li.style.whiteSpace = "pre-wrap";
            li.style.overflowWrap = "anywhere";
            li.textContent = (memo ? "" : entry.status + " · ") + entry.opinion;
            ol.append(li);
          }
          if (!ol.children.length) ol.textContent = "暂无记录";
          body.append(h, ol);
        }
      } catch {
        body.textContent = "无法读取本项目已发布的会议纪要。";
      }
    };
  }
})();
