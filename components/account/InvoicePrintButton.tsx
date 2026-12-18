"use client";

export default function InvoicePrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tart-red">
      چاپ / ذخیرهٔ PDF
    </button>
  );
}
