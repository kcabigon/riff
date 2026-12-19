import { readFile } from "node:fs/promises";
import path from "node:path";
import { hasAdminAccess } from "@/lib/admin-access";
import { requireAuth } from "@/lib/auth-utils";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> }
) {
  const user = await requireAuth().catch(() => null);
  const { file } = await params;
  if (
    !hasAdminAccess(user?.email) ||
    !/^(mobile)?(kyle|chris|jarric|derek)(-2)?\.webp$/.test(file)
  )
    return new Response(null, { status: 404 });
  const data = await readFile(
    path.join(process.cwd(), "src/app/admin/rewind/shots", file)
  );
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
    },
  });
}
