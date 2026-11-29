"use server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";

type State = { error: string; ok?: string };

function parseNum(raw: FormDataEntryValue | null): number | null {
  if (raw === null) return null;
  const s = String(raw).trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export async function updateStatusConfig(_p: State, fd: FormData): Promise<State> {
  const me = await getSessionUser();
  if (!me) return { error: "Not authenticated." };
  if (me.roleName !== "SUPERADMIN") return { error: "Only SUPERADMIN can change status configs." };

  const value = String(fd.get("value") ?? "");
  const autoDtrHours = parseNum(fd.get("autoDtrHours"));
  const label = String(fd.get("label") ?? "").trim();

  if (!value) return { error: "Missing status." };
  if (!label) return { error: "Label required." };
  if (autoDtrHours !== null && (autoDtrHours < 0 || autoDtrHours > 24))
    return { error: "Hours must be between 0 and 24." };

  await prisma.attendanceStatusConfig.update({
    where: { value },
    data: { autoDtrHours, label },
  });
  revalidatePath("/admin/settings");
  revalidatePath("/payroll");
  revalidatePath("/payroll/batch");
  return { error: "", ok: `Updated "${value}".` };
}