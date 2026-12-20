import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Booking } from "@prisma/client";
import { calculateBookingAmounts, assertMentorAvailable } from "./booking";
import { prisma } from "@/lib/prisma";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    booking: {
      findFirst: vi.fn()
    }
  }
}));

describe("calculateBookingAmounts", () => {
  it("uses the full hourly rate for a 60-minute session", () => {
    const result = calculateBookingAmounts(60, 10000);
    expect(result).toEqual({
      totalAmountCents: 10000,
      platformFeeCents: 1500,
      mentorPayoutCents: 8500
    });
  });

  it("halves the hourly rate for a 30-minute session", () => {
    const result = calculateBookingAmounts(30, 10000);
    expect(result).toEqual({
      totalAmountCents: 5000,
      platformFeeCents: 750,
      mentorPayoutCents: 4250
    });
  });

  it("keeps platform fee and mentor payout summing to the total", () => {
    const result = calculateBookingAmounts(30, 9999);
    expect(result.platformFeeCents + result.mentorPayoutCents).toBe(result.totalAmountCents);
  });
});

describe("assertMentorAvailable", () => {
  beforeEach(() => {
    vi.mocked(prisma.booking.findFirst).mockReset();
  });

  it("resolves when no overlapping booking exists", async () => {
    vi.mocked(prisma.booking.findFirst).mockResolvedValue(null);

    await expect(
      assertMentorAvailable("mentor-1", new Date("2026-08-01T10:00:00Z"), new Date("2026-08-01T11:00:00Z"))
    ).resolves.toBeUndefined();
  });

  it("throws when an overlapping booking exists", async () => {
    vi.mocked(prisma.booking.findFirst).mockResolvedValue({ id: "existing" } as unknown as Booking);

    await expect(
      assertMentorAvailable("mentor-1", new Date("2026-08-01T10:00:00Z"), new Date("2026-08-01T11:00:00Z"))
    ).rejects.toThrow("no longer available");
  });

  it("only considers UPCOMING and COMPLETED bookings for the given mentor", async () => {
    vi.mocked(prisma.booking.findFirst).mockResolvedValue(null);

    await assertMentorAvailable("mentor-1", new Date("2026-08-01T10:00:00Z"), new Date("2026-08-01T11:00:00Z"));

    expect(prisma.booking.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          mentorId: "mentor-1",
          status: { in: ["UPCOMING", "COMPLETED"] }
        })
      })
    );
  });
});
