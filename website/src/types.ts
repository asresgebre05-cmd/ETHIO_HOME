export type Language = "en" | "am";

export interface Location {
  id: number;
  region: string;
  city: string;
  neighborhood: string;
}

export interface PropertyImage {
  id: number;
  image: string;
  alt_text: string;
  position: number;
}

export interface Property {
  id: number;
  owner: number;
  owner_name: string;
  owner_verified: boolean;
  location: Location;
  title: string;
  description: string;
  kind: "house" | "apartment" | "villa" | "commercial" | "land";
  listing_type: "rent" | "sale";
  status: "draft" | "pending" | "published" | "rejected" | "archived";
  price_etb: string;
  bedrooms: number;
  bathrooms: number;
  area_sqm: string | null;
  address: string;
  latitude: string | null;
  longitude: string | null;
  images: PropertyImage[];
  is_favorite: boolean;
  created_at: string;
}

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Session {
  access: string;
  refresh: string;
}

export interface Profile {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  role: string;
  preferred_language: Language;
  is_owner_verified: boolean;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}
