"use client";
import { useState } from "react";
import { readSave, restore, type Save } from "@/lib/local-vault";
import type { Locale } from "./i18n";
const labels = {
  "zh-CN": [
    "自动保存到此浏览器。清除网站数据前请备份。",
    "备份存档",
    "恢复存档",
    "操作失败。请检查文件和浏览器存储。仅可恢复到空仓库。",
    "存档已恢复",
  ],
  "zh-TW": [
    "自動儲存至此瀏覽器。清除網站資料前請備份。",
    "備份存檔",
    "還原存檔",
    "請檢查檔案和瀏覽器儲存空間。僅限空倉庫還原。",
    "已還原",
  ],
  en: [
    "Autosaved in this browser. Back up before clearing site data.",
    "Back up",
    "Restore",
    "Check your file and browser storage. Restore requires an empty vault.",
    "Restored",
  ],
  ja: [
    "このブラウザに自動保存。データ消去前にバックアップしてください。",
    "バックアップ",
    "復元",
    "ファイルとストレージをご確認ください。空の保管庫にのみ復元できます。",
    "復元しました",
  ],
  fr: [
    "Sauvegarde locale automatique. Exportez avant d’effacer les données.",
    "Sauvegarder",
    "Restaurer",
    "Vérifiez le fichier et le stockage. Le coffre doit être vide.",
    "Restauration terminée",
  ],
  es: [
    "Guardado automático en este navegador. Haz una copia antes de borrar los datos.",
    "Guardar copia",
    "Restaurar",
    "Comprueba el archivo y el almacenamiento. La bóveda debe estar vacía.",
    "Restaurado",
  ],
  ar: [
    "حفظ تلقائي في هذا المتصفح. انسخ البيانات قبل مسحها.",
    "نسخة احتياطية",
    "استعادة",
    "تحقق من الملف والتخزين. يلزم وجود خزنة فارغة.",
    "تمت الاستعادة",
  ],
};
export function VaultTools({
  locale,
  onRestore,
}: {
  locale: Locale;
  onRestore: (s: Save) => void;
}) {
  const [msg, set] = useState("");
  const [hint, backup, load, error, ok] = labels[locale];
  const chinese = locale.startsWith("zh");
  const [busy, setBusy] = useState(false);
  async function migrate() {
    setBusy(true);
    try {
      const current = await readSave();
      if (current.items.length || current.history.length) {
        set(error);
        return;
      }
      const r = await fetch("/api/legacy-export", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (r.status === 401) {
        window.location.assign("/signin-with-chatgpt?return_to=%2F");
        return;
      }
      if (!r.ok) throw Error();
      const data = (await r.json()) as Save;
      if (!data.items?.length) {
        set(chinese ? "当前账号没有旧库存。" : "No inventory for this account.");
        return;
      }
      onRestore(await restore(JSON.stringify(data)));
      set(ok + " · " + data.items.length);
    } catch {
      set(error);
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    try {
      const data = await readSave();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
      a.download = "PokeVault-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      set("");
    } catch {
      set(error);
    }
  }
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 text-sm text-slate-600">
      <span className="me-auto">{hint}</span>
      <button
        type="button"
        className="rounded-lg border bg-white px-3 py-2 font-semibold"
        onClick={download}
      >
        {backup}
      </button>
      <label className="cursor-pointer rounded-lg border bg-white px-3 py-2 font-semibold focus-within:ring-2">
        {load}
        <input
          type="file"
          className="sr-only"
          accept=".json,application/json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              onRestore(await restore(await f.text()));
              set(ok);
            } catch {
              set(error);
            }
          }}
        />
      </label>
      <button
        type="button"
        disabled={busy}
        className="rounded-lg border bg-white px-3 py-2 font-semibold"
        onClick={() => {
          if (window.location.hostname !== "vault.ianghost.com") {
            void migrate();
            return;
          }
          set(chinese
            ? "请在旧站登录并导入旧账号存档，点击「备份存档」下载 JSON，再回到此处选择「恢复存档」。仅可恢复到空仓库，请勿清除现有数据。"
            : "Sign in on the original site, import the legacy account and back up the JSON file. Return here to restore into an empty vault. Keep existing data intact.");
          window.open("https://pokemon-card-vault-daily.ianghost897.chatgpt.site/", "_blank", "noopener,noreferrer");
        }}
      >
        {chinese ? "导入旧账号存档" : "Import legacy account"}
      </button>
      <span role="status">{msg}</span>
    </div>
  );
}
