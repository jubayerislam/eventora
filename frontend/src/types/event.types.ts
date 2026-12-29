import { IOwner } from "./account.types";
import { IReview } from "./review.types";
import type { IEventCategory } from "./discovery.types";

export type EventStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface IEvent {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;

  images: string[];

  /** Default capacity for new slots */
  capacity: number;
  /** Live total of remaining seats over all future open slots */
  remaining_seats: number;
  per_person_price: number;
  /** A6: null = platform default */
  cancellation_policy?: "FLEXIBLE" | "MODERATE" | "STRICT" | null;
  average_rating?: number;

  /** A4: category + tags */
  category_id?: string | null;
  category?: IEventCategory | null;
  tags?: string[];
  /** C10: map pin (WGS84), both or neither */
  latitude?: number | null;
  longitude?: number | null;

  /** Slot summary (future OPEN slots) */
  upcoming_slots?: number;
  upcoming_remaining_seats?: number;
  /** Start of the next slot that still has seats (UTC ISO), or null */
  next_slot_at?: string | null;
  next_slot_id?: string | null;
  total_reviews?: number;

  status: EventStatus;
  isActive: boolean;
  isDeleted: boolean;
  deletedAt?: Date | null;

  createdAt: Date;
  updatedAt: Date;

  owner_id: string;

  owner : IOwner;
  reviews?: IReview[];
}


export interface ICreateEvent {
  title: string;
  description?: string;
  location?: string;
  images?: string[];

  capacity: number;
  per_person_price: number;

  owner_id: string;
}

export interface IUpdateEvent {
  title?: string;
  description?: string;
  location?: string;
  images?: string[];

  capacity?: number;
  per_person_price?: number;

  status?: EventStatus;
  isActive?: boolean;
}

export interface IEventsListData {
    meta?: {
    page: number;
    limit: number;
    total: number;
  };
  data: IEvent[];
}




