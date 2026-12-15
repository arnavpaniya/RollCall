import { useState } from "react";
import { Download } from "lucide-react";
function send(blob: Blob, filename: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export function Reports({
  rows,
  title,
}: {
  rows: () => string[][];
  title: string;
}) {
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");
  async function download(format: string) {
    setLoading(format);
    setError("");
    try {
      const data = rows();
      if (data.length < 2) {
        setError("No attendance rows to export.");
        return;
      }
      const name = "RollCall-" + title.replace(/[^a-z0-9-]+/gi, "-");
      if (format === "PDF") {
        const [{ jsPDF }, { autoTable }] = await Promise.all([
          import("jspdf"),
          import("jspdf-autotable"),
        ]);
        const doc = new jsPDF({ orientation: "landscape" });
        doc.setFontSize(15);
        doc.text("RollCall   /   BMSIT attendance", 12, 15);
        doc.setFontSize(10);
        doc.text(title.slice(0, 95), 12, 22);
        autoTable(doc, {
          head: [data[0]],
          body: data.slice(1),
          startY: 28,
          margin: 12,
          styles: { fontSize: 8, cellPadding: 2 },
          headStyles: { fillColor: [45, 83, 185] },
          alternateRowStyles: { fillColor: [242, 246, 255] },
          didDrawPage: ({ pageNumber }) => {
            doc.text("Page " + pageNumber, 266, 204);
          },
        });
        send(doc.output("blob"), name + ".pdf");
      } else {
        const { Workbook } = await import("exceljs");
        const book = new Workbook();
        const sheet = book.addWorksheet("Attendance", {
          views: [{ state: "frozen", ySplit: 1 }],
        });
        sheet.addRows(data);
        sheet.autoFilter = {
          from: { row: 1, column: 1 },
          to: { row: 1, column: data[0].length },
        };
        sheet.columns.forEach((col, i) => {
          col.width = Math.min(
            48,
            Math.max(14, ...data.slice(0, 200).map((r) => r[i].length + 3)),
          );
        });
        sheet.getRow(1).eachCell((cell) => {
          cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF315FF4" },
          };
        });
        send(
          new Blob([await book.xlsx.writeBuffer()], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
          name + ".xlsx",
        );
      }
    } catch {
      setError("Export failed. Try again or download CSV.");
    } finally {
      setLoading("");
    }
  }
  return (
    <div className="row downloads">
      {["PDF", "Excel"].map((f) => (
        <button
          type="button"
          disabled={!!loading}
          key={f}
          onClick={() => download(f)}
        >
          <Download />
          {loading === f ? "Preparing…" : f}
        </button>
      ))}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
