const year = document.querySelector("#year");
const form = document.querySelector("#contact-form");
const formStatus = document.querySelector("#form-status");
const successMessage = document.querySelector("#success-message");
const menuToggle = document.querySelector("#menu-toggle");
const mobileNav = document.querySelector("#mobile-nav");

if (year) year.textContent = new Date().getFullYear();

function closeMenu({ restoreFocus = false } = {}) {
  if (!menuToggle || !mobileNav) return;
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Open navigation");
  mobileNav.hidden = true;
  if (restoreFocus) menuToggle.focus();
}

menuToggle?.addEventListener("click", () => {
  const open = menuToggle.getAttribute("aria-expanded") !== "true";
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  mobileNav.hidden = !open;
});

mobileNav?.addEventListener("click", (event) => {
  if (event.target.closest("a")) closeMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menuToggle?.getAttribute("aria-expanded") === "true") {
    closeMenu({ restoreFocus: true });
  }
});

const desktopViewport = window.matchMedia("(min-width: 801px)");
desktopViewport.addEventListener("change", (event) => {
  if (event.matches) closeMenu();
});

let submitting = false;

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting || !form.reportValidity()) return;

  const submitButton = form.querySelector("button[type='submit']");
  const payload = Object.fromEntries(new FormData(form).entries());
  submitting = true;
  submitButton.disabled = true;
  form.setAttribute("aria-busy", "true");
  formStatus.textContent = "Sending your message…";

  try {
    const response = await fetch(form.dataset.endpoint || form.action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Your message could not be sent.");

    formStatus.textContent = "";
    form.hidden = true;
    successMessage.hidden = false;
    successMessage.focus();
  } catch {
    formStatus.textContent = "Your message couldn’t be sent. Please try again or email tc@tommasocorciulo.com directly.";
  } finally {
    submitting = false;
    submitButton.disabled = false;
    form.removeAttribute("aria-busy");
  }
});

document.querySelector("#send-another")?.addEventListener("click", () => {
  form.reset();
  successMessage.hidden = true;
  form.hidden = false;
  formStatus.textContent = "";
  form.querySelector("input").focus();
});
