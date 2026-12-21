"use client";
import { useState } from "react";
import type { AdminData, TestPackage } from "@/lib/types";
import { defaultAdaptive } from "@/lib/adaptive";
import { Button } from "@/components/ui/button";
import { at, Field, fieldClass, Modal, Pager, Pill } from "./shared";
import { DataTable, type RunAction } from "./workspace-ui";
export function BlueprintPanel({
  data,
  run,
}: {
  data: AdminData;
  run: RunAction;
}) {
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [edit, setEdit] = useState<TestPackage | null | undefined>();
  const rows = (data.blueprints ?? []).filter(
    (b) =>
      `${b.code} ${b.title} ${b.assessmentType}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!status || b.status === status),
  );
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / 10)));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3 rounded-xl border bg-card p-4">
        <input
          aria-label="Cari paket"
          className={`${fieldClass} min-w-48 flex-1`}
          placeholder="Cari kode atau nama paket"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Status paket"
          className={`${fieldClass} sm:w-auto`}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Semua status</option>
          {["draft", "active", "archived"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <Button onClick={() => setEdit(null)}>Buat Paket Ujian</Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Paket mengatur bank soal dan metode pengujian. Jadwal, peserta, dan
        token ditetapkan melalui Manajemen Ujian.
      </p>
      <DataTable
        heads={[
          "Kode paket",
          "Nama paket",
          "Jenis asesmen",
          "Jumlah / target soal",
          "Durasi",
          "Status",
          "Dibuat",
          "Aksi",
        ]}
        rows={rows.slice((current - 1) * 10, current * 10).map((b) => [
          b.code,
          <div key="t">
            <p className="font-semibold">{b.title}</p>
            <p className="text-xs text-muted-foreground">{b.level}</p>
          </div>,
          b.assessmentType,
          b.adaptive.enabled
            ? `${b.adaptive.minQuestions}–${b.adaptive.maxQuestions} adaptif / ${b.questionIds.length} bank`
            : `${b.questionIds.length} soal`,
          `${b.durationMinutes} menit`,
          <Pill key="s" tone={b.status === "active" ? "good" : "neutral"}>
            {b.status}
          </Pill>,
          at(b.createdAt),
          <Button key="e" variant="outline" onClick={() => setEdit(b)}>
            Detail / Edit
          </Button>,
        ])}
      />
      <Pager count={rows.length} page={current} onChange={setPage} />
      {edit !== undefined && (
        <BlueprintEditor
          data={data}
          initial={edit ?? undefined}
          run={run}
          close={() => setEdit(undefined)}
        />
      )}
    </div>
  );
}
function BlueprintEditor({
  data,
  initial,
  run,
  close,
}: {
  data: AdminData;
  initial?: TestPackage;
  run: RunAction;
  close: () => void;
}) {
  const [b, setB] = useState<TestPackage>(
    initial ?? {
      id: crypto.randomUUID(),
      code: `PKT-${Date.now().toString().slice(-6)}`,
      title: "",
      description: "",
      assessmentType: "Uji Kompetensi",
      level: "Ahli Pertama",
      durationMinutes: 90,
      passingGrade: 0,
      instructions: "",
      terms: "",
      questionIds: [],
      status: "draft",
      adaptive: { ...defaultAdaptive },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  );
  const [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [composition, setComposition] = useState<Record<string, number>>({});
  const categories = [
    ...new Set(
      data.questions.filter((q) => q.status === "aktif").map((q) => q.category),
    ),
  ];
  const selected = data.questions.filter((q) => b.questionIds.includes(q.id));
  function compose() {
    const ids: string[] = [];
    for (const category of categories)
      for (const difficulty of ["mudah", "sedang", "sulit"]) {
        const count = composition[`${category}:${difficulty}`] ?? 0;
        const pool = data.questions.filter(
          (q) =>
            q.status === "aktif" &&
            q.category === category &&
            q.difficulty === difficulty &&
            (!b.adaptive.enabled || (q.mode === "binary" && q.irt)),
        );
        if (pool.length < count) {
          setError(
            `${category} ${difficulty}: hanya tersedia ${pool.length} soal valid`,
          );
          return;
        }
        ids.push(...pool.slice(0, count).map((q) => q.id));
      }
    setError("");
    setB({
      ...b,
      questionIds: ids,
      passingGrade: Math.min(b.passingGrade, ids.length * 5),
    });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await run("blueprints", { data: b, create: !initial });
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={initial ? "Pengaturan Paket Ujian" : "Buat Paket Ujian"}
      close={close}
    >
      <form className="space-y-6" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["code", "Kode paket"],
              ["title", "Nama paket"],
              ["assessmentType", "Jenis asesmen"],
              ["level", "Jenjang jabatan"],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                required
                className={fieldClass}
                value={b[key]}
                onChange={(e) => setB({ ...b, [key]: e.target.value })}
              />
            </Field>
          ))}
          <Field label="Durasi (menit)">
            <input
              className={fieldClass}
              type="number"
              min={1}
              max={480}
              required
              value={b.durationMinutes}
              onChange={(e) =>
                setB({ ...b, durationMinutes: Number(e.target.value) })
              }
            />
          </Field>
          <Field label={`Passing grade (maks. ${selected.length * 5})`}>
            <input
              className={fieldClass}
              type="number"
              min={0}
              max={selected.length * 5}
              required
              value={b.passingGrade}
              onChange={(e) =>
                setB({ ...b, passingGrade: Number(e.target.value) })
              }
            />
          </Field>
          <Field label="Minimum soal">
            <input
              type="number"
              min={1}
              max={500}
              required
              className={fieldClass}
              value={b.adaptive.minQuestions}
              onChange={(e) =>
                setB({
                  ...b,
                  adaptive: {
                    ...b.adaptive,
                    minQuestions: Number(e.target.value),
                  },
                })
              }
            />
          </Field>
          <Field label="Maksimum soal">
            <input
              type="number"
              min={b.adaptive.minQuestions}
              max={500}
              required
              className={fieldClass}
              value={b.adaptive.maxQuestions}
              onChange={(e) =>
                setB({
                  ...b,
                  adaptive: {
                    ...b.adaptive,
                    maxQuestions: Number(e.target.value),
                  },
                })
              }
            />
          </Field>
        </div>
        {(
          [
            ["description", "Deskripsi paket"],
            ["instructions", "Instruksi ujian"],
            ["terms", "Ketentuan pelaksanaan"],
          ] as const
        ).map(([key, label]) => (
          <Field key={key} label={label}>
            <textarea
              className={fieldClass}
              rows={2}
              value={b[key]}
              onChange={(e) => setB({ ...b, [key]: e.target.value })}
            />
          </Field>
        ))}
        <section className="space-y-4 rounded-xl border p-4">
          <h3 className="font-bold">Konfigurasi Adaptive Testing</h3>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              role="switch"
              aria-checked={b.adaptive.enabled}
              checked={b.adaptive.enabled}
              onChange={(e) =>
                setB({
                  ...b,
                  adaptive: { ...b.adaptive, enabled: e.target.checked },
                })
              }
            />
            Aktifkan adaptive IRT 3PL
          </label>
        </section>
        <section className="space-y-3 rounded-xl border p-4">
          <h3 className="font-bold">Komposisi dan Distribusi Soal</h3>
          <p className="text-xs text-muted-foreground">
            Rakit berdasarkan kategori dan kesulitan, atau pilih soal aktif dari
            bank di bawah.
          </p>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="p-2 text-left">Kategori</th>
                  {["Mudah", "Sedang", "Sulit"].map((d) => (
                    <th className="p-2" key={d}>
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c}>
                    <td className="p-2">{c}</td>
                    {["mudah", "sedang", "sulit"].map((d) => (
                      <td key={d} className="p-2">
                        <input
                          aria-label={`Jumlah ${c} ${d}`}
                          type="number"
                          min={0}
                          max={500}
                          className={`${fieldClass} min-w-16`}
                          value={composition[`${c}:${d}`] ?? 0}
                          onChange={(e) =>
                            setComposition({
                              ...composition,
                              [`${c}:${d}`]: Number(e.target.value),
                            })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button type="button" variant="outline" onClick={compose}>
            Rakit Otomatis Sesuai Distribusi
          </Button>
          <input
            aria-label="Cari soal paket"
            className={fieldClass}
            placeholder="Cari kode, pertanyaan, atau kategori"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="max-h-52 space-y-2 overflow-auto">
            {data.questions
              .filter(
                (q) =>
                  (q.status === "aktif" || b.questionIds.includes(q.id)) &&
                  `${q.id} ${q.text} ${q.category}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
              )
              .map((q) => (
                <label
                  key={q.id}
                  className="flex items-start gap-3 rounded border p-3 text-sm"
                >
                  <input
                    className="mt-1"
                    type="checkbox"
                    checked={b.questionIds.includes(q.id)}
                    onChange={() =>
                      setB({
                        ...b,
                        questionIds: b.questionIds.includes(q.id)
                          ? b.questionIds.filter((id) => id !== q.id)
                          : [...b.questionIds, q.id],
                      })
                    }
                  />
                  <span>
                    <strong>
                      {q.category} · {q.difficulty}
                    </strong>{" "}
                    · {q.text}
                    <span className="block text-xs text-muted-foreground">
                      {q.id} ·{" "}
                      {q.mode === "binary" ? "Pilihan tunggal" : "Berbobot"} ·{" "}
                      {q.status}
                    </span>
                  </span>
                </label>
              ))}
          </div>
          <p className="text-xs font-semibold">
            {selected.length} soal dipilih ·{" "}
            {categories
              .map(
                (c) =>
                  `${c}: ${selected.filter((q) => q.category === c).length}`,
              )
              .join(" · ")}
          </p>
        </section>
        <Field label="Status paket">
          <select
            className={fieldClass}
            value={b.status}
            onChange={(e) =>
              setB({ ...b, status: e.target.value as TestPackage["status"] })
            }
          >
            <option value="draft">Draft</option>
            <option value="active">Aktif</option>
            <option value="archived">Arsip</option>
          </select>
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={close}>
            Batal
          </Button>
          <Button type="submit" disabled={busy}>
            Simpan Paket
          </Button>
        </div>
      </form>
    </Modal>
  );
}
