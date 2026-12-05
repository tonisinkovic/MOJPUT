const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { isAdminEmail } = require("./adminEmails.cjs");

describe("admin emails", () => {
  const previous = process.env.ADMIN_EMAILS;
  const previousSingle = process.env.ADMIN_EMAIL;

  afterEach(() => {
    if (previous === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = previous;
    if (previousSingle === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = previousSingle;
  });

  it("iperija82@gmail.com je admin i uz tuđi ADMIN_EMAILS", () => {
    process.env.ADMIN_EMAILS = "netko@example.com";
    assert.equal(isAdminEmail("iperija82@gmail.com"), true);
    assert.equal(isAdminEmail("IPERIJA82@gmail.com"), true);
    assert.equal(isAdminEmail("mojputhr@gmail.com"), true);
    assert.equal(isAdminEmail("netko@example.com"), true);
    assert.equal(isAdminEmail("obicni@example.com"), false);
  });
});
