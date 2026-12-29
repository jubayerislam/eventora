import { describe, expect, it } from "vitest";
import { calculatePagination, MAX_PAGE_LIMIT } from "../calculatePagination.js";

const FIELDS = ["createdAt", "title", "per_person_price"] as const;

describe("calculatePagination", () => {
    it("uses defaults", () => {
        expect(calculatePagination({}, FIELDS)).toEqual({ page: 1, limit: 10, skip: 0, sortBy: "createdAt", sortOrder: "desc" });
    });

    it("parses string query values and computes skip", () => {
        expect(calculatePagination({ page: "3", limit: "20" }, FIELDS)).toMatchObject({ page: 3, limit: 20, skip: 40 });
    });

    it("clamps limit to 1..100 and page to >= 1", () => {
        expect(calculatePagination({ limit: "1000000" }, FIELDS).limit).toBe(MAX_PAGE_LIMIT);
        expect(calculatePagination({ limit: "0" }, FIELDS).limit).toBe(1);
        expect(calculatePagination({ limit: "-5" }, FIELDS).limit).toBe(1);
        expect(calculatePagination({ page: "-1" }, FIELDS)).toMatchObject({ page: 1, skip: 0 });
        expect(calculatePagination({ page: "abc", limit: "xyz" }, FIELDS)).toMatchObject({ page: 1, limit: 10 });
    });

    it("only allows whitelisted sort fields", () => {
        expect(calculatePagination({ sortBy: "title" }, FIELDS).sortBy).toBe("title");
        expect(calculatePagination({ sortBy: "owner.bank_account" }, FIELDS).sortBy).toBe("createdAt");
        expect(calculatePagination({ sortBy: "__proto__" }, FIELDS).sortBy).toBe("createdAt");
    });

    it("normalises sort order", () => {
        expect(calculatePagination({ sortOrder: "asc" }, FIELDS).sortOrder).toBe("asc");
        expect(calculatePagination({ sortOrder: "DROP TABLE" }, FIELDS).sortOrder).toBe("desc");
    });
});
