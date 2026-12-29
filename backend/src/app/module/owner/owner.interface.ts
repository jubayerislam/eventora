export interface IUpdateOwner {
    name?: string | undefined;
    phone_number?: string | undefined;
    address?: string | undefined;
    business_name?: string | undefined;
    description?: string | undefined;
    business_address?: string | undefined;
    bank_account?: string | undefined;
}

export interface IOwnerFilters {
    searchTerm?: string | undefined;
    isApproved?: boolean | undefined;
}
