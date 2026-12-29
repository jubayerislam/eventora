export const MAX_IMAGE_COUNT = 5;
export const MAX_IMAGE_SIZE_MB = 4;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_ACCEPT = ALLOWED_IMAGE_TYPES.join(",");
export const DOCUMENT_ACCEPT = `${IMAGE_ACCEPT},application/pdf`;

export interface FileValidationResult {
  accepted: File[];
  errors: string[];
}

const isAllowedType = (file: File, allowPdf: boolean) =>
  (ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type) ||
  (allowPdf && file.type === "application/pdf");

/**
 * Validate newly picked files against type/size and the remaining slot count.
 * `existingCount` = files already selected (or kept) for the same field.
 */
export const validateFiles = (
  files: File[],
  {
    existingCount = 0,
    maxCount = MAX_IMAGE_COUNT,
    maxBytes = MAX_IMAGE_SIZE_BYTES,
    allowPdf = false,
  }: { existingCount?: number; maxCount?: number; maxBytes?: number; allowPdf?: boolean } = {},
): FileValidationResult => {
  const accepted: File[] = [];
  const errors: string[] = [];
  let slots = Math.max(0, maxCount - existingCount);

  for (const file of files) {
    if (!isAllowedType(file, allowPdf)) {
      errors.push(`${file.name}: only JPG, PNG or WEBP${allowPdf ? " or PDF" : ""} files are allowed.`);
      continue;
    }
    if (file.size > maxBytes) {
      errors.push(`${file.name}: must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller.`);
      continue;
    }
    if (slots <= 0) {
      errors.push(`You can upload at most ${maxCount} file${maxCount === 1 ? "" : "s"}.`);
      break;
    }
    accepted.push(file);
    slots -= 1;
  }

  return { accepted, errors };
};

/** Validate a single optional file (profile picture, trade license...). */
export const validateSingleFile = (file: File | null | undefined, allowPdf = false): string | null => {
  if (!file) return null;
  const { errors } = validateFiles([file], { maxCount: 1, allowPdf });
  return errors[0] ?? null;
};
