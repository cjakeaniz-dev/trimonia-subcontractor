import type { NextConfig } from "next";
export default { serverExternalPackages: ["pdfkit", "exceljs"], experimental: { serverActions: { bodySizeLimit: "7mb" } } } satisfies NextConfig;
