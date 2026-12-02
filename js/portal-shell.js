import { getStudentSession, signOutStudent } from "./auth.js";

export function renderPortalNav() {
  const targets = document.querySelectorAll("[data-student-nav]");
  if (!targets.length) return;

  const render = (authorized) => {
    targets.forEach((target) => {
      if (authorized) {
        target.innerHTML = `
          <a href="/my-internships" class="button button-green py-2.5 px-5">My Internships</a>
          <button type="button" data-sign-out class="button button-outline !border-[var(--line)] !text-[var(--ink)] py-2.5 px-4">Sign Out</button>`;
        target.querySelector("[data-sign-out]").addEventListener("click", async (event) => {
          event.currentTarget.disabled = true;
          try {
            await signOutStudent();
          } catch {
            event.currentTarget.disabled = false;
            event.currentTarget.textContent = "Sign out unavailable";
          }
        });
      } else {
        target.innerHTML = `<a href="/sign-in" class="button button-outline !border-[var(--line)] !text-[var(--ink)] py-2.5 px-4">My Internships</a>`;
      }
    });
  };

  getStudentSession().then(() => render(true)).catch(() => render(false));
}
