import { logFailure } from "@/lib/log-failure";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deleteImagesIfUnused } from "@/lib/delete-unused-images";
import { requireAuth } from "@/lib/auth-utils";

// PATCH /api/users/[id] - Update user profile
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    // Users can only update their own profile
    if (user.id !== id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const { firstName, lastName, bio, avatarUrl } = body;

    // First name can't be cleared — it's the fallback source for initials
    // and "Hosted by" display. Last name has no such dependency and stays
    // freely editable/clearable.
    if (firstName !== undefined && !firstName.trim()) {
      return NextResponse.json(
        { error: "First name is required" },
        { status: 400 }
      );
    }

    const data: Record<string, any> = {};
    if (firstName !== undefined) data.firstName = firstName;
    if (lastName !== undefined) data.lastName = lastName;
    if (bio !== undefined) data.bio = bio;
    if (avatarUrl !== undefined) data.avatarUrl = avatarUrl;

    // Sync the name field from firstName + lastName
    if (firstName !== undefined || lastName !== undefined) {
      const currentUser = await prisma.user.findUnique({
        where: { id },
        select: { firstName: true, lastName: true },
      });
      const newFirst =
        firstName !== undefined ? firstName : currentUser?.firstName || "";
      const newLast =
        lastName !== undefined ? lastName : currentUser?.lastName || "";
      data.name = [newFirst, newLast].filter(Boolean).join(" ") || null;
    }

    const previousAvatar =
      avatarUrl !== undefined
        ? (
            await prisma.user.findUnique({
              where: { id },
              select: { avatarUrl: true },
            })
          )?.avatarUrl
        : null;

    const updated = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        name: true,
        bio: true,
        avatarUrl: true,
      },
    });

    if (previousAvatar && previousAvatar !== updated.avatarUrl) {
      deleteImagesIfUnused(previousAvatar);
    }

    return NextResponse.json({ user: updated });
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error updating user profile:", error);
    return NextResponse.json(
      { error: "An error occurred while updating profile" },
      { status: 500 }
    );
  }
}
