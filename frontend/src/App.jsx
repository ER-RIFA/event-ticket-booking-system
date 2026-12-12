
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
  Pencil,
  Trash2,
  Users,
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

const toLocalDateTime = (value) => {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 16);
};

const emptyEvent = {
  eventCode: "",
  name: "",
  venue: "",
  category: "concert",
  startsAt: "",
  ticketPrice: 500,
  seatsAvailable: 50,
};

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [user, setUser] = useState(
    JSON.parse(localStorage.getItem("user") || "null"),
  );

  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const [page, setPage] = useState("events");

  const [authMode, setAuthMode] = useState("login");
  const [authOpen, setAuthOpen] = useState(false);
  const [auth, setAuth] = useState({
    name: "",
    email: "",
    password: "",
  });

  const [selected, setSelected] = useState(null);
  const [tickets, setTickets] = useState(1);
  const [bookingStep, setBookingStep] = useState("review");
  const [bookingPending, setBookingPending] = useState(false);
  const [bookingKey, setBookingKey] = useState("");

  const [cancellationTarget, setCancellationTarget] = useState(null);
  const [cancellationPending, setCancellationPending] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [adminForm, setAdminForm] = useState(emptyEvent);
  const [editingId, setEditingId] = useState(null);
  const [adminPending, setAdminPending] = useState(false);
  const [seatDrafts, setSeatDrafts] = useState({});

  const loadEvents = async () => {
    try {
      const filters = {
        ...(query.trim() ? { q: query.trim() } : {}),
        ...(category ? { category } : {}),
        ...(from ? { from: new Date(from).toISOString() } : {}),
        ...(to ? { to: new Date(to).toISOString() } : {}),
        ...(minPrice !== "" ? { minPrice } : {}),
        ...(maxPrice !== "" ? { maxPrice } : {}),
      };

      const hasFilters = Object.keys(filters).length > 0;
      const suffix = hasFilters
        ? `/search?${new URLSearchParams(filters)}`
        : "";

      const data = await api("/events" + suffix);
      setEvents(data.events || []);
    } catch (e) {
      setError(e.message);
    }
  };

  const loadBookings = async () => {
    if (!token) {
      setBookings([]);
      return;
    }

    try {
      const data = await api("/bookings/me", { token });
      setBookings(data.bookings || []);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    loadEvents();
  }, [query, category, from, to, minPrice, maxPrice]);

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
    setAuthOpen(false);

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
      setAuth({ name: "", email: "", password: "" });
      setNotice(`Welcome, ${data.user.name}.`);
    } catch (e) {
      setError(e.message);
    }
  };

  const book = async () => {
    if (!selected || bookingPending) return;

    if (!token) {
      setAuthMode("login");
      setAuthOpen(true);
      setNotice("Please sign in to complete your booking.");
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

      setNotice(`Booking #${data.booking.id} confirmed successfully.`);
      setSelected(null);
      setBookingStep("review");
      setBookingKey("");

      await loadEvents();
      await loadBookings();
    } catch (e) {
      setError(e.message);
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

      setNotice("Booking cancelled successfully. Your seats have been returned.");
      setCancellationTarget(null);

      await loadBookings();
      await loadEvents();
    } catch (e) {
      setError(e.message);
    } finally {
      setCancellationPending(false);
    }
  };

  const resetAdminForm = () => {
    setAdminForm(emptyEvent);
    setEditingId(null);
  };

  const createEvent = async (e) => {
    e.preventDefault();

    if (adminPending) return;

    setAdminPending(true);
    setError("");

    try {
      const payload = {
        ...adminForm,
        eventCode: adminForm.eventCode.trim(),
        name: adminForm.name.trim(),
        venue: adminForm.venue.trim(),
        ticketPrice: Number(adminForm.ticketPrice),
        seatsAvailable: Number(adminForm.seatsAvailable),
        startsAt: new Date(adminForm.startsAt).toISOString(),
      };

      if (editingId !== null) {
        await api(`/events/${editingId}`, {
          method: "PUT",
          body: payload,
          token,
        });

        setNotice("Event updated successfully.");
      } else {
        await api("/events", {
          method: "POST",
          body: payload,
          token,
        });

        setNotice("Event created successfully.");
      }

      resetAdminForm();
      await loadEvents();
    } catch (e) {
      setError(e.message);
    } finally {
      setAdminPending(false);
    }
  };

  const editEvent = (event) => {
    setAdminForm({
      eventCode: event.event_code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAt: toLocalDateTime(event.starts_at),
      ticketPrice: event.ticket_price,
      seatsAvailable: event.seats_available,
    });

    setEditingId(event.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteEvent = async (event) => {
    const confirmed = window.confirm(
      `Delete "${event.name}"?\n\nEvents with booking history cannot be deleted.`,
    );

    if (!confirmed) return;

    setError("");

    try {
      await api(`/events/${event.id}`, {
        method: "DELETE",
        token,
      });

      setNotice("Event deleted successfully.");
      await loadEvents();
    } catch (e) {
      setError(e.message);
    }
  };

  const addSeats = async (event) => {
    const seats = Number(seatDrafts[event.id]);

    if (!Number.isInteger(seats) || seats < 1 || seats > 100000) {
      setError("Enter a valid seat quantity between 1 and 100000.");
      return;
    }

    setError("");

    try {
      await api(`/events/${event.id}/add-seats`, {
        method: "POST",
        body: { seats },
        token,
      });

      setNotice(`${seats} seats added to ${event.name}.`);

      setSeatDrafts((current) => ({
        ...current,
        [event.id]: "",
      }));

      await loadEvents();
    } catch (e) {
      setError(e.message);
    }
  };

  const clearFilters = () => {
    setQuery("");
    setCategory("");
    setFrom("");
    setTo("");
    setMinPrice("");
    setMaxPrice("");
  };

  const filtered = useMemo(() => events, [events]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a
          className="brand"
          href="#home"
          onClick={() => setPage("events")}
        >
          <span className="brand-mark"><Ticket size={19} /></span>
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
              onClick={() => {
                resetAdminForm();
                setPage("admin");
              }}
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
              <span className="eyebrow-line" />
              MAKE ROOM FOR A GOOD TIME
            </span>

            <h1>
              Find your next
              <br />
              <em>good story.</em>
            </h1>

            <p>
              From live music to big ideas, discover experiences worth
              showing up for.
            </p>

            <div className="hero-meta">
              <span><CalendarDays size={15} /> Curated experiences</span>
              <span><ShieldCheck size={15} /> Secure booking</span>
            </div>
          </div>

          <div className="hero-art">
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />

            <div className="art-ticket">
              <span>ADMIT ONE</span>
              <strong>MAKE<br />MEMORIES</strong>
              <small>GOOD TIMES AHEAD · 2027</small>
              <div className="ticket-stamp"><Ticket size={30} /></div>
            </div>

            <span className="art-spark spark-a">✳</span>
            <span className="art-spark spark-b">✦</span>

            <span className="art-caption">
              LIFE HAPPENS
              <br />
              OUT THERE →
            </span>
          </div>
        </section>

        {notice && (
          <div className="notice" role="status">
            {notice}
            <button onClick={() => setNotice("")}><X size={15} /></button>
          </div>
        )}

        {error && (
          <div className="error" role="alert">
            {error}
            <button onClick={() => setError("")}><X size={15} /></button>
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
              <span className="result-count">{filtered.length} EVENTS</span>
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

            <div className="advanced-filters">
              <label>
                From
                <input
                  type="datetime-local"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>

              <label>
                To
                <input
                  type="datetime-local"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>

              <label>
                Minimum price (₹)
                <input
                  type="number"
                  min="0"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="Any"
                />
              </label>

              <label>
                Maximum price (₹)
                <input
                  type="number"
                  min="0"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Any"
                />
              </label>

              <button className="text-button" onClick={clearFilters}>
                Clear filters
              </button>
            </div>

            {filtered.length === 0 ? (
              <div className="empty-state">
                <Ticket size={32} />
                <h3>No events found just yet.</h3>
                <p>Try changing your filters, or check back soon.</p>
              </div>
            ) : (
              <div className="event-grid">
                {filtered.map((event, i) => (
                  <article className="event-card" key={event.id}>
                    <div className={`event-art art-${i % 4}`}>
                      <span className="category-pill">{event.category}</span>
                      <span className="art-number">
                        {String(i + 1).padStart(2, "0")}
                      </span>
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
                          disabled={event.seats_available < 1}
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
                    <div className="booking-icon"><Ticket /></div>

                    <div className="booking-main">
                      <span className="eyebrow muted">
                        BOOKING #{b.id} · {b.event_code}
                      </span>
                      <h3>{b.event_name}</h3>
                      <p>{dateLabel(b.starts_at)} · {b.venue}</p>
                      <small>
                        {b.tickets} ticket(s) · {money(b.total_price)}
                      </small>
                    </div>

                    <div className="booking-side">
                      <span className={`status status-${b.status.toLowerCase()}`}>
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
                <h2>Manage events.</h2>
                <p>Create, update, and manage your event inventory.</p>
              </div>
              <span className="result-count">{events.length} EVENTS</span>
            </div>

            <form className="admin-form" onSubmit={createEvent}>
              <h3 className="admin-form-heading">
                {editingId !== null ? "Edit event" : "Create an event"}
              </h3>

              {[
                ["eventCode", "Event code", "text"],
                ["name", "Event name", "text"],
                ["venue", "Venue", "text"],
                ["startsAt", "Date and time", "datetime-local"],
                ["ticketPrice", "Ticket price (₹)", "number"],
                ["seatsAvailable", "Total available seats", "number"],
              ].map(([key, label, type]) => (
                <label key={key}>
                  {label}
                  <input
                    required
                    min={type === "number" ? "0" : undefined}
                    step={key === "ticketPrice" ? "0.01" : "1"}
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

              <div className="admin-form-actions">
                <button
                  className="primary-button"
                  type="submit"
                  disabled={adminPending}
                >
                  {adminPending
                    ? "Saving..."
                    : editingId !== null
                      ? "Save changes"
                      : "Create event"}
                  <ArrowRight size={16} />
                </button>

                {editingId !== null && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={resetAdminForm}
                  >
                    Discard changes
                  </button>
                )}
              </div>
            </form>

            <div className="admin-events">
              <div className="admin-events-heading">
                <h3>Existing events</h3>
                <span>{events.length} upcoming</span>
              </div>

              {events.length === 0 ? (
                <div className="empty-state">
                  <Ticket size={30} />
                  <h3>No upcoming events.</h3>
                  <p>Create your first event using the form above.</p>
                </div>
              ) : (
                <div className="admin-event-list">
                  {events.map((event) => (
                    <article className="admin-event-row" key={event.id}>
                      <div className="admin-event-main">
                        <span className="eyebrow muted">
                          {event.event_code} · {event.category}
                        </span>
                        <h3>{event.name}</h3>
                        <p>
                          <CalendarDays size={13} />
                          {dateLabel(event.starts_at)}
                        </p>
                        <p>
                          <MapPin size={13} />
                          {event.venue}
                        </p>
                        <div className="admin-event-stats">
                          <span>{money(event.ticket_price)} / ticket</span>
                          <span>
                            <Users size={13} />
                            {event.seats_available} seats available
                          </span>
                        </div>
                      </div>

                      <div className="admin-event-actions">
                        <button
                          className="text-button"
                          onClick={() => editEvent(event)}
                        >
                          <Pencil size={14} /> Edit
                        </button>

                        <button
                          className="text-button danger-text"
                          onClick={() => deleteEvent(event)}
                        >
                          <Trash2 size={14} /> Delete
                        </button>

                        <div className="seat-add-control">
                          <input
                            aria-label={`Seats to add for ${event.name}`}
                            type="number"
                            min="1"
                            max="100000"
                            placeholder="Seats"
                            value={seatDrafts[event.id] ?? ""}
                            onChange={(e) =>
                              setSeatDrafts((current) => ({
                                ...current,
                                [event.id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            className="text-button"
                            onClick={() => addSeats(event)}
                          >
                            <Plus size={14} /> Add seats
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer>
        <a className="brand footer-brand" href="#home">
          <span className="brand-mark"><Ticket size={17} /></span>
          gather<span className="brand-dot">.</span>
        </a>
        <span>Make room for a good time.</span>
        <span>© {new Date().getFullYear()} Gather Events</span>
      </footer>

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
                <span className="eyebrow muted">REVIEW YOUR BOOKING</span>
                <h2 id="booking-modal-title">{selected.name}</h2>

                <p className="venue">
                  <MapPin size={15} /> {selected.venue}
                </p>
                <p className="venue">
                  <CalendarDays size={15} />
                  {dateLabel(selected.starts_at)}
                </p>

                <div className="ticket-control">
                  <div>
                    <strong>Tickets</strong>
                    <small>{selected.seats_available} available</small>
                  </div>

                  <div className="stepper">
                    <button
                      disabled={tickets <= 1}
                      onClick={() => {
                        setTickets((current) => Math.max(1, current - 1));
                        setBookingKey(crypto.randomUUID());
                      }}
                      aria-label="Decrease ticket quantity"
                    >
                      <Minus size={15} />
                    </button>

                    <strong>{tickets}</strong>

                    <button
                      disabled={
                        tickets >= Math.min(20, selected.seats_available)
                      }
                      onClick={() => {
                        setTickets((current) =>
                          Math.min(20, selected.seats_available, current + 1),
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
                  <strong>{money(selected.ticket_price * tickets)}</strong>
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
                <span className="eyebrow muted">FINAL CONFIRMATION</span>
                <h2 id="booking-modal-title">Confirm your tickets.</h2>

                <p>Please review your booking before placing the order.</p>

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
                  <strong>{money(selected.ticket_price * tickets)}</strong>
                </div>

                <button
                  className="primary-button full-button"
                  disabled={bookingPending}
                  onClick={book}
                >
                  {bookingPending
                    ? "Processing your booking..."
                    : "Yes, confirm booking"}
                  {!bookingPending && <ArrowRight size={17} />}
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

      {cancellationTarget && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!cancellationPending) setCancellationTarget(null);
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

            <span className="eyebrow muted">BOOKING CANCELLATION</span>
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

            <span className="eyebrow muted">WELCOME TO GATHER</span>

            <h2>
              {authMode === "login"
                ? "Good to see you."
                : "Join the good times."}
            </h2>

            <p>Sign in to book tickets and keep your plans together.</p>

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

            <button className="primary-button full-button" type="submit">
              {authMode === "login" ? "Sign in" : "Create account"}
              <ArrowRight size={16} />
            </button>

            <button
              type="button"
              className="switch-auth"
              onClick={() =>
                setAuthMode(authMode === "login" ? "register" : "login")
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
