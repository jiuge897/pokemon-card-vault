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
      <span role="status">{msg}</span>
    </div>
  );
}
