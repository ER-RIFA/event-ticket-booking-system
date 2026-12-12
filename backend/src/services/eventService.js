const HttpError = require('../utils/httpError');

function createEventService(db, now = () => new Date()) {
  const byId = db.prepare('SELECT * FROM events WHERE id = ?');
  return {
    list() { return db.prepare('SELECT * FROM events WHERE starts_at > ? ORDER BY starts_at ASC').all(now().toISOString()); },
    search(filters) {
      const clauses = ['starts_at > ?']; const values = [now().toISOString()];
      if (filters.q) { clauses.push('(name LIKE ? OR venue LIKE ? OR category LIKE ?)'); const q = `%${filters.q}%`; values.push(q,q,q); }
      if (filters.category) { clauses.push('category = ?'); values.push(filters.category); }
      if (filters.from) { clauses.push('starts_at >= ?'); values.push(filters.from); }
      if (filters.to) { clauses.push('starts_at <= ?'); values.push(filters.to); }
      if (filters.minPrice !== undefined) { clauses.push('ticket_price >= ?'); values.push(filters.minPrice); }
      if (filters.maxPrice !== undefined) { clauses.push('ticket_price <= ?'); values.push(filters.maxPrice); }
      return db.prepare(`SELECT * FROM events WHERE ${clauses.join(' AND ')} ORDER BY starts_at ASC`).all(...values);
    },
    create(data) {
      try {
        const result = db.prepare('INSERT INTO events (event_code,name,venue,category,starts_at,ticket_price,seats_available) VALUES (?,?,?,?,?,?,?)').run(data.eventCode.trim().toUpperCase(),data.name.trim(),data.venue.trim(),data.category,data.startsAt,data.ticketPrice,data.seatsAvailable);
        return byId.get(result.lastInsertRowid);
      } catch (error) { if (String(error.message).includes('UNIQUE')) throw new HttpError(409, 'Event code already exists'); throw error; }
    },
    update(id, data) {
      const current = byId.get(id); if (!current) throw new HttpError(404, 'Event not found');
      try {
        db.prepare('UPDATE events SET event_code=?,name=?,venue=?,category=?,starts_at=?,ticket_price=?,seats_available=? WHERE id=?').run(data.eventCode.trim().toUpperCase(),data.name.trim(),data.venue.trim(),data.category,data.startsAt,data.ticketPrice,data.seatsAvailable,id);
        return byId.get(id);
      } catch (error) { if (String(error.message).includes('UNIQUE')) throw new HttpError(409, 'Event code already exists'); throw error; }
    },
    remove(id) {
      const current = byId.get(id); if (!current) throw new HttpError(404, 'Event not found');
      const count = db.prepare('SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?').get(id).count;
      if (count) throw new HttpError(409, 'Events with booking history cannot be deleted');
      db.prepare('DELETE FROM events WHERE id = ?').run(id); return { message: 'Event deleted' };
    },
    addSeats(id, seats) {
      const result = db.prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?').run(seats,id);
      if (!result.changes) throw new HttpError(404, 'Event not found'); return byId.get(id);
    }
  };
}
module.exports = { createEventService };
