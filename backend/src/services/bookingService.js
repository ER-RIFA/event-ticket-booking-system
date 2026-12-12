const HttpError = require('../utils/httpError');

function createBookingService(db, now = () => new Date()) {
  const getEvent = db.prepare('SELECT * FROM events WHERE id = ?');
  const getBooking = db.prepare('SELECT b.*, e.name AS event_name, e.venue, e.starts_at FROM bookings b JOIN events e ON e.id=b.event_id WHERE b.id = ?');
  const bookTransaction = db.transaction((userId, eventId, tickets) => {
    const event = getEvent.get(eventId);
    if (!event) throw new HttpError(404, 'Event not found');
    if (new Date(event.starts_at).getTime() <= now().getTime()) throw new HttpError(400, 'This event has already started');
    if (event.seats_available < tickets) throw new HttpError(409, 'Not enough seats available');
    const update = db.prepare('UPDATE events SET seats_available = seats_available - ? WHERE id = ? AND seats_available >= ?').run(tickets,eventId,tickets);
    if (!update.changes) throw new HttpError(409, 'Not enough seats available');
    const total = Number((event.ticket_price * tickets).toFixed(2));
    const result = db.prepare("INSERT INTO bookings (user_id,event_id,tickets,total_price,status) VALUES (?,?,?,?,'CONFIRMED')").run(userId,eventId,tickets,total);
    return getBooking.get(result.lastInsertRowid);
  });
  const cancelTransaction = db.transaction((userId, bookingId) => {
    const booking = getBooking.get(bookingId);
    if (!booking) throw new HttpError(404, 'Booking not found');
    if (booking.user_id !== userId) throw new HttpError(403, 'You can only cancel your own bookings');
    if (booking.status === 'CANCELLED') throw new HttpError(409, 'Booking has already been cancelled');
    if (new Date(booking.starts_at).getTime() <= now().getTime()) throw new HttpError(400, 'Bookings cannot be cancelled after the event starts');
    db.prepare("UPDATE bookings SET status='CANCELLED' WHERE id=? AND status='CONFIRMED'").run(bookingId);
    db.prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?').run(booking.tickets,booking.event_id);
    return getBooking.get(bookingId);
  });
  return {
    book(userId,eventId,tickets) { return bookTransaction.immediate(userId,eventId,tickets); },
    cancel(userId,bookingId) { return cancelTransaction.immediate(userId,bookingId); },
    mine(userId) { return db.prepare('SELECT b.*,e.name AS event_name,e.venue,e.starts_at,e.event_code FROM bookings b JOIN events e ON e.id=b.event_id WHERE b.user_id=? ORDER BY b.booked_at DESC').all(userId); }
  };
}
module.exports = { createBookingService };
