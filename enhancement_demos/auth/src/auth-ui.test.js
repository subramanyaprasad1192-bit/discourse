import { describe, it, expect, beforeEach } from "vitest";
import { mountAuthUI } from "./auth-ui.js";
import { PasswordService } from "./password-service.js";

function setup() {
  const mails = [];
  const service = new PasswordService({ mailer: (m) => mails.push(m) });
  const root = document.createElement("div");
  document.body.appendChild(root);
  mountAuthUI(root, service);
  const $ = (id) => root.querySelector(`[data-testid="${id}"]`);
  return { root, service, mails, $ };
}

// Click handlers stash their in-flight promise on the button as `.pending`.
const settle = (btn) => btn.pending ?? Promise.resolve();

describe("auth UI", () => {
  let ctx;
  beforeEach(async () => {
    ctx = setup();
    await ctx.service.register("admin@example.com", "Sup3rSecret!");
  });

  it("renders both steps", () => {
    expect(ctx.$("forgot-submit")).toBeTruthy();
    expect(ctx.$("reset-submit")).toBeTruthy();
  });

  it("shows a neutral notice and reveals the reset step on request", async () => {
    ctx.$("forgot-email").value = "admin@example.com";
    ctx.$("forgot-submit").click();
    await settle(ctx.$("forgot-submit"));
    expect(ctx.$("forgot-notice").textContent).toMatch(/if that email exists/i);
    expect(ctx.root.querySelector('[data-step="reset"]').hidden).toBe(false);
    expect(ctx.mails).toHaveLength(1);
  });

  it("completes a full reset through the DOM", async () => {
    ctx.$("forgot-email").value = "admin@example.com";
    ctx.$("forgot-submit").click();
    await settle(ctx.$("forgot-submit"));
    const token = ctx.mails[0].token;

    ctx.$("reset-email").value = "admin@example.com";
    ctx.$("reset-token").value = token;
    ctx.$("reset-password").value = "BrandNew1Pass";
    ctx.$("reset-submit").click();
    await settle(ctx.$("reset-submit"));

    expect(ctx.$("reset-notice").dataset.ok).toBe("true");
    expect(await ctx.service.verify("admin@example.com", "BrandNew1Pass")).toBe(true);
  });

  it("surfaces an error for a bad token", async () => {
    ctx.$("reset-email").value = "admin@example.com";
    ctx.$("reset-token").value = "not-a-real-token";
    ctx.$("reset-password").value = "BrandNew1Pass";
    ctx.$("reset-submit").click();
    await settle(ctx.$("reset-submit"));
    expect(ctx.$("reset-notice").dataset.ok).toBe("false");
  });
});
