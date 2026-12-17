import { NextResponse } from "next/server";
import { buildSampleTemplateBuffer } from "@/lib/excel";

export async function GET() {
  const buffer = buildSampleTemplateBuffer();
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="cbt-questions-template.xlsx"',
    },
  });
}
