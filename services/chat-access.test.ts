import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Connection, Booking, User } from "@prisma/client";
import { canUsersMessage } from "./chat-access";
import { prisma } from "@/lib/prisma";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    connection: {
      findUnique: vi.fn(),
      findFirst: vi.fn()
    },
    booking: {
      findUnique: vi.fn()
    },
    user: {
      findUnique: vi.fn()
    }
  }
}));

describe("canUsersMessage", () => {
  beforeEach(() => {
    vi.mocked(prisma.connection.findUnique).mockReset();
    vi.mocked(prisma.connection.findFirst).mockReset();
    vi.mocked(prisma.booking.findUnique).mockReset();
    vi.mocked(prisma.user.findUnique).mockReset();
  });

  describe("via connectionId", () => {
    it("allows messaging when the connection is accepted and includes both users", async () => {
      vi.mocked(prisma.connection.findUnique).mockResolvedValue({
        requesterId: "u1",
        receiverId: "u2",
        status: "ACCEPTED"
      } as unknown as Connection);

      await expect(
        canUsersMessage({ senderId: "u1", receiverId: "u2", connectionId: "c1" })
      ).resolves.toBe(true);
    });

    it("denies messaging when the connection is not accepted", async () => {
      vi.mocked(prisma.connection.findUnique).mockResolvedValue({
        requesterId: "u1",
        receiverId: "u2",
        status: "PENDING"
      } as unknown as Connection);

      await expect(
        canUsersMessage({ senderId: "u1", receiverId: "u2", connectionId: "c1" })
      ).resolves.toBe(false);
    });

    it("denies messaging when neither sender nor receiver is part of the connection", async () => {
      vi.mocked(prisma.connection.findUnique).mockResolvedValue({
        requesterId: "u1",
        receiverId: "u2",
        status: "ACCEPTED"
      } as unknown as Connection);

      await expect(
        canUsersMessage({ senderId: "u3", receiverId: "u4", connectionId: "c1" })
      ).resolves.toBe(false);
    });

    it("denies messaging when the connection does not exist", async () => {
      vi.mocked(prisma.connection.findUnique).mockResolvedValue(null);

      await expect(
        canUsersMessage({ senderId: "u1", receiverId: "u2", connectionId: "missing" })
      ).resolves.toBe(false);
    });
  });

  describe("via bookingId", () => {
    it("allows messaging when both users are part of the booking", async () => {
      vi.mocked(prisma.booking.findUnique).mockResolvedValue({
        studentId: "student-1",
        mentorId: "mentor-1"
      } as unknown as Booking);

      await expect(
        canUsersMessage({ senderId: "student-1", receiverId: "mentor-1", bookingId: "b1" })
      ).resolves.toBe(true);
    });

    it("denies messaging when a user is not part of the booking", async () => {
      vi.mocked(prisma.booking.findUnique).mockResolvedValue({
        studentId: "student-1",
        mentorId: "mentor-1"
      } as unknown as Booking);

      await expect(
        canUsersMessage({ senderId: "student-1", receiverId: "someone-else", bookingId: "b1" })
      ).resolves.toBe(false);
    });

    it("denies messaging when the booking does not exist", async () => {
      vi.mocked(prisma.booking.findUnique).mockResolvedValue(null);

      await expect(
        canUsersMessage({ senderId: "student-1", receiverId: "mentor-1", bookingId: "missing" })
      ).resolves.toBe(false);
    });
  });

  describe("default connection-based access", () => {
    it("denies messaging yourself", async () => {
      await expect(canUsersMessage({ senderId: "u1", receiverId: "u1" })).resolves.toBe(false);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it("denies messaging when either user is inactive", async () => {
      vi.mocked(prisma.user.findUnique).mockImplementation((args) => {
        const id = (args as unknown as { where: { id: string } }).where.id;
        const result =
          id === "u1"
            ? { id: "u1", role: "STUDENT", isActive: false }
            : { id: "u2", role: "MENTOR", isActive: true };
        return Promise.resolve(result as unknown as User) as ReturnType<typeof prisma.user.findUnique>;
      });

      await expect(canUsersMessage({ senderId: "u1", receiverId: "u2" })).resolves.toBe(false);
    });

    it("allows messaging when both users are active and connected", async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ isActive: true } as unknown as User);
      vi.mocked(prisma.connection.findFirst).mockResolvedValue({ id: "c1" } as unknown as Connection);

      await expect(canUsersMessage({ senderId: "u1", receiverId: "u2" })).resolves.toBe(true);
    });

    it("denies messaging when both users are active but not connected", async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ isActive: true } as unknown as User);
      vi.mocked(prisma.connection.findFirst).mockResolvedValue(null);

      await expect(canUsersMessage({ senderId: "u1", receiverId: "u2" })).resolves.toBe(false);
    });
  });
});
