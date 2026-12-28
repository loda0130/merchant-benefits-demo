(() => {
  const key = "merchant.benefits.theme";
  const root = document.documentElement;
  let theme = "original";
  try {
    if (localStorage.getItem(key) === "qianniu") theme = "qianniu";
  } catch {
    // Storage may be disabled in a private browser.
  }
  root.dataset.theme = theme;
  document.addEventListener("DOMContentLoaded", () => {
    const picker = document.getElementById("benefits-theme");
    picker.value = theme;
    picker.addEventListener("change", () => {
      root.dataset.theme = picker.value;
      try {
        localStorage.setItem(key, picker.value);
      } catch {
        // Keep the selection for the current page.
      }
    });
  });
})();
