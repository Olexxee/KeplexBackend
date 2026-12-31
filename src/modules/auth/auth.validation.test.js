import test from "node:test";
import assert from "node:assert/strict";
import { changePasswordSchema } from "./auth.validation.js";

test("changePasswordSchema accepts a current password and an 8+ character new password", () => {
  const { error, value } = changePasswordSchema.validate({
    currentPassword: "old-pass",
    newPassword: "new-password-2026",
  });

  assert.equal(error, undefined);
  assert.deepEqual(value, {
    currentPassword: "old-pass",
    newPassword: "new-password-2026",
  });
});

test("changePasswordSchema rejects a missing current password", () => {
  const { error } = changePasswordSchema.validate({
    newPassword: "new-password-2026",
  });

  assert.ok(error);
});

test("changePasswordSchema rejects a missing new password", () => {
  const { error } = changePasswordSchema.validate({
    currentPassword: "old-pass",
  });

  assert.ok(error);
});

test("changePasswordSchema rejects a new password shorter than eight characters", () => {
  const { error } = changePasswordSchema.validate({
    currentPassword: "old-pass",
    newPassword: "short",
  });

  assert.ok(error);
});

test("changePasswordSchema rejects passwords longer than one hundred characters", () => {
  const { error } = changePasswordSchema.validate({
    currentPassword: "old-pass",
    newPassword: "x".repeat(101),
  });

  assert.ok(error);
});
