import { requireRole } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { universityCreateSchema } from "@/lib/validation";

export async function GET() {
  try {
    await requireRole(["ADMIN"]);
    const list = await prisma.university.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { statistics: true, rawData: true },
        },
      },
    });
    return ok(list);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(["ADMIN"]);
    const body = await request.json();
    const { name, slug, country } = universityCreateSchema.parse(body);

    const university = await prisma.university.create({
      data: {
        name: name.trim(),
        slug: slug.trim().toLowerCase().replace(/\s+/g, "-"),
        country: country ?? null,
      },
    });
    return ok(university);
  } catch (error) {
    return handleApiError(error);
  }
}
