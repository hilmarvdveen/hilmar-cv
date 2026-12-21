import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), "src/app", path), "utf8");

describe("smooth scrolling and page changes", () => {
  it("tells Next.js to jump to the top of a new page instead of sliding there", () => {
    expect(read("globals.css")).toMatch(/scroll-behavior:\s*smooth/);
    expect(read("[locale]/layout.tsx")).toMatch(/<html[^>]*data-scroll-behavior="smooth"/);
  });
});
