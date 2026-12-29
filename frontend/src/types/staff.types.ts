/** C5 staff / guide accounts. */
export interface IStaff {
  id: string;
  name: string;
  email: string;
  phone_number: string | null;
  is_active: boolean;
  createdAt: string;
  user: { id: string; status: string; needPasswordChange: boolean };
}

export interface ICreatedStaff extends IStaff {
  invite_sent: boolean;
  /** Only when the server generated the password (shown once) */
  temporary_password: string | null;
}

export interface ICreateStaff {
  name: string;
  email: string;
  phone_number?: string;
  password?: string;
}

export interface IStaffProfile extends IStaff {
  owner: { id: string; name: string; business_name: string | null; phone_number: string | null };
}
