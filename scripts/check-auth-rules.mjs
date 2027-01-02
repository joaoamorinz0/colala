// Confere as regras de apelido e de redirecionamento.
// Uso: node --experimental-strip-types scripts/check-auth-rules.mjs
import assert from "node:assert/strict";
import { safeRedirectPath } from "../src/lib/auth-redirect.ts";
import {
  isGeneratedUsername,
  normalizeUsername,
  usernameProblem,
} from "../src/lib/username.ts";

for (const bad of [
  null,
  "",
  "discover",
  "@evil.com",
  ".evil.com",
  "//evil.com",
  "/\\evil.com",
  "/\t/evil.com",
  "https://evil.com",
  "javascript:alert(1)",
])
  assert.equal(safeRedirectPath(bad), "/discover", `redirect: ${bad}`);
assert.equal(safeRedirectPath("/curadoria/x?a=1#b"), "/curadoria/x?a=1#b");
// "/.//evil.com" normaliza para "//evil.com": não pode escapar do site.
assert.ok(!safeRedirectPath("/.//evil.com").startsWith("//"));

assert.equal(normalizeUsername(" @Joao.Silva "), "joao.silva");
for (const ok of ["joao.silva", "ana", "a_b", "x".repeat(30)])
  assert.equal(usernameProblem(ok), null, ok);
for (const bad of [
  "ab",
  "x".repeat(31),
  "joão",
  "a b c",
  "a-b-c",
  ".ana",
  "ana.",
  "a..b",
])
  assert.ok(usernameProblem(bad), bad);

const id = "12345678-90ab-cdef-1234-567890abcdef";
assert.ok(isGeneratedUsername("user_1234567890ab", id));
assert.ok(isGeneratedUsername("maria-12345678", id));
assert.ok(!isGeneratedUsername("maria", id));
console.log("ok: regras de apelido e redirecionamento");
