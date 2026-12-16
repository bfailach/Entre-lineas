import { describe, expect, it } from "vitest";
import { countdownParts } from "@/components/layout/Countdown";

describe("promotion countdown", () => {
  it("splits time into padded days, hours, minutes and seconds", () => {
    const ms = ((8 * 24 + 13) * 3600 + 5 * 60 + 7) * 1000 + 999;
    expect(countdownParts(ms)).toEqual(["08", "13", "05", "07"]);
  });
  it("stops at zero once the promotion has ended", () => {
    expect(countdownParts(-5000)).toEqual(["00", "00", "00", "00"]);
  });
});
