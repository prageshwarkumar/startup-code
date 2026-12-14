import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { book, cats, mockApi, renderAt, user } from "./helpers";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); delete (window as { Razorpay?: unknown }).Razorpay; });
const wait = { timeout: 4000 };

describe("public pages", () => {
  it("home shows the brief's headline, CTAs, categories and live books", async () => {
    mockApi();
    renderAt("/");
    expect(await screen.findByRole("heading", { name: "Upgrade Your Coding Skills." }, wait)).toBeTruthy();
    expect(screen.getAllByText("Practical programming eBooks for developers who want to build more.").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "Explore eBooks" }).every((a) => a.getAttribute("href") === "/explore")).toBe(true);
    expect(screen.getByRole("link", { name: "Browse Categories" }).getAttribute("href")).toBe("#categories");
    expect((await screen.findAllByText("Python Foundations", {}, wait)).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "How It Works" })).toBeTruthy();
    expect(screen.queryByText(/testimonial/i)).toBeNull();   // only real reviews, and none exist
    expect(screen.queryByText(/newsletter/i)).toBeNull();    // no non-functional signup
  });

  it("home empty state when nothing is published", async () => {
    mockApi((c) => (c.path.startsWith("/api/books") ? { json: { items: [], total: 0, page: 1, page_size: 4 } } : undefined));
    renderAt("/");
    expect(await screen.findByText("New eBooks are on the way", {}, wait)).toBeTruthy();
    expect(screen.queryByText("Featured eBooks")).toBeNull();
  });

  it("explore sends search, category and sort to the API", async () => {
    const calls = mockApi();
    renderAt("/explore?category=python-programming&sort=price_asc");
    await screen.findAllByText("Python Foundations", {}, wait);
    const first = calls.find((c) => c.path.startsWith("/api/books"))!;
    expect(first.path).toContain("category=python-programming");
    expect(first.path).toContain("sort=price_asc");
    await userEvent.type(screen.getByLabelText("Search eBooks"), "react");
    await waitFor(() => expect(calls.some((c) => c.path.includes("q=react"))).toBe(true), wait);
  });

  it("book detail: logged-out buyers are sent to login, never to payment", async () => {
    mockApi((c) => (c.path === "/api/books/python-foundations" ? { json: book() } : undefined));
    renderAt("/books/python-foundations");
    await userEvent.click(await screen.findByRole("button", { name: /Log in to buy/ }, wait));
    expect(await screen.findByRole("heading", { name: "Welcome back" }, wait)).toBeTruthy();
  });

  it("owned book offers download instead of buy", async () => {
    mockApi((c) => (c.path.startsWith("/api/books/python") ? { json: book({ owned: true }) } : undefined));
    renderAt("/books/python-foundations", { token: true });
    expect(await screen.findByRole("button", { name: /Download PDF/ }, wait)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Buy now/ })).toBeNull();
  });

  it("contact form posts the message", async () => {
    const calls = mockApi((c) => (c.path === "/api/contact" ? { status: 201, json: { detail: "ok" } } : undefined));
    renderAt("/contact");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("Your name", {}, wait), "Asha");
    await u.type(screen.getByLabelText("Email"), "asha@example.com");
    await u.type(screen.getByLabelText("Subject"), "Order question");
    await u.type(screen.getByLabelText(/Message/), "Where is my eBook please?");
    await u.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("Message sent", {}, wait)).toBeTruthy();
    expect(calls.find((c) => c.path === "/api/contact")!.body).toMatchObject({ subject: "Order question" });
  });
});

describe("auth", () => {
  it("login stores the token and lands on the dashboard", async () => {
    const calls = mockApi((c) => {
      if (c.path === "/api/auth/login") return { json: { access_token: "jwt-123", token_type: "bearer", user } };
      if (c.path === "/api/orders" || c.path === "/api/purchases/library") return { json: [] };
    });
    renderAt("/login");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("Email", {}, wait), "asha@example.com");
    await u.type(screen.getByLabelText("Password"), "Passw0rdX");
    await u.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("heading", { name: /Hi, Asha/ }, wait)).toBeTruthy();
    expect(localStorage.getItem("sc_token")).toBe("jwt-123");
    expect(calls.find((c) => c.path === "/api/auth/login")!.body).toEqual({ email: "asha@example.com", password: "Passw0rdX" });
  });

  it("shows the server's error for bad credentials", async () => {
    mockApi((c) => (c.path === "/api/auth/login" ? { status: 401, json: { detail: "Incorrect email or password" } } : undefined));
    renderAt("/login");
    const u = userEvent.setup();
    await u.type(await screen.findByLabelText("Email", {}, wait), "a@b.co");
    await u.type(screen.getByLabelText("Password"), "wrongpass1");
    await u.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert", {}, wait)).textContent).toContain("Incorrect email or password");
  });

  it("protected pages redirect anonymous visitors to login; admin pages block normal users", async () => {
    mockApi();
    renderAt("/library");
    expect(await screen.findByRole("heading", { name: "Welcome back" }, wait)).toBeTruthy();
    cleanup();
    mockApi((c) => (c.path === "/api/orders" ? { json: [] } : c.path === "/api/purchases/library" ? { json: [] } : undefined));
    renderAt("/admin", { token: true });
    expect(await screen.findByRole("heading", { name: /Hi, Asha/ }, wait)).toBeTruthy(); // bounced to /dashboard
    expect(screen.queryByText("Admin dashboard")).toBeNull();
  });
});

describe("checkout (Razorpay)", () => {
  const order = { order_id: 77, razorpay_order_id: "order_ABC123", amount: 29900, currency: "INR", key_id: "rzp_test_x", book_title: "Python Foundations", prefill_name: "Asha Verma", prefill_email: "asha@example.com" };
  const base = (c: { path: string; method: string }) => {
    if (c.path === "/api/books/python-foundations") return { json: book() };
    if (c.path === "/api/orders" && c.method === "POST") return { status: 201, json: order };
    if (c.path === "/api/orders/77") return { json: { id: 77, razorpay_order_id: "order_ABC123", status: "paid", amount_inr: 299, currency: "INR", created_at: "2026-12-14T10:00:00Z", book: { id: 1, slug: "python-foundations", title: "Python Foundations" } } };
    if (c.path === "/api/payments/verify" || c.path === "/api/payments/failed") return { json: { status: "ok" } };
  };
  function fakeRazorpay() {
    const inst: { options?: Record<string, any>; handlers: Record<string, () => void>; opened: boolean } = { handlers: {}, opened: false };
    (window as any).Razorpay = class { constructor(o: Record<string, any>) { inst.options = o; } on(e: string, cb: () => void) { inst.handlers[e] = cb; } open() { inst.opened = true; } };
    return inst;
  }

  it("creates the order on the server, opens Razorpay, and verifies on the server before showing success", async () => {
    const calls = mockApi(base);
    const rzp = fakeRazorpay();
    renderAt("/checkout/python-foundations", { token: true });
    await userEvent.click(await screen.findByRole("button", { name: /Pay/ }, wait));
    await waitFor(() => expect(rzp.opened).toBe(true), wait);

    const create = calls.find((c) => c.path === "/api/orders" && c.method === "POST")!;
    expect(create.body).toEqual({ book_id: 1 });                       // client sends only the book id, never a price
    expect(rzp.options).toMatchObject({ key: "rzp_test_x", amount: 29900, order_id: "order_ABC123" });
    expect(calls.some((c) => c.path === "/api/payments/verify")).toBe(false);  // nothing unlocked yet

    const resp = { razorpay_order_id: "order_ABC123", razorpay_payment_id: "pay_XYZ", razorpay_signature: "sig_abc" };
    rzp.options!.handler(resp);
    expect(await screen.findByRole("heading", { name: "Payment confirmed" }, wait)).toBeTruthy();
    expect(calls.find((c) => c.path === "/api/payments/verify")!.body).toEqual(resp); // signature goes to the backend
  });

  it("if server verification fails, the customer sees a failure page, not success", async () => {
    mockApi((c) => (c.path === "/api/payments/verify" ? { status: 400, json: { detail: "Payment verification failed" } } : base(c)));
    const rzp = fakeRazorpay();
    renderAt("/checkout/python-foundations", { token: true });
    await userEvent.click(await screen.findByRole("button", { name: /Pay/ }, wait));
    await waitFor(() => expect(rzp.opened).toBe(true), wait);
    rzp.options!.handler({ razorpay_order_id: "order_ABC123", razorpay_payment_id: "pay_FORGED", razorpay_signature: "bad" });
    expect(await screen.findByRole("heading", { name: "Payment not completed" }, wait)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Payment confirmed" })).toBeNull();
  });

  it("closing the window records a cancellation and shows the failed page", async () => {
    const calls = mockApi(base);
    const rzp = fakeRazorpay();
    renderAt("/checkout/python-foundations", { token: true });
    await userEvent.click(await screen.findByRole("button", { name: /Pay/ }, wait));
    await waitFor(() => expect(rzp.opened).toBe(true), wait);
    rzp.options!.modal.ondismiss();
    expect(await screen.findByRole("heading", { name: "Payment not completed" }, wait)).toBeTruthy();
    expect(screen.getByText(/closed the payment window/)).toBeTruthy();
    expect(calls.find((c) => c.path === "/api/payments/failed")!.body).toEqual({ razorpay_order_id: "order_ABC123", cancelled: true });
  });

  it("a failed attempt keeps the window open for a retry; dismissing afterwards shows 'declined'", async () => {
    const calls = mockApi(base);
    const rzp = fakeRazorpay();
    renderAt("/checkout/python-foundations", { token: true });
    await userEvent.click(await screen.findByRole("button", { name: /Pay/ }, wait));
    await waitFor(() => expect(rzp.opened).toBe(true), wait);
    rzp.handlers["payment.failed"]();
    expect(screen.queryByRole("heading", { name: "Payment not completed" })).toBeNull();   // still in checkout
    rzp.options!.modal.ondismiss();
    expect(await screen.findByText(/declined/, {}, wait)).toBeTruthy();
    expect(calls.filter((c) => c.path === "/api/payments/failed").length).toBeGreaterThan(0);
  });

  it("shows a clear message when payments aren't configured on the server", async () => {
    mockApi((c) => (c.path === "/api/orders" && c.method === "POST" ? { status: 503, json: { detail: "Payments are not configured on this server yet" } } : base(c)));
    renderAt("/checkout/python-foundations", { token: true });
    await userEvent.click(await screen.findByRole("button", { name: /Pay/ }, wait));
    expect((await screen.findByRole("alert", {}, wait)).textContent).toContain("not configured");
  });

  it("already-owned books skip checkout and go to the library", async () => {
    mockApi((c) => (c.path === "/api/books/python-foundations" ? { json: book({ owned: true }) } : c.path === "/api/purchases/library" ? { json: [] } : undefined));
    renderAt("/checkout/python-foundations", { token: true });
    expect(await screen.findByRole("heading", { name: "My Library" }, wait)).toBeTruthy();
  });
});

describe("admin", () => {
  const admin = { ...user, role: "admin" };
  it("overview renders live stats for admins", async () => {
    mockApi((c) => {
      if (c.path === "/api/auth/me") return { json: admin };
      if (c.path === "/api/admin/stats") return { json: { revenue_inr: 1497, users: 3, books: 4, published_books: 3, downloads: 2, unread_messages: 1, orders: { created: 1, paid: 5, failed: 0, cancelled: 0 }, revenue_last_30_days: [{ date: "2026-12-10", revenue_inr: 598, orders: 2 }], top_books: [{ id: 1, title: "Python Foundations", sales: 4 }] } };
    });
    renderAt("/admin", { token: true });
    expect(await screen.findByText("₹1,497", {}, wait)).toBeTruthy();
    expect(screen.getByText("Best sellers")).toBeTruthy();
    expect(screen.getByRole("link", { name: /eBooks/ })).toBeTruthy();
  });

  it("creating an eBook posts the form, then unlocks file uploads", async () => {
    const calls = mockApi((c) => {
      if (c.path === "/api/auth/me") return { json: admin };
      if (c.path === "/api/admin/books" && c.method === "GET") return { json: [] };
      if (c.path === "/api/admin/categories") return { json: cats };
      if (c.path === "/api/admin/books" && c.method === "POST") return { status: 201, json: book({ is_published: false, has_pdf: false }) };
    });
    renderAt("/admin/books", { token: true });
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: /New eBook/ }, wait));
    await u.type(await screen.findByLabelText("Title", {}, wait), "Python Foundations");
    await u.type(screen.getByLabelText("Author"), "A. Author");
    await u.type(screen.getByLabelText("Description"), "A solid intro to Python.");
    await u.type(screen.getByLabelText(/Price/), "299");
    await u.type(screen.getByLabelText("Pages"), "180");
    await u.click(screen.getByRole("button", { name: "Create eBook" }));
    expect(await screen.findByText("PDF file (private)", {}, wait)).toBeTruthy();
    expect(calls.find((c) => c.path === "/api/admin/books" && c.method === "POST")!.body).toMatchObject({ title: "Python Foundations", price_inr: 299, pages: 180, category_id: 1 });
  });
});
