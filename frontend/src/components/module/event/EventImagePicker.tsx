"use client";

import { useEffect, useId, useMemo } from "react";
import { UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import {
  IMAGE_ACCEPT,
  MAX_IMAGE_COUNT,
  MAX_IMAGE_SIZE_MB,
  validateFiles,
} from "@/lib/fileValidation";
import { cn } from "@/lib/utils";

interface EventImagePickerProps {
  files: File[];
  onChange: (files: File[]) => void;
  /** Images that already exist on the event (and are not marked for deletion). */
  existingCount?: number;
  disabled?: boolean;
  label?: string;
}

/**
 * Accessible image picker: the drop zone is a real <label> for the file input
 * (keyboard + screen-reader friendly), shows previews, and every preview has
 * an always-visible remove button. Enforces ≤5 images, ≤4 MB, JPG/PNG/WEBP.
 */
export default function EventImagePicker({
  files,
  onChange,
  existingCount = 0,
  disabled = false,
  label = "Click to upload images",
}: EventImagePickerProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;

  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const remaining = Math.max(0, MAX_IMAGE_COUNT - existingCount - files.length);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;

    const { accepted, errors } = validateFiles(picked, {
      existingCount: existingCount + files.length,
    });
    errors.slice(0, 3).forEach((message) => toast.error(message));
    if (accepted.length) onChange([...files, ...accepted]);
  };

  return (
    <div className="space-y-4">
      <label
        htmlFor={inputId}
        className={cn(
          "group flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-8 text-center transition-all hover:border-primary/50 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30",
          (disabled || remaining === 0) && "cursor-not-allowed opacity-60 hover:border-slate-200",
        )}
      >
        <UploadCloud size={24} aria-hidden="true" className="mb-3 text-slate-400 group-hover:text-primary" />
        <span className="text-sm font-semibold text-slate-700">{label}</span>
        <span id={hintId} className="mt-1 text-xs text-slate-500">
          JPG, PNG or WEBP · up to {MAX_IMAGE_SIZE_MB} MB each · {remaining} of {MAX_IMAGE_COUNT} slots left
        </span>
        <input
          id={inputId}
          type="file"
          multiple
          accept={IMAGE_ACCEPT}
          onChange={handleSelect}
          disabled={disabled || remaining === 0}
          aria-describedby={hintId}
          className="sr-only"
        />
      </label>

      {files.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3" aria-label="Selected images">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${file.lastModified}-${index}`}
              className="relative aspect-video overflow-hidden rounded-2xl border bg-slate-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
              <img src={previews[index]} alt={`Preview of ${file.name}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(files.filter((_, i) => i !== index))}
                disabled={disabled}
                aria-label={`Remove ${file.name}`}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-rose-600 shadow-md transition-colors hover:bg-rose-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <X size={14} aria-hidden="true" />
              </button>
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/50 px-2 py-1 text-[11px] text-white">
                {file.name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
