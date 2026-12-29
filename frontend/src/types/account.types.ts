/** Shared shape of a profile row (admin / customer). */
interface IBaseProfile {
  id: string;
  name: string;
  email: string;
  profile_picture?: string | null;
  phone_number?: string | null;
  address?: string | null;

  isDeleted: boolean;
  deletedAt?: string | Date | null;

  createdAt: string | Date;
  updatedAt: string | Date;

  user_id: string;
}

export type IAdmin = IBaseProfile;
export type ICustomer = IBaseProfile;
/** Either an admin or customer profile (same fields). */
export type IUserProfile = IBaseProfile;

export interface IOwner extends IBaseProfile {
  business_name?: string | null;
  description?: string | null;
  business_address?: string | null;
  trade_license?: string | null;
  bank_account?: string | null;

  rating?: number;
  total_reviews: number;

  isApproved: boolean;
}

export interface ICreateOwner {
  password: string;
  owner: {
    name: string;
    email: string;
    profile_picture?: string;
    phone_number?: string;
    address?: string;
    business_name: string;
    description?: string;
    business_address?: string;
    trade_license?: string;
    bank_account: string;
  };
}

export interface IOwnersListData {
  meta?: {
    page: number;
    limit: number;
    total: number;
  };
  data: IOwner[];
}
