"use client";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AdminData } from "@/lib/types";
import { mutate } from "./shared";
import { DashboardPanel } from "./dashboard-panel";
import { BankPanel } from "./bank-panel";
import { BlueprintPanel } from "./blueprint-panel";
import { ExecutionPanel } from "./execution-panel";
import { AnalysisPanel } from "./analysis-panel";
import { MonitoringPanel } from "./monitoring-panel";
import { UserManagementPanel } from "./user-management-panel";
const titles: Record<string, [string, string]> = {
  dashboard: [
    "Dashboard",
    "Ringkasan peserta, asesmen, jadwal, hasil, dan aktivitas administrasi.",
  ],
  "bank-soal": [
    "Bank Soal",
    "Kelola klasifikasi, validasi, media, dan parameter soal A-CAT.",
  ],
  "paket-ujian": [
    "Manajemen Paket Ujian",
    "Susun komposisi bank soal dan konfigurasi adaptive testing.",
  ],
  "manajemen-ujian": [
    "Manajemen Ujian",
    "Atur pelaksanaan, jadwal, peserta otomatis, dan akses ujian.",
  ],
  "analisis-hasil": [
    "Analisis Hasil",
    "Evaluasi performa peserta, asesmen, kualitas item, dan publikasi hasil.",
  ],
  pengawasan: [
    "Monitoring dan Pengawasan",
    "Pilih sesi ujian untuk memantau peserta dan melakukan tindakan pengawasan.",
  ],
  "user-management": [
    "User Management",
    "Atur hak akses menu berdasarkan role SSO dan tinjau audit trail.",
  ],
};
export function AdminWorkspace({
  module,
  initial,
}: {
  module: string;
  initial: AdminData;
}) {
  const [data, setData] = useState(initial),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const reload = useCallback(async () => {
    const response = await fetch(
      `/api/demo/admin/data?menu=${encodeURIComponent(module)}`,
      { cache: "no-store" },
    );
    const value = await response.json();
    if (!response.ok) throw new Error(value.error ?? "Gagal memuat data");
    setData(value);
    setError("");
  }, [module]);
  useEffect(() => {
    void reload().catch((e) => setError(e.message));
    if (!["dashboard", "pengawasan"].includes(module)) return;
    const timer = setInterval(
      () => void reload().catch((e) => setError(e.message)),
      10000,
    );
    return () => clearInterval(timer);
  }, [reload, module]);
  async function run(resource: string, payload: unknown) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await mutate(resource, payload);
      await reload();
      setNotice("Data berhasil diproses.");
      return result;
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-[1500px] space-y-6 p-4 py-7 md:p-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
            A-CAT Intelligence / Administrator
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
            {titles[module][0]}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {titles[module][1]}
          </p>
        </div>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            void reload()
              .then(() => setError(""))
              .catch((e) => setError(e.message))
          }
        >
          <RefreshCw className={busy ? "animate-spin" : ""} />
          Perbarui
        </Button>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {notice}
        </p>
      )}
      {module === "dashboard" && <DashboardPanel data={data} />}
      {module === "bank-soal" && <BankPanel data={data} run={run} />}
      {module === "paket-ujian" && <BlueprintPanel data={data} run={run} />}
      {module === "manajemen-ujian" && (
        <ExecutionPanel data={data} run={run} reload={reload} />
      )}
      {module === "analisis-hasil" && <AnalysisPanel data={data} run={run} />}
      {module === "pengawasan" && <MonitoringPanel data={data} run={run} />}
      {module === "user-management" && (
        <UserManagementPanel refreshedAt={data.updatedAt} />
      )}
    </main>
  );
}
