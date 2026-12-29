export const removeEmptyFields = <T extends Record<string, unknown>>(obj: T): Partial<T> => {
  const newObj: Partial<T> = {};

  (Object.keys(obj) as (keyof T)[]).forEach((key) => {
    const value = obj[key];
    if (value !== "" && value !== null && value !== undefined) {
      newObj[key] = value;
    }
  });

  return newObj;
};
