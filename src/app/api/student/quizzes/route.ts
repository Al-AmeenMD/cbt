import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    { error: "Please log in with your Student ID and test password." },
    { status: 401 }
  );
}
