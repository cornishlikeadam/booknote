/**
 * FILE STORAGE ADAPTER
 * Supabase Storage for MVP. The interface allows S3/R2 later.
 * Files live at  documents/{userId}/{documentId}/{fileName}
 * so the storage RLS policy (first folder = auth.uid()) holds.
 */
export interface StorageAdapter {
  upload(path: string, file: Buffer, contentType: string): Promise<void>;
  download(path: string): Promise<Buffer>;
  signedUrl(path: string, expiresInSeconds?: number): Promise<string>;
}

import { supabaseStorage } from "./supabase";
import { isMockMode } from "@/lib/supabase/mockDbServer";
import fs from "fs";
import path from "path";

const isVercel = process.env.VERCEL === "1" || !!process.env.VERCEL;
const STORAGE_DIR = isVercel ? "/tmp/.storage" : path.join(process.cwd(), ".storage");


export const localStorageAdapter: StorageAdapter = {
  async upload(filePath, file, contentType) {
    const fullPath = path.join(STORAGE_DIR, filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, file);
  },

  async download(filePath) {
    const fullPath = path.join(STORAGE_DIR, filePath);
    if (!fs.existsSync(fullPath)) throw new Error(`file not found: ${filePath}`);
    return fs.readFileSync(fullPath);
  },

  async signedUrl(filePath, expiresInSeconds = 3600) {
    return `/api/files?path=${encodeURIComponent(filePath)}`;
  }
};

export function getStorage(): StorageAdapter {
  if (isMockMode()) {
    return localStorageAdapter;
  }
  return supabaseStorage;
}

