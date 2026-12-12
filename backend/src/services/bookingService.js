
const HttpError = require("../utils/httpError");

function createBookingService(db, now = () => new Date()) {
  const isPostgres = db.databaseType === "postgres";

  // -----------------------------------------
  // SQLITE IMPLEMENTATION (LOCAL TESTS)
  // -----------------------------------------

  if (!isPostgres) {
    const getEvent = db.prepare(
      "SELECT * FROM events WHERE id = ?",
    );

    const getBooking = db.prepare(`
      SELECT
        b.*,
        e.name AS event_name,
        e.venue,
        e.starts_at,
        e.event_code
      FROM bookings b
      JOIN events e ON e.id = b.event_id
      WHERE b.id = ?
    `);

    const findIdempotentBooking = db.prepare(`
      SELECT event_id, tickets, booking_id
      FROM booking_idempotency
      WHERE user_id = ? AND idempotency_key = ?
    `);

    const bookTransaction = db.transaction(
      (userId, eventId, tickets, idempotencyKey) => {
        const previous = findIdempotentBooking.get(
          userId,
          idempotencyKey,
        );

        if (previous) {
          if (
            previous.event_id !== eventId ||
            previous.tickets !== tickets
          ) {
            throw new HttpError(
              409,
              "This idempotency key was already used for a different booking request",
            );
          }

          return getBooking.get(previous.booking_id);
        }

        const event = getEvent.get(eventId);

        if (!event) {
          throw new HttpError(404, "Event not found");
        }

        if (new Date(event.starts_at).getTime() <= now().getTime()) {
          throw new HttpError(400, "This event has already started");
        }

        const inventoryUpdate = db.prepare(`
          UPDATE events
          SET seats_available = seats_available - ?
          WHERE id = ? AND seats_available >= ?
        `).run(tickets, eventId, tickets);

        if (inventoryUpdate.changes !== 1) {
          throw new HttpError(409, "Not enough seats available");
        }

        const total = Number(
          (event.ticket_price * tickets).toFixed(2),
        );

        const result = db.prepare(`
          INSERT INTO bookings
            (user_id, event_id, tickets, total_price, status)
          VALUES (?, ?, ?, ?, 'CONFIRMED')
        `).run(userId, eventId, tickets, total);

        const bookingId = Number(result.lastInsertRowid);

        db.prepare(`
          INSERT INTO booking_idempotency
            (user_id, idempotency_key, event_id, tickets, booking_id)
          VALUES (?, ?, ?, ?, ?)
        `).run(
          userId,
          idempotencyKey,
          eventId,
          tickets,
          bookingId,
        );

        return getBooking.get(bookingId);
      },
    );

    const cancelTransaction = db.transaction(
      (userId, bookingId) => {
        const booking = getBooking.get(bookingId);

        if (!booking) {
          throw new HttpError(404, "Booking not found");
        }

        if (booking.user_id !== userId) {
          throw new HttpError(
            403,
            "You can only cancel your own bookings",
          );
        }

        if (booking.status === "CANCELLED") {
          throw new HttpError(
            409,
            "Booking has already been cancelled",
          );
        }

        if (new Date(booking.starts_at).getTime() <= now().getTime()) {
          throw new HttpError(
            400,
            "Bookings cannot be cancelled after the event starts",
          );
        }

        const result = db.prepare(`
          UPDATE bookings
          SET status = 'CANCELLED'
          WHERE id = ? AND user_id = ? AND status = 'CONFIRMED'
        `).run(bookingId, userId);

        if (result.changes !== 1) {
          throw new HttpError(
            409,
            "Booking could not be cancelled. Refresh and try again.",
          );
        }

        db.prepare(`
          UPDATE events
          SET seats_available = seats_available + ?
          WHERE id = ?
        `).run(booking.tickets, booking.event_id);

        return getBooking.get(bookingId);
      },
    );

    return {
      book(userId, eventId, tickets, idempotencyKey) {
        if (
          typeof idempotencyKey !== "string" ||
          idempotencyKey.trim().length < 8 ||
          idempotencyKey.length > 128
        ) {
          throw new HttpError(
            400,
            "A valid Idempotency-Key header is required",
          );
        }

        return bookTransaction.immediate(
          userId,
          eventId,
          tickets,
          idempotencyKey,
        );
      },

      cancel(userId, bookingId) {
        return cancelTransaction.immediate(userId, bookingId);
      },

      mine(userId) {
        return db.prepare(`
          SELECT
            b.*,
            e.name AS event_name,
            e.venue,
            e.starts_at,
            e.event_code
          FROM bookings b
          JOIN events e ON e.id = b.event_id
          WHERE b.user_id = ?
          ORDER BY b.booked_at DESC
        `).all(userId);
      },
    };
  }

  // -----------------------------------------
  // POSTGRESQL IMPLEMENTATION (NEON)
  // -----------------------------------------

  function normalizeBooking(row) {
    if (!row) return row;

    return {
      ...row,
      id: Number(row.id),
      user_id: Number(row.user_id),
      event_id: Number(row.event_id),
      tickets: Number(row.tickets),
      total_price: Number(row.total_price),
    };
  }

  async function withTransaction(callback) {
    const client = await db.connect();

    try {
      await client.query("BEGIN");

      const result = await callback(client);

      await client.query("COMMIT");

      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function getBooking(client, bookingId, lock = false) {
    const result = await client.query(`
      SELECT
        b.*,
        e.name AS event_name,
        e.venue,
        e.starts_at,
        e.event_code
      FROM bookings b
      JOIN events e ON e.id = b.event_id
      WHERE b.id = $1
      ${lock ? "FOR UPDATE OF b" : ""}
    `, [bookingId]);

    return normalizeBooking(result.rows[0]);
  }

  async function book(userId, eventId, tickets, idempotencyKey) {
    if (
      typeof idempotencyKey !== "string" ||
      idempotencyKey.trim().length < 8 ||
      idempotencyKey.length > 128
    ) {
      throw new HttpError(
        400,
        "A valid Idempotency-Key header is required",
      );
    }

    try {
      return await withTransaction(async (client) => {
        // Lock the event row. Concurrent booking requests
        // for this event must wait for this transaction.
        const eventResult = await client.query(`
          SELECT *
          FROM events
          WHERE id = $1
          FOR UPDATE
        `, [eventId]);

        const event = eventResult.rows[0];

        if (!event) {
          throw new HttpError(404, "Event not found");
        }

        // Check idempotency after acquiring the event lock.
        const previousResult = await client.query(`
          SELECT event_id, tickets, booking_id
          FROM booking_idempotency
          WHERE user_id = $1 AND idempotency_key = $2
        `, [userId, idempotencyKey]);

        const previous = previousResult.rows[0];

        if (previous) {
          if (
            Number(previous.event_id) !== Number(eventId) ||
            Number(previous.tickets) !== Number(tickets)
          ) {
            throw new HttpError(
              409,
              "This idempotency key was already used for a different booking request",
            );
          }

          return getBooking(client, previous.booking_id);
        }

        if (new Date(event.starts_at).getTime() <= now().getTime()) {
          throw new HttpError(400, "This event has already started");
        }

        // Conditional update is an additional inventory safeguard.
        const inventoryResult = await client.query(`
          UPDATE events
          SET seats_available = seats_available - $1
          WHERE id = $2 AND seats_available >= $1
          RETURNING id
        `, [tickets, eventId]);

        if (inventoryResult.rowCount !== 1) {
          throw new HttpError(409, "Not enough seats available");
        }

        const total = Number(
          (Number(event.ticket_price) * tickets).toFixed(2),
        );

        const bookingResult = await client.query(`
          INSERT INTO bookings (
            user_id,
            event_id,
            tickets,
            total_price,
            status
          )
          VALUES ($1, $2, $3, $4, 'CONFIRMED')
          RETURNING id
        `, [userId, eventId, tickets, total]);

        const bookingId = bookingResult.rows[0].id;

        await client.query(`
          INSERT INTO booking_idempotency (
            user_id,
            idempotency_key,
            event_id,
            tickets,
            booking_id
          )
          VALUES ($1, $2, $3, $4, $5)
        `, [
          userId,
          idempotencyKey,
          eventId,
          tickets,
          bookingId,
        ]);

        return getBooking(client, bookingId);
      });
    } catch (error) {
      if (error.code === "23505") {
        throw new HttpError(
          409,
          "This idempotency key has already been used",
        );
      }

      throw error;
    }
  }

  async function cancel(userId, bookingId) {
    return withTransaction(async (client) => {
      const booking = await getBooking(client, bookingId, true);

      if (!booking) {
        throw new HttpError(404, "Booking not found");
      }

      if (booking.user_id !== Number(userId)) {
        throw new HttpError(
          403,
          "You can only cancel your own bookings",
        );
      }

      if (booking.status === "CANCELLED") {
        throw new HttpError(
          409,
          "Booking has already been cancelled",
        );
      }

      if (new Date(booking.starts_at).getTime() <= now().getTime()) {
        throw new HttpError(
          400,
          "Bookings cannot be cancelled after the event starts",
        );
      }

      const updateResult = await client.query(`
        UPDATE bookings
        SET status = 'CANCELLED'
        WHERE id = $1
          AND user_id = $2
          AND status = 'CONFIRMED'
        RETURNING id
      `, [bookingId, userId]);

      if (updateResult.rowCount !== 1) {
        throw new HttpError(
          409,
          "Booking could not be cancelled. Refresh and try again.",
        );
      }

      await client.query(`
        UPDATE events
        SET seats_available = seats_available + $1
        WHERE id = $2
      `, [booking.tickets, booking.event_id]);

      return getBooking(client, bookingId);
    });
  }

  async function mine(userId) {
    const result = await db.query(`
      SELECT
        b.*,
        e.name AS event_name,
        e.venue,
        e.starts_at,
        e.event_code
      FROM bookings b
      JOIN events e ON e.id = b.event_id
      WHERE b.user_id = $1
      ORDER BY b.booked_at DESC
    `, [userId]);

    return result.rows.map(normalizeBooking);
  }

  return {
    book,
    cancel,
    mine,
  };
}

module.exports = { createBookingService };
