"use server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";

type State = { error: string; ok?: string };

function num(raw: FormDataEntryValue | null): number | null {
  if (raw === null) return null;
  const s = String(raw).trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export async function updateSettings(_p: State, fd: FormData): Promise<State> {
  const me = await getSessionUser();
  if (!me) return { error: "Not authenticated." };
  if (me.roleName !== "SUPERADMIN") return { error: "Only SUPERADMIN can change settings." };

  const baseTaxRate = num(fd.get("baseTaxRate"));
  const surchargeTaxRate = num(fd.get("surchargeTaxRate"));
  const thresholdMode = String(fd.get("thresholdMode") ?? "PER_EMPLOYEE");
  const thresholdValue = num(fd.get("thresholdValue"));

  if (baseTaxRate === null || baseTaxRate < 0 || baseTaxRate > 100)
    return { error: "Base tax rate must be 0–100." };
  if (surchargeTaxRate === null || surchargeTaxRate < 0 || surchargeTaxRate > 100)
    return { error: "Surcharge rate must be 0–100." };
  if (thresholdMode !== "PER_EMPLOYEE" && thresholdMode !== "GLOBAL")
    return { error: "Invalid threshold mode." };
  if (thresholdMode === "GLOBAL" && (thresholdValue === null || thresholdValue < 0))
    return { error: "Threshold value must be zero or positive." };

  await prisma.settings.upsert({
    where: { id: "singleton" },
    update: {
      baseTaxRate,
      surchargeTaxRate,
      thresholdMode,
      thresholdValue: thresholdValue ?? 250000,
    },
    create: {
      id: "singleton",
      baseTaxRate,
      surchargeTaxRate,
      thresholdMode,
      thresholdValue: thresholdValue ?? 250000,
    },
  });
  revalidatePath("/admin/settings");
  revalidatePath("/payroll");
  return { error: "", ok: "Settings saved." };
}