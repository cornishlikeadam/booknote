import { NextResponse, type NextRequest } from "next/server";
import fs from "fs";
import path from "path";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const filePath = searchParams.get("path");
  if (!filePath) return new NextResponse("Missing path", { status: 400 });

  const fullPath = path.join(process.cwd(), ".storage", filePath);
  if (!fs.existsSync(fullPath)) return new NextResponse("Not found", { status: 404 });

  const file = fs.readFileSync(fullPath);
  // Simple content-type detection based on extension
  let contentType = "application/octet-stream";
  if (filePath.endsWith(".pdf")) {
    contentType = "application/pdf";
  } else if (filePath.endsWith(".docx")) {
    contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  } else if (filePath.endsWith(".txt")) {
    contentType = "text/plain";
  }

  return new NextResponse(file, {
    headers: { "Content-Type": contentType },
  });
}
