import { describe, expect, it } from "vitest";
import { DEFAULT_PRODUCTION_API, resolveProductionApiBase } from "./apiBase";

describe("resolveProductionApiBase", () => {
  it("šalje API na Render kad je u buildu upisana adresa statične stranice", () => {
    expect(resolveProductionApiBase("https://mojput.com")).toBe(DEFAULT_PRODUCTION_API);
    expect(resolveProductionApiBase("https://www.mojput.com/")).toBe(DEFAULT_PRODUCTION_API);
    expect(resolveProductionApiBase("")).toBe(DEFAULT_PRODUCTION_API);
    expect(resolveProductionApiBase(undefined)).toBe(DEFAULT_PRODUCTION_API);
  });

  it("zadržava izričito postavljen URL API-ja", () => {
    expect(resolveProductionApiBase("https://mojput.onrender.com")).toBe("https://mojput.onrender.com");
    expect(resolveProductionApiBase("https://mojput.onrender.com/")).toBe("https://mojput.onrender.com");
  });
});
