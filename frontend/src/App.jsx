
import React, { useEffect, useMemo, useState } from "react";
import {
  Ticket,
  Search,
  CalendarDays,
  MapPin,
  ArrowRight,
  LogOut,
  BookmarkCheck,
  Plus,
  Minus,
  X,
  ShieldCheck,
} from "lucide-react";
import { api } from "./api";

const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

const dateLabel = (s) =>
  new Date(s).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [user, setUser] = useState(
    JSON.parse(localStorage.getItem("user") || "null"),
  );
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState("events");
  const [authMode, setAuthMode] = useState("login");
  const [authOpen, setAuthOpen] = useState(false);
  const [auth, setAuth] = useState({ name: "", email: "", password: "" });
  const [selected, setSelected] = useState(null);
  const [tickets, setTickets] = useState(1);
  const [bookingStep, setBookingStep] = useState("review");
  const [bookingPending, setBookingPending] = useState(false);
  const [bookingKey, setBookingKey] = useState("");
  const [cancellationTarget, setCancellationTarget] = useState(null);
  const [cancellationPending, setCancellationPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [adminForm, setAdminForm] = useState({
    eventCode: "",
    name: "",
    venue: "",
    category: "concert",
    startsAt: "",
    ticketPrice: 500,
    seatsAvailable: 50,
  });

  // Automatically dismiss notifications.
  useEffect(() => {
    if (!notice && !error) return;

    const timeout = window.setTimeout(() => {
      setNotice("");
      setError("");
    }, 4500);

    return () => window.clearTimeout(timeout);
  }, [notice, error]);

  const loadEvents = async () => {
    try {
      const suffix =
        query || category
          ? `/search?${new URLSearchParams({
              ...(query ? { q: query } : {}),
              ...(category ? { category } : {}),
            })}`
          : "";

      setEvents((await api("/events" + suffix)).events);
    } catch (e) {
      setError(e.message || "Unable to load events.");
    }
  };

  const loadBookings = async () => {
    if (!token) return;

    try {
      setBookings((await api("/bookings/me", { token })).bookings);
    } catch (e) {
      setError(e.message || "Unable to load your bookings.");
    }
  };

  useEffect(() => {
    loadEvents();
  }, [query, category]);

  useEffect(() => {
    loadBookings();
  }, [token]);

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken("");
    setUser(null);
    setBookings([]);
    setPage("events");
    setNotice("You have been signed out.");
  };

  const submitAuth = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const data = await api(`/auth/${authMode}`, {
        method: "POST",
        body: auth,
      });

      if (authMode === "register") {
        setNotice("Account created. Please sign in.");
        setAuthMode("login");
        setAuth({ ...auth, password: "" });
        return;
      }

      setToken(data.token);
      setUser(data.user);
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      setAuthOpen(false);
      setNotice(`Welcome, ${data.user.name}.`);
    } catch (e) {
      setError(e.message || "Authentication failed.");
    }
  };

  const book = async () => {
    if (!selected || bookingPending) return;

    if (!token) {
      setAuthOpen(true);
      setSelected(null);
      setNotice("Please sign in to book tickets.");
      return;
    }

    if (!bookingKey) {
      setError("Booking request is not ready. Please try again.");
      return;
    }

    setBookingPending(true);
    setError("");

    try {
      const data = await api(`/events/${selected.id}/book`, {
        method: "POST",
        body: { tickets },
        token,
        headers: { "Idempotency-Key": bookingKey },
      });

      setSelected(null);
      setBookingStep("review");
      setBookingKey("");
      setNotice(`Booking #${data.booking.id} confirmed successfully.`);

      await loadEvents();
      await loadBookings();
    } catch (e) {
      setError(e.message || "Your booking could not be completed.");
    } finally {
      setBookingPending(false);
    }
  };

  const cancel = async (id) => {
    if (cancellationPending) return;

    setCancellationPending(true);
    setError("");

    try {
      await api(`/bookings/${id}/cancel`, {
        method: "POST",
        token,
      });

      setCancellationTarget(null);
      setNotice(
        "Booking cancelled successfully. Your seats have been returned.",
      );

      await loadBookings();
      await loadEvents();
    } catch (e) {
      setError(e.message || "Your cancellation could not be completed.");
    } finally {
      setCancellationPending(false);
    }
  };

  const createEvent = async (e) => {
    e.preventDefault();
    setError("");

    try {
      await api("/events", {
        method: "POST",
        body: {
          ...adminForm,
          ticketPrice: Number(adminForm.ticketPrice),
          seatsAvailable: Number(adminForm.seatsAvailable),
          startsAt: new Date(adminForm.startsAt).toISOString(),
        },
        token,
      });

      setNotice("Event created successfully.");
      setAdminForm({
        ...adminForm,
        eventCode: "",
        name: "",
        venue: "",
      });

      await loadEvents();
    } catch (e) {
      setError(e.message || "Unable to create the event.");
    }
  };

  const filtered = useMemo(() => events, [events]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" onClick={() => setPage("events")}>
          <span className="brand-mark">
            <Ticket size={19} />
          </span>{" "}
          gather<span className="brand-dot">.</span>
        </a>

        <nav>
          <button
            className={page === "events" ? "nav-active" : ""}
            onClick={() => setPage("events")}
          >
            Discover
          </button>

          {token && (
            <button
              className={page === "bookings" ? "nav-active" : ""}
              onClick={() => setPage("bookings")}
            >
              My bookings
            </button>
          )}

          {user?.role === "ADMIN" && (
            <button
              className={page === "admin" ? "nav-active" : ""}
              onClick={() => setPage("admin")}
            >
              Manage events
            </button>
          )}
        </nav>

        <div className="top-actions">
          {user ? (
            <>
              <span className="user-greeting">
                Hi, {user.name.split(" ")[0]}
              </span>
              <button
                className="icon-button"
                onClick={logout}
                aria-label="Sign out"
              >
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <button
              className="sign-in"
              onClick={() => {
                setAuthMode("login");
                setAuthOpen(true);
              }}
            >
              Sign in <ArrowRight size={15} />
            </button>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">
              <span className="eyebrow-line" /> MAKE ROOM FOR A GOOD TIME
            </span>

            <h1>
              Find your next
              <br />
              <em>good story.</em>
            </h1>

            <p>
              From live music to big ideas, discover experiences worth showing
              up for.
            </p>

            <div className="hero-meta">
              <span>
                <CalendarDays size={15} /> Curated experiences
              </span>
              <span>
                <ShieldCheck size={15} /> Secure booking
              </span>
            </div>
          </div>

          <div className="hero-art">
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />

            <div className="art-ticket">
              <span>ADMIT ONE</span>
              <strong>
                MAKE
                <br />
                MEMORIES
              </strong>
              <small>GOOD TIMES AHEAD · 2027</small>
              <div className="ticket-stamp">
                <Ticket size={30} />
              </div>
            </div>

            <span className="art-spark spark-a">✳</span>
            <span className="art-spark spark-b">✦</span>

            <span className="art-caption">
              LIFE HAPPENS
              <br />
              OUT THERE ↗
            </span>
          </div>
        </section>

        {/* SUCCESS AND ERROR TOAST NOTIFICATIONS */}
        {(notice || error) && (
          <div className="toast-stack" aria-live="polite">
            {notice && (
              <div className="toast toast-success" role="status">
                <span className="toast-icon">✓</span>
                <span className="toast-message">{notice}</span>
                <button
                  onClick={() => setNotice("")}
                  aria-label="Dismiss notification"
                >
                  <X size={17} />
                </button>
              </div>
            )}

            {error && (
              <div className="toast toast-error" role="alert">
                <span className="toast-icon">!</span>
                <span className="toast-message">{error}</span>
                <button
                  onClick={() => setError("")}
                  aria-label="Dismiss error"
                >
                  <X size={17} />
                </button>
              </div>
            )}
          </div>
        )}

        {page === "events" && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <span className="eyebrow muted">THE LINEUP</span>
                <h2>Events worth the date.</h2>
                <p>Find the right room, the right crowd, the right moment.</p>
              </div>

              <span className="result-count">
                {filtered.length} EVENTS
              </span>
            </div>

            <div className="filters">
              <label className="search-box">
                <Search size={18} />
                <input
                  placeholder="Search events, venues..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All categories</option>
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
                <option value="other">Other</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <div className="empty-state">
                <Ticket size={32} />
                <h3>No events found just yet.</h3>
                <p>Try another search, or check back soon.</p>
              </div>
            ) : (
              <div className="event-grid">
                {filtered.map((event, i) => (
                  <article className="event-card" key={event.id}>
                    <div className={`event-art art-${i % 4}`}>
                      <span className="category-pill">
                        {event.category}
                      </span>
                      <span className="art-number">0{i + 1}</span>

                      <div className="event-art-title">
                        {event.name.split(" ").slice(0, 3).join(" ")}
                      </div>

                      <span className="event-art-bottom">
                        GATHER PRESENTS / LIVE EXPERIENCES
                      </span>
                    </div>

                    <div className="event-info">
                      <div className="event-date">
                        <CalendarDays size={14} />
                        {dateLabel(event.starts_at)}
                      </div>

                      <h3>{event.name}</h3>

                      <p className="venue">
                        <MapPin size={14} />
                        {event.venue}
                      </p>

                      <div className="event-footer">
                        <div>
                          <strong>{money(event.ticket_price)}</strong>
                          <small>{event.seats_available} seats left</small>
                        </div>

                        <button
                          className="round-arrow"
                          disabled={
                            event.seats_available < 1 ||
                            new Date(event.starts_at) <= new Date()
                          }
                          onClick={() => {
                            setSelected(event);
                            setTickets(1);
                            setBookingStep("review");
                            setBookingKey(crypto.randomUUID());
                          }}
                          aria-label={`Book ${event.name}`}
                        >
                          <ArrowRight size={18} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {page === "bookings" && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <span className="eyebrow muted">YOUR PLANS</span>
                <h2>My bookings.</h2>
                <p>All your upcoming moments, in one place.</p>
              </div>
            </div>

            {bookings.length === 0 ? (
              <div className="empty-state">
                <BookmarkCheck size={32} />
                <h3>Nothing booked yet.</h3>
                <p>Your next good story is waiting.</p>
                <button
                  className="primary-button"
                  onClick={() => setPage("events")}
                >
                  Explore events
                </button>
              </div>
            ) : (
              <div className="booking-list">
                {bookings.map((b) => (
                  <article className="booking-row" key={b.id}>
                    <div className="booking-icon">
                      <Ticket />
                    </div>

                    <div className="booking-main">
                      <span className="eyebrow muted">
                        BOOKING #{b.id} · {b.event_code}
                      </span>

                      <h3>{b.event_name}</h3>

                      <p>
                        {dateLabel(b.starts_at)} · {b.venue}
                      </p>

                      <small>
                        {b.tickets} ticket(s) · {money(b.total_price)}
                      </small>
                    </div>

                    <div className="booking-side">
                      <span
                        className={`status status-${b.status.toLowerCase()}`}
                      >
                        {b.status}
                      </span>

                      {b.status === "CONFIRMED" &&
                        new Date(b.starts_at) > new Date() && (
                          <button
                            className="text-button"
                            onClick={() => setCancellationTarget(b)}
                          >
                            Cancel booking
                          </button>
                        )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {page === "admin" && user?.role === "ADMIN" && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <span className="eyebrow muted">BACKSTAGE</span>
                <h2>Create an event.</h2>
                <p>Add an experience to the lineup.</p>
              </div>
            </div>

            <form className="admin-form" onSubmit={createEvent}>
              {[
                ["eventCode", "Event code", "text"],
                ["name", "Event name", "text"],
                ["venue", "Venue", "text"],
                ["startsAt", "Date and time", "datetime-local"],
                ["ticketPrice", "Ticket price (₹)", "number"],
                ["seatsAvailable", "Available seats", "number"],
              ].map(([key, label, type]) => (
                <label key={key}>
                  {label}
                  <input
                    required
                    type={type}
                    value={adminForm[key]}
                    onChange={(e) =>
                      setAdminForm({
                        ...adminForm,
                        [key]: e.target.value,
                      })
                    }
                  />
                </label>
              ))}

              <label>
                Category
                <select
                  value={adminForm.category}
                  onChange={(e) =>
                    setAdminForm({
                      ...adminForm,
                      category: e.target.value,
                    })
                  }
                >
                  <option value="concert">Concert</option>
                  <option value="conference">Conference</option>
                  <option value="sports">Sports</option>
                  <option value="theatre">Theatre</option>
                  <option value="other">Other</option>
                </select>
              </label>

              <button className="primary-button" type="submit">
                Create event <Plus size={16} />
              </button>
            </form>
          </section>
        )}
      </main>

      <footer>
        <a className="brand footer-brand" href="#home">
          <span className="brand-mark">
            <Ticket size={17} />
          </span>{" "}
          gather<span className="brand-dot">.</span>
        </a>

        <span>Make room for a good time.</span>
        <span>© {new Date().getFullYear()} Gather Events</span>
      </footer>

      {/* BOOKING MODAL */}
      {selected && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!bookingPending) {
              setSelected(null);
              setBookingStep("review");
            }
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              disabled={bookingPending}
              onClick={() => {
                setSelected(null);
                setBookingStep("review");
              }}
              aria-label="Close booking dialog"
            >
              <X />
            </button>

            {bookingStep === "review" ? (
              <>
                <span className="eyebrow muted">
                  REVIEW YOUR BOOKING
                </span>

                <h2 id="booking-modal-title">{selected.name}</h2>

                <p className="venue">
                  <MapPin size={15} />
                  {selected.venue}
                </p>

                <p className="venue">
                  <CalendarDays size={15} />
                  {dateLabel(selected.starts_at)}
                </p>

                <div className="ticket-control">
                  <div>
                    <strong>Tickets</strong>
                    <small>
                      {selected.seats_available} available
                    </small>
                  </div>

                  <div className="stepper">
                    <button
                      disabled={tickets <= 1}
                      onClick={() => {
                        setTickets((current) =>
                          Math.max(1, current - 1),
                        );
                        setBookingKey(crypto.randomUUID());
                      }}
                      aria-label="Decrease ticket quantity"
                    >
                      <Minus size={15} />
                    </button>

                    <strong>{tickets}</strong>

                    <button
                      disabled={
                        tickets >= selected.seats_available
                      }
                      onClick={() => {
                        setTickets((current) =>
                          Math.min(
                            selected.seats_available,
                            current + 1,
                          ),
                        );
                        setBookingKey(crypto.randomUUID());
                      }}
                      aria-label="Increase ticket quantity"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </div>

                <div className="modal-total">
                  <span>Total</span>
                  <strong>
                    {money(selected.ticket_price * tickets)}
                  </strong>
                </div>

                <button
                  className="primary-button full-button"
                  disabled={
                    selected.seats_available < 1 ||
                    tickets > selected.seats_available
                  }
                  onClick={() => setBookingStep("confirm")}
                >
                  Review final booking <ArrowRight size={17} />
                </button>

                <small className="fine-print">
                  No seats are reserved at this stage. Availability is
                  checked when you confirm.
                </small>
              </>
            ) : (
              <>
                <span className="eyebrow muted">
                  FINAL CONFIRMATION
                </span>

                <h2 id="booking-modal-title">
                  Confirm your tickets.
                </h2>

                <p>
                  Please review your booking before placing the order.
                </p>

                <div className="modal-total">
                  <span>Event</span>
                  <strong>{selected.name}</strong>
                </div>

                <div className="modal-total">
                  <span>Venue</span>
                  <strong>{selected.venue}</strong>
                </div>

                <div className="modal-total">
                  <span>Event date</span>
                  <strong>{dateLabel(selected.starts_at)}</strong>
                </div>

                <div className="modal-total">
                  <span>Tickets</span>
                  <strong>{tickets}</strong>
                </div>

                <div className="modal-total">
                  <span>Total amount</span>
                  <strong>
                    {money(selected.ticket_price * tickets)}
                  </strong>
                </div>

                <button
                  className="primary-button full-button"
                  disabled={bookingPending}
                  onClick={book}
                >
                  {bookingPending
                    ? "Processing your booking..."
                    : (
                      <>
                        Yes, confirm booking
                        <ArrowRight size={17} />
                      </>
                    )}
                </button>

                <button
                  className="switch-auth"
                  disabled={bookingPending}
                  onClick={() => setBookingStep("review")}
                >
                  Go back and edit
                </button>

                <small className="fine-print">
                  Your booking is confirmed only after the server
                  successfully processes your request.
                </small>
              </>
            )}
          </div>
        </div>
      )}

      {/* CANCELLATION MODAL */}
      {cancellationTarget && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!cancellationPending) {
              setCancellationTarget(null);
            }
          }}
        >
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cancel-booking-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              disabled={cancellationPending}
              onClick={() => setCancellationTarget(null)}
              aria-label="Close cancellation dialog"
            >
              <X />
            </button>

            <span className="eyebrow muted">
              BOOKING CANCELLATION
            </span>

            <h2 id="cancel-booking-title">Are you sure?</h2>

            <p>
              You are about to cancel your booking for{" "}
              <strong>{cancellationTarget.event_name}</strong>.
            </p>

            <p className="fine-print">
              This action cannot be undone. If cancellation succeeds,
              your tickets will be returned to the available inventory.
            </p>

            <button
              className="primary-button full-button"
              disabled={cancellationPending}
              onClick={() => cancel(cancellationTarget.id)}
            >
              {cancellationPending
                ? "Cancelling booking..."
                : "Yes, cancel my booking"}
            </button>

            <button
              className="switch-auth"
              disabled={cancellationPending}
              onClick={() => setCancellationTarget(null)}
            >
              Keep my booking
            </button>
          </div>
        </div>
      )}

      {/* LOGIN AND REGISTRATION MODAL */}
      {authOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setAuthOpen(false)}
        >
          <form
            className="modal auth-modal"
            onSubmit={submitAuth}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setAuthOpen(false)}
            >
              <X />
            </button>

            <span className="eyebrow muted">
              WELCOME TO GATHER
            </span>

            <h2>
              {authMode === "login"
                ? "Good to see you."
                : "Join the good times."}
            </h2>

            <p>
              Sign in to book tickets and keep your plans together.
            </p>

            {authMode === "register" && (
              <label>
                Full name
                <input
                  required
                  minLength="2"
                  value={auth.name}
                  onChange={(e) =>
                    setAuth({ ...auth, name: e.target.value })
                  }
                />
              </label>
            )}

            <label>
              Email address
              <input
                required
                type="email"
                value={auth.email}
                onChange={(e) =>
                  setAuth({ ...auth, email: e.target.value })
                }
              />
            </label>

            <label>
              Password
              <input
                required
                minLength="8"
                type="password"
                value={auth.password}
                onChange={(e) =>
                  setAuth({ ...auth, password: e.target.value })
                }
              />
            </label>

            <button
              className="primary-button full-button"
              type="submit"
            >
              {authMode === "login"
                ? "Sign in"
                : "Create account"}{" "}
              <ArrowRight size={16} />
            </button>

            <button
              type="button"
              className="switch-auth"
              onClick={() =>
                setAuthMode(
                  authMode === "login" ? "register" : "login",
                )
              }
            >
              {authMode === "login"
                ? "New here? Create an account"
                : "Already registered? Sign in"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
