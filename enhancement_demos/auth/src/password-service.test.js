import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  PasswordService,
  PASSWORD_POLICY,
  randomToken,
  sha256Hex,
} from "./password-service.js";

describe("PASSWORD_POLICY", () => {
  it("rejects short passwords", () => {
    expect(PASSWORD_POLICY.test("Ab1").ok).toBe(false);
  });
  it("requires mixed case and a digit", () => {
    expect(PASSWORD_POLICY.test("alllowercase1").ok).toBe(false);
    expect(PASSWORD_POLICY.test("Sup3rSecret!").ok).toBe(true);
  });
});

describe("crypto helpers", () => {
  it("generates 64-hex-char (256-bit) tokens", () => {
    const t = randomToken();
    expect(t).toMatch(/^[0-9a-f]{64}$/);
  });
  it("produces stable sha256 hashes", async () => {
    expect(await sha256Hex("hello")).toBe(await sha256Hex("hello"));
    expect(await sha256Hex("hello")).not.toBe(await sha256Hex("world"));
  });
});

describe("PasswordService", () => {
  let mails;
  let clock;
  let service;

  beforeEach(() => {
    mails = [];
    clock = { t: 1_000_000 };
    service = new PasswordService({
      mailer: (m) => mails.push(m),
      now: () => clock.t,
    });
  });

  it("registers and verifies a password", async () => {
    await service.register("USER@Example.com", "Sup3rSecret!");
    expect(await service.verify("user@example.com", "Sup3rSecret!")).toBe(true);
    expect(await service.verify("user@example.com", "wrong-password1A")).toBe(false);
  });

  it("rejects weak passwords at registration", async () => {
    await expect(service.register("u@e.com", "weak")).rejects.toThrow(/at least/);
  });

  it("emails a reset token only for known accounts", async () => {
    await service.register("real@e.com", "Sup3rSecret!");
    await service.requestReset("real@e.com");
    await service.requestReset("ghost@e.com");
    expect(mails).toHaveLength(1);
    expect(mails[0].email).toBe("real@e.com");
  });

  it("does not leak account existence in the response", async () => {
    await service.register("real@e.com", "Sup3rSecret!");
    const a = await service.requestReset("real@e.com");
    const b = await service.requestReset("ghost@e.com");
    expect(a).toEqual(b);
  });

  it("stores only the hash of the token, never the raw token", async () => {
    await service.register("real@e.com", "Sup3rSecret!");
    await service.requestReset("real@e.com");
    const stored = service.resets.get("real@e.com");
    const rawToken = mails[0].token;
    expect(stored.tokenHash).not.toBe(rawToken);
    expect(stored.tokenHash).toBe(await sha256Hex(rawToken));
  });

  it("resets the password with a valid token (single use)", async () => {
    await service.register("real@e.com", "Sup3rSecret!");
    await service.requestReset("real@e.com");
    const token = mails[0].token;

    const res = await service.resetPassword("real@e.com", token, "BrandNew1Pass");
    expect(res.ok).toBe(true);
    expect(await service.verify("real@e.com", "BrandNew1Pass")).toBe(true);

    // token is single-use
    const again = await service.resetPassword("real@e.com", token, "Another1Pass");
    expect(again.ok).toBe(false);
  });

  it("rejects an incorrect token", async () => {
    await service.register("real@e.com", "Sup3rSecret!");
    await service.requestReset("real@e.com");
    const res = await service.resetPassword("real@e.com", "deadbeef", "BrandNew1Pass");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/invalid or expired/i);
  });

  it("rejects an expired token", async () => {
    await service.register("real@e.com", "Sup3rSecret!");
    await service.requestReset("real@e.com");
    const token = mails[0].token;
    clock.t += 16 * 60_000; // past the 15-min TTL
    const res = await service.resetPassword("real@e.com", token, "BrandNew1Pass");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/invalid or expired/i);
  });

  it("enforces the password policy on reset", async () => {
    await service.register("real@e.com", "Sup3rSecret!");
    await service.requestReset("real@e.com");
    const token = mails[0].token;
    const res = await service.resetPassword("real@e.com", token, "weak");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/at least|upper/i);
  });
});
