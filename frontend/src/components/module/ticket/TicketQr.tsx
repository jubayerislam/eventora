"use client";

import * as React from "react";
import qrcode from "qrcode-generator";
import { cn } from "@/lib/utils";

/** QR matrix for a ticket token (alphanumeric mode, error correction M). */
const buildMatrix = (value: string): boolean[][] => {
  const qr = qrcode(0, "M");
  // Ticket tokens are upper-case A–Z / 0–9, which fit the compact alphanumeric mode
  qr.addData(value, /^[0-9A-Z $%*+\-./:]+$/.test(value) ? "Alphanumeric" : "Byte");
  qr.make();
  const count = qr.getModuleCount();
  return Array.from({ length: count }, (_, row) => Array.from({ length: count }, (__, col) => qr.isDark(row, col)));
};

const QUIET_ZONE = 4;

/** Crisp, scalable SVG QR code (no innerHTML). */
export const TicketQr = ({ value, label, className }: { value: string; label: string; className?: string }) => {
  const matrix = React.useMemo(() => buildMatrix(value), [value]);
  const size = matrix.length + QUIET_ZONE * 2;
  const path = React.useMemo(() => {
    let d = "";
    matrix.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) d += `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`;
      }),
    );
    return d;
  }, [matrix]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={cn("h-auto w-full bg-white", className)}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#0f172a" />
    </svg>
  );
};

/** Renders the ticket QR (with the code underneath) to a PNG and downloads it. */
export const downloadTicketPng = (value: string, caption: string, fileName: string) => {
  const matrix = buildMatrix(value);
  const cell = 10;
  const qrPx = (matrix.length + QUIET_ZONE * 2) * cell;
  const canvas = document.createElement("canvas");
  canvas.width = qrPx;
  canvas.height = qrPx + 56;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0f172a";
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) ctx.fillRect((x + QUIET_ZONE) * cell, (y + QUIET_ZONE) * cell, cell, cell);
    }),
  );
  ctx.font = "600 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(caption, canvas.width / 2, qrPx + 26);
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
};
