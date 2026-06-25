// Framework-agnostic forgot/reset-password core.
//
// Security properties demonstrated:
//  - Passwords stored as PBKDF2-SHA256 hashes with a per-user random salt.
//  - Reset tokens are random 256-bit values; only their SHA-256 *hash* is
//    stored, so a leaked store can't be used to reset passwords.
//  - Tokens are single-use and expire (default 15 min).
//  - `requestReset` never reveals whether an email exists (anti-enumeration):
//    it always resolves the same way; the raw token is only delivered through
//    the injected `mailer` for a real account.
//  - Password policy enforced on reset.

const ENC = new TextEncoder();

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(cryptoImpl = crypto) {
  const bytes = new Uint8Array(32);
  cryptoImpl.getRandomValues(bytes);
  return toHex(bytes.buffer);
}

export async function sha256Hex(value, cryptoImpl = crypto) {
  const digest = await cryptoImpl.subtle.digest("SHA-256", ENC.encode(value));
  return toHex(digest);
}

export async function hashPassword(password, salt, cryptoImpl = crypto) {
  const keyMaterial = await cryptoImpl.subtle.importKey(
    "raw",
    ENC.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await cryptoImpl.subtle.deriveBits(
    { name: "PBKDF2", salt: ENC.encode(salt), iterations: 100_000, hash: "SHA-256" },
    keyMaterial,
    256,
  );
  return toHex(bits);
}

export const PASSWORD_POLICY = {
  minLength: 10,
  test(password) {
    if (typeof password !== "string" || password.length < this.minLength) {
      return { ok: false, error: `Password must be at least ${this.minLength} characters.` };
    }
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      return { ok: false, error: "Password needs upper, lower, and a number." };
    }
    return { ok: true };
  },
};

export class PasswordService {
  // mailer: ({ email, token }) => void   — receives the raw reset token.
  // now:    () => epoch-ms               — injectable clock for tests.
  constructor({ mailer, now = () => Date.now(), cryptoImpl = crypto, ttlMs = 15 * 60_000 } = {}) {
    this.users = new Map(); // email -> { salt, hash }
    this.resets = new Map(); // email -> { tokenHash, expiresAt }
    this.mailer = mailer ?? (() => {});
    this.now = now;
    this.crypto = cryptoImpl;
    this.ttlMs = ttlMs;
  }

  async register(email, password) {
    const policy = PASSWORD_POLICY.test(password);
    if (!policy.ok) throw new Error(policy.error);
    const salt = randomToken(this.crypto).slice(0, 32);
    const hash = await hashPassword(password, salt, this.crypto);
    this.users.set(email.toLowerCase(), { salt, hash });
  }

  async verify(email, password) {
    const user = this.users.get(email.toLowerCase());
    if (!user) return false;
    const hash = await hashPassword(password, user.salt, this.crypto);
    return hash === user.hash;
  }

  // Always resolves identically (anti-enumeration). Emails a token only when
  // the account exists.
  async requestReset(email) {
    const key = email.toLowerCase();
    if (this.users.has(key)) {
      const token = randomToken(this.crypto);
      const tokenHash = await sha256Hex(token, this.crypto);
      this.resets.set(key, { tokenHash, expiresAt: this.now() + this.ttlMs });
      this.mailer({ email: key, token });
    }
    return { ok: true, message: "If that email exists, a reset link has been sent." };
  }

  async resetPassword(email, token, newPassword) {
    const key = email.toLowerCase();
    const record = this.resets.get(key);
    if (!record) return { ok: false, error: "Invalid or expired reset token." };
    if (this.now() > record.expiresAt) {
      this.resets.delete(key);
      return { ok: false, error: "Invalid or expired reset token." };
    }
    const tokenHash = await sha256Hex(token, this.crypto);
    if (tokenHash !== record.tokenHash) {
      return { ok: false, error: "Invalid or expired reset token." };
    }
    const policy = PASSWORD_POLICY.test(newPassword);
    if (!policy.ok) return { ok: false, error: policy.error };

    const salt = randomToken(this.crypto).slice(0, 32);
    const hash = await hashPassword(newPassword, salt, this.crypto);
    this.users.set(key, { salt, hash });
    this.resets.delete(key); // single-use
    return { ok: true, message: "Password has been reset." };
  }
}
