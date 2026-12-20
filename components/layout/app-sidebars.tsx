import { getCurrentDbUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SidebarNavClient } from "@/components/layout/sidebar-nav-client";

export async function AppSidebarLeft() {
  const currentUser = await getCurrentDbUser();
  const [joinedChannels, studentProfile, mentorProfile] = currentUser
    ? await Promise.all([
        prisma.channelMember.findMany({
          where: { userId: currentUser.id },
          include: {
            channel: {
              select: { id: true, name: true, slug: true }
            }
          },
          orderBy: { createdAt: "desc" },
          take: 6
        }),
        prisma.studentProfile.findUnique({ where: { userId: currentUser.id }, select: { fullName: true } }),
        prisma.mentorProfile.findUnique({ where: { userId: currentUser.id }, select: { fullName: true } })
      ])
    : [[], null, null];

  const viewer = currentUser
    ? {
        name: studentProfile?.fullName || mentorProfile?.fullName || currentUser.email.split("@")[0],
        role: currentUser.role,
        imageUrl: currentUser.imageUrl,
        profileSlug: currentUser.profileSlug
      }
    : null;

  return <SidebarNavClient joinedChannels={joinedChannels} viewer={viewer} />;
}
