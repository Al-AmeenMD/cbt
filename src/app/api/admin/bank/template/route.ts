import { NextResponse } from "next/server";
import { buildBankTemplateBuffer } from "@/lib/excel";

export async function GET() {
  const buffer = buildBankTemplateBuffer();
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="examdesk-question-bank-template.xlsx"',
    },
  });
}
