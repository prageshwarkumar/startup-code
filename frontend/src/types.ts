export interface User { id: number; name: string; email: string; role: "user" | "admin"; created_at: string }
export interface Category { id: number; name: string; slug: string; description?: string | null; book_count: number }
export interface Book {
  id: number; slug: string; title: string; author: string; description: string;
  category?: Category | null; price_inr: number; pages: number; language: string; level: string;
  published_on?: string | null; cover_url?: string | null; preview_urls: string[]; is_featured: boolean;
  created_at: string; owned?: boolean | null; is_published?: boolean; has_pdf?: boolean;
}
export interface BookList { items: Book[]; total: number; page: number; page_size: number }
export interface MiniBook { id: number; slug: string; title: string; cover_url?: string | null }
export interface OrderRow {
  id: number; razorpay_order_id: string; status: "created" | "paid" | "failed" | "cancelled";
  amount_inr: number; currency: string; created_at: string; paid_at?: string | null; book: MiniBook;
}
export interface LibraryItem { book: Book; purchased_at: string }
export interface OrderCreated {
  order_id: number; razorpay_order_id: string; amount: number; currency: string;
  key_id: string; book_title: string; prefill_name: string; prefill_email: string;
}
export interface TokenOut { access_token: string; token_type: string; user: User }
