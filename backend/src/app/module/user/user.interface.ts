export interface ICreateOwner {
    password: string;
    owner: {
        name: string;
        email: string;

        profile_picture?: string | undefined;
        phone_number?: string | undefined;
        address?: string | undefined;

        business_name: string;
        description?: string | undefined;
        business_address?: string | undefined;

        trade_license?: string | undefined;
        bank_account: string;
        /** Admin-created owners are approved unless the admin explicitly passes false */
        isApproved?: boolean | undefined;
    };
}
