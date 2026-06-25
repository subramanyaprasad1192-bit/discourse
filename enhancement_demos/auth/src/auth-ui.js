// Minimal framework-free DOM UI wiring for the forgot/reset password flow.
// Exported as a factory so it can be mounted into any element and unit-tested
// against jsdom.
import { PasswordService } from "./password-service.js";

export function mountAuthUI(root, service) {
  root.innerHTML = `
    <div class="card">
      <h1>Account recovery</h1>

      <section data-step="request">
        <h2>Forgot your password?</h2>
        <label>Email <input type="email" data-testid="forgot-email" /></label>
        <button data-testid="forgot-submit">Send reset link</button>
        <p class="notice" data-testid="forgot-notice"></p>
      </section>

      <section data-step="reset" hidden>
        <h2>Reset password</h2>
        <label>Email <input type="email" data-testid="reset-email" /></label>
        <label>Token <input type="text" data-testid="reset-token" /></label>
        <label>New password <input type="password" data-testid="reset-password" /></label>
        <button data-testid="reset-submit">Set new password</button>
        <p class="notice" data-testid="reset-notice"></p>
      </section>
    </div>
  `;

  const $ = (sel) => root.querySelector(`[data-testid="${sel}"]`);

  const forgotBtn = $("forgot-submit");
  forgotBtn.addEventListener("click", () => {
    // Expose the in-flight promise so callers/tests can await completion.
    forgotBtn.pending = (async () => {
      const res = await service.requestReset($("forgot-email").value.trim());
      $("forgot-notice").textContent = res.message;
      root.querySelector('[data-step="reset"]').hidden = false;
    })();
  });

  const resetBtn = $("reset-submit");
  resetBtn.addEventListener("click", () => {
    resetBtn.pending = (async () => {
      const res = await service.resetPassword(
        $("reset-email").value.trim(),
        $("reset-token").value.trim(),
        $("reset-password").value,
      );
      const notice = $("reset-notice");
      notice.textContent = res.ok ? res.message : res.error;
      notice.dataset.ok = String(res.ok);
    })();
  });

  return { service };
}

// Convenience builder used by the live demo page.
export function createDemoService(onMail) {
  return new PasswordService({ mailer: onMail });
}
